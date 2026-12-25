import type { CookieOptions } from "express";
import jwt from "jsonwebtoken";

export const SESSION_COOKIE_NAME = "flakeledger_session";
export const SESSION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export function signSessionToken(userId: string, jwtSecret: string): string {
  return jwt.sign({ sub: userId }, jwtSecret, {
    algorithm: "HS256",
    expiresIn: "7d",
  });
}

export function verifySessionToken(
  token: string,
  jwtSecret: string,
): string | null {
  try {
    const payload = jwt.verify(token, jwtSecret, { algorithms: ["HS256"] });
    if (
      typeof payload === "object" &&
      payload !== null &&
      typeof payload.sub === "string" &&
      payload.sub.length > 0
    ) {
      return payload.sub;
    }
    return null;
  } catch {
    return null;
  }
}

export function getSessionCookieOptions(isProduction: boolean): CookieOptions {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: isProduction,
    maxAge: SESSION_MAX_AGE_MS,
    path: "/",
  };
}

export function getClearSessionCookieOptions(
  isProduction: boolean,
): CookieOptions {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: isProduction,
    path: "/",
  };
}
