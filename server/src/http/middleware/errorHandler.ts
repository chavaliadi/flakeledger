import type { NextFunction, Request, Response } from "express";
import mongoose from "mongoose";
import { ZodError } from "zod";
import { AppError, formatErrorBody } from "../errors.js";

function isMalformedJsonError(err: unknown): boolean {
  if (!(err instanceof SyntaxError)) {
    return false;
  }
  const candidate = err as SyntaxError & { status?: unknown; type?: unknown };
  return candidate.type === "entity.parse.failed" || candidate.status === 400;
}

function isPayloadTooLargeError(err: unknown): boolean {
  if (typeof err !== "object" || err === null) {
    return false;
  }
  const candidate = err as { status?: unknown; type?: unknown };
  return candidate.type === "entity.too.large" || candidate.status === 413;
}

function isDuplicateKeyError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    err.code === 11000
  );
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

  if (isMalformedJsonError(err)) {
    res
      .status(400)
      .json(
        formatErrorBody("INVALID_JSON", "Request body contains invalid JSON"),
      );
    return;
  }

  if (isPayloadTooLargeError(err)) {
    res
      .status(413)
      .json(
        formatErrorBody("PAYLOAD_TOO_LARGE", "Request body is too large"),
      );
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
