import { z } from "zod";

const MAX_FUTURE_MS = 5 * 60 * 1000;

export const ingestQuerySchema = z.object({
  projectId: z
    .string()
    .trim()
    .regex(/^[0-9a-fA-F]{24}$/, "Invalid project id")
    .optional(),
  externalId: z
    .string({ error: "externalId is required" })
    .trim()
    .min(1, "externalId is required")
    .max(200, "externalId must be at most 200 characters"),
  commitSha: z
    .string({ error: "commitSha is required" })
    .trim()
    .toLowerCase()
    .regex(/^[0-9a-f]{40}$/, "commitSha must be exactly 40 hex characters"),
  environment: z
    .string({ error: "environment is required" })
    .trim()
    .toLowerCase()
    .min(1, "environment is required")
    .max(60, "environment must be at most 60 characters")
    .regex(
      /^[a-z0-9._-]+$/,
      "environment may contain only letters, digits, dot, dash, and underscore",
    ),
  ranAt: z.iso
    .datetime({
      offset: true,
      error: "ranAt must be an ISO date with a timezone",
    })
    .transform((value) => new Date(value))
    .refine(
      (date) => date.getTime() <= Date.now() + MAX_FUTURE_MS,
      "ranAt cannot be more than 5 minutes in the future",
    )
    .optional(),
});

export type IngestQueryInput = z.infer<typeof ingestQuerySchema>;
