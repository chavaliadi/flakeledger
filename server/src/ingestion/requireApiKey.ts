import type { NextFunction, Request, Response } from "express";
import { AppError } from "../http/errors.js";
import { hashApiKey } from "../projects/apiKey.js";
import { ProjectModel } from "../projects/projectModel.js";

const BEARER_PREFIX = "Bearer ";
const API_KEY_PATTERN = /^flk_[A-Za-z0-9_-]+$/;

declare global {
  namespace Express {
    interface Request {
      ingestProjectId?: string;
    }
  }
}

function invalidApiKeyError(): AppError {
  return new AppError(401, "INVALID_API_KEY", "Invalid API key");
}

function extractBearerApiKey(header: string | undefined): string | null {
  if (!header || !header.startsWith(BEARER_PREFIX)) {
    return null;
  }
  const token = header.slice(BEARER_PREFIX.length);
  return API_KEY_PATTERN.test(token) ? token : null;
}

export async function requireApiKey(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  const apiKey = extractBearerApiKey(req.headers.authorization);
  if (!apiKey) {
    next(invalidApiKeyError());
    return;
  }

  const project = await ProjectModel.findOne({
    apiKeyHash: hashApiKey(apiKey),
  }).select("_id");

  if (!project) {
    next(invalidApiKeyError());
    return;
  }

  req.ingestProjectId = project._id.toString();
  next();
}

export function getIngestProjectId(req: Request): string {
  if (!req.ingestProjectId) {
    throw invalidApiKeyError();
  }
  return req.ingestProjectId;
}
