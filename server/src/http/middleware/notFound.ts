import type { Request, Response } from "express";
import { formatErrorBody } from "../errors.js";

export function apiNotFoundHandler(_req: Request, res: Response): void {
  res.status(404).json(formatErrorBody("NOT_FOUND", "Route not found"));
}
