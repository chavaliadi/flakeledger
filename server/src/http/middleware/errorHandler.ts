import type { NextFunction, Request, Response } from "express";
import mongoose from "mongoose";
import { ZodError } from "zod";
import { isDuplicateKeyError } from "../../config/db.js";
import { AppError, formatErrorBody } from "../errors.js";

const UNSUPPORTED_MEDIA_TYPES = new Set([
  "charset.unsupported",
  "encoding.unsupported",
]);

const OTHER_BODY_PARSER_TYPES = new Set([
  "request.aborted",
  "request.size.invalid",
  "stream.encoding.set",
  "parameters.too.many",
  "entity.verify.failed",
  "stream.not.readable",
]);

function readErrorMeta(err: unknown): {
  type: string | null;
  status: number | null;
} {
  if (typeof err !== "object" || err === null) {
    return { type: null, status: null };
  }
  const candidate = err as { type?: unknown; status?: unknown };
  return {
    type: typeof candidate.type === "string" ? candidate.type : null,
    status: typeof candidate.status === "number" ? candidate.status : null,
  };
}

function collectZodFields(err: ZodError): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of err.issues) {
    const key = issue.path.join(".") || "body";
    if (!(key in fields)) {
      fields[key] = issue.message;
    }
  }
  return fields;
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof AppError) {
    res
      .status(err.statusCode)
      .json(formatErrorBody(err.code, err.message, err.fields));
    return;
  }

  if (err instanceof ZodError) {
    res
      .status(400)
      .json(
        formatErrorBody(
          "VALIDATION_ERROR",
          "Invalid request input",
          collectZodFields(err),
        ),
      );
    return;
  }

  const { type, status } = readErrorMeta(err);

  if (err instanceof SyntaxError && type === "entity.parse.failed") {
    res
      .status(400)
      .json(
        formatErrorBody("INVALID_JSON", "Request body contains invalid JSON"),
      );
    return;
  }

  if (type === "entity.too.large") {
    res
      .status(413)
      .json(
        formatErrorBody("PAYLOAD_TOO_LARGE", "Request body is too large"),
      );
    return;
  }

  if (type !== null && UNSUPPORTED_MEDIA_TYPES.has(type)) {
    res
      .status(415)
      .json(
        formatErrorBody(
          "UNSUPPORTED_MEDIA_TYPE",
          "Unsupported media type or encoding",
        ),
      );
    return;
  }

  if (
    type !== null &&
    OTHER_BODY_PARSER_TYPES.has(type) &&
    status !== null &&
    status >= 400 &&
    status < 500
  ) {
    res
      .status(status)
      .json(formatErrorBody("BAD_REQUEST", "Malformed request"));
    return;
  }

  if (err instanceof URIError && status === 400) {
    res
      .status(400)
      .json(formatErrorBody("BAD_REQUEST", "Malformed request"));
    return;
  }

  if (isDuplicateKeyError(err)) {
    res
      .status(409)
      .json(formatErrorBody("DUPLICATE_KEY", "Resource already exists"));
    return;
  }

  if (err instanceof mongoose.Error.CastError) {
    res
      .status(400)
      .json(formatErrorBody("INVALID_ID", "Invalid identifier"));
    return;
  }

  if (err instanceof mongoose.Error.ValidationError) {
    res
      .status(400)
      .json(formatErrorBody("VALIDATION_ERROR", "Validation failed"));
    return;
  }

  const detail =
    err instanceof Error
      ? (err.stack ?? `${err.name}: ${err.message}`)
      : "Non-error value thrown";
  // Log only method, path, and error detail — never headers, cookies, or request body.
  console.error(`Unhandled error on ${req.method} ${req.path}: ${detail}`);

  res
    .status(500)
    .json(formatErrorBody("INTERNAL_ERROR", "An unexpected error occurred"));
}
