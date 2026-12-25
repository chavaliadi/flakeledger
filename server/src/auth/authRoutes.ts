import { Router } from "express";
import { AppError } from "../http/errors.js";
import { loginSchema, registerSchema } from "./authSchemas.js";
import { getUserById, loginUser, registerUser } from "./authService.js";
import {
  getClearSessionCookieOptions,
  getSessionCookieOptions,
  SESSION_COOKIE_NAME,
  signSessionToken,
} from "./authToken.js";
import { createRequireAuth, getAuthenticatedUserId } from "./requireAuth.js";

export interface AuthRouterConfig {
  jwtSecret: string;
  isProduction: boolean;
}

export function createAuthRouter(config: AuthRouterConfig): Router {
  const router = Router();
  const requireAuth = createRequireAuth(config.jwtSecret);

  router.post("/register", async (req, res) => {
    const input = registerSchema.parse(req.body);
    const user = await registerUser(input);
    const token = signSessionToken(user.id, config.jwtSecret);

    res
      .cookie(
        SESSION_COOKIE_NAME,
        token,
        getSessionCookieOptions(config.isProduction),
      )
      .status(201)
      .json({ user });
  });

  router.post("/login", async (req, res) => {
    const input = loginSchema.parse(req.body);
    const user = await loginUser(input);
    const token = signSessionToken(user.id, config.jwtSecret);

    res
      .cookie(
        SESSION_COOKIE_NAME,
        token,
        getSessionCookieOptions(config.isProduction),
      )
      .status(200)
      .json({ user });
  });

  router.post("/logout", (_req, res) => {
    res
      .clearCookie(
        SESSION_COOKIE_NAME,
        getClearSessionCookieOptions(config.isProduction),
      )
      .status(204)
      .end();
  });

  router.get("/me", requireAuth, async (req, res) => {
    const user = await getUserById(getAuthenticatedUserId(req));
    if (!user) {
      res.clearCookie(
        SESSION_COOKIE_NAME,
        getClearSessionCookieOptions(config.isProduction),
      );
      throw new AppError(401, "UNAUTHORIZED", "Authentication required");
    }

    res.status(200).json({ user });
  });

  return router;
}
