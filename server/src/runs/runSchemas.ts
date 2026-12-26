import { z } from "zod";

export const positivePageSchema = z
  .string()
  .regex(/^[1-9]\d*$/, "page must be a positive integer")
  .transform(Number)
  .refine(Number.isSafeInteger, "page must be a positive integer");

export const listRunsQuerySchema = z.object({
  page: positivePageSchema.optional(),
});
