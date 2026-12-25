import cookieParser from "cookie-parser";
import express, { type Express } from "express";
import { createAuthRouter } from "./auth/authRoutes.js";
import { errorHandler } from "./http/middleware/errorHandler.js";
import { apiNotFoundHandler } from "./http/middleware/notFound.js";
import { createProjectRouter } from "./projects/projectRoutes.js";

export interface AppConfig {
  jwtSecret: string;
  isProduction: boolean;
}

export function createApp(config: AppConfig): Express {
  const app = express();

  app.use(express.json({ limit: "100kb" }));
  app.use(cookieParser());

  app.use(
    "/api/auth",
    createAuthRouter({
      jwtSecret: config.jwtSecret,
      isProduction: config.isProduction,
    }),
  );
  app.use("/api/projects", createProjectRouter({ jwtSecret: config.jwtSecret }));

  app.use("/api", apiNotFoundHandler);
  app.use(errorHandler);

  return app;
}
