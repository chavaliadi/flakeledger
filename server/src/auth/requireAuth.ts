import type { NextFunction, Request, RequestHandler, Response } from "express";
import { AppError } from "../http/errors.js";
import { SESSION_COOKIE_NAME, verifySessionToken } from "./authToken.js";

declare global {
  namespace Express {
    interface Request {
      userId?: string;
    }
  }
}

export function createRequireAuth(jwtSecret: string): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const cookies: unknown = req.cookies;
    const rawToken =
      typeof cookies === "object" && cookies !== null
        ? (cookies as Record<string, unknown>)[SESSION_COOKIE_NAME]
        : undefined;

    if (typeof rawToken !== "string" || rawToken.length === 0) {
      next(new AppError(401, "UNAUTHORIZED", "Authentication required"));
      return;
    }

    const userId = verifySessionToken(rawToken, jwtSecret);
    if (!userId) {
      next(new AppError(401, "UNAUTHORIZED", "Authentication required"));
      return;
    }

    req.userId = userId;
    next();
  };
}

export function getAuthenticatedUserId(req: Request): string {
  if (!req.userId) {
    throw new AppError(401, "UNAUTHORIZED", "Authentication required");
  }
  return req.userId;
}
