import { z } from "zod";
import { positivePageSchema } from "../runs/runSchemas.js";

export const VALID_DAYS = [7, 30, 90] as const;
export type WindowDays = (typeof VALID_DAYS)[number];

export const daysQuerySchema = z
  .enum(["7", "30", "90"], { error: "days must be 7, 30, or 90" })
  .transform((value): WindowDays => {
    if (value === "7") return 7;
    if (value === "90") return 90;
    return 30;
  });

const statusFilterSchema = z.enum([
  "insufficient-data",
  "consistent",
  "suspected",
  "confirmed",
]);

export const testDetailQuerySchema = z.object({
  days: daysQuerySchema.optional(),
});

export const testIdParamSchema = z
  .string()
  .regex(/^[0-9a-f]{24}$/, "Invalid test id");

export const listTestsQuerySchema = z.object({
  days: daysQuerySchema.optional(),
  status: z
    .union([z.literal(""), statusFilterSchema])
    .transform((value) => (value === "" ? undefined : value))
    .optional(),
  search: z
    .string()
    .trim()
    .max(100, "search must be at most 100 characters")
    .transform((value) => (value.length === 0 ? undefined : value))
    .optional(),
  page: positivePageSchema.optional(),
});
