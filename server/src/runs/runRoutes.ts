import { Router } from "express";
import { getAuthenticatedUserId } from "../auth/requireAuth.js";
import { listRunsQuerySchema } from "./runSchemas.js";
import { listRunsForProject } from "./runService.js";

export function createRunRouter(): Router {
  const router = Router({ mergeParams: true });

  router.get<{ projectId: string }>("/", async (req, res) => {
    const ownerId = getAuthenticatedUserId(req);
    const projectId = String(req.params.projectId ?? "");
    const query = listRunsQuerySchema.parse(req.query);
    const result = await listRunsForProject(
      ownerId,
      projectId,
      query.page ?? 1,
    );
    res.status(200).json(result);
  });

  return router;
}
