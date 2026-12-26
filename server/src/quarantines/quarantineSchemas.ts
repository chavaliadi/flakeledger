import { z } from "zod";
import { testIdParamSchema } from "../tests/testSchemas.js";

export const listQuarantinesQuerySchema = z.object({
  state: z.enum(["active", "all"]).optional(),
});

export const createQuarantineSchema = z.object({
  testId: testIdParamSchema,
  owner: z
    .string({ error: "owner is required" })
    .trim()
    .min(1, "owner is required")
    .max(80, "owner must be at most 80 characters"),
  reason: z
    .string({ error: "reason is required" })
    .trim()
    .min(1, "reason is required")
    .max(300, "reason must be at most 300 characters"),
});
