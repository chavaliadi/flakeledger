import express, { type Express } from "express";
import { errorHandler } from "./http/middleware/errorHandler.js";
import { apiNotFoundHandler } from "./http/middleware/notFound.js";

export function createApp(): Express {
  const app = express();

  app.use(express.json({ limit: "100kb" }));

  app.use("/api", apiNotFoundHandler);
  app.use(errorHandler);

  return app;
}
