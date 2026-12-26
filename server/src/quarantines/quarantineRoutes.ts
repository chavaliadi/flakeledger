import { Router } from "express";
import { getAuthenticatedUserId } from "../auth/requireAuth.js";
import {
  createQuarantineSchema,
  listQuarantinesQuerySchema,
} from "./quarantineSchemas.js";
import {
  createQuarantine,
  listQuarantinesForProject,
  releaseQuarantine,
} from "./quarantineService.js";

export function createQuarantineRouter(): Router {
  const router = Router({ mergeParams: true });

  router.get<{ projectId: string }>("/", async (req, res) => {
    const ownerId = getAuthenticatedUserId(req);
    const projectId = String(req.params.projectId ?? "");
    const query = listQuarantinesQuerySchema.parse(req.query);
    const quarantines = await listQuarantinesForProject(
      ownerId,
      projectId,
      query.state ?? "active",
    );
    res.status(200).json({ quarantines });
  });

  router.post<{ projectId: string }>("/", async (req, res) => {
    const ownerId = getAuthenticatedUserId(req);
    const projectId = String(req.params.projectId ?? "");
    const body = createQuarantineSchema.parse(req.body);
    const quarantine = await createQuarantine({
      ownerId,
      projectId,
      testId: body.testId,
      owner: body.owner,
      reason: body.reason,
    });
    res.status(201).json({ quarantine });
  });

  router.delete<{ projectId: string; quarantineId: string }>(
    "/:quarantineId",
    async (req, res) => {
      const ownerId = getAuthenticatedUserId(req);
      const projectId = String(req.params.projectId ?? "");
      const quarantineId = String(req.params.quarantineId ?? "");
      const quarantine = await releaseQuarantine(
        ownerId,
        projectId,
        quarantineId,
      );
      res.status(200).json({ quarantine });
    },
  );

  return router;
}
