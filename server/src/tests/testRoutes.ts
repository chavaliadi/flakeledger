import { Router } from "express";
import { getAuthenticatedUserId } from "../auth/requireAuth.js";
import { listTestsQuerySchema } from "./testSchemas.js";
import { listTestsForProject } from "./testService.js";

export function createTestRouter(): Router {
  const router = Router({ mergeParams: true });

  router.get<{ projectId: string }>("/", async (req, res) => {
    const ownerId = getAuthenticatedUserId(req);
    const projectId = String(req.params.projectId ?? "");
    const query = listTestsQuerySchema.parse(req.query);

    const result = await listTestsForProject({
      ownerId,
      projectId,
      days: query.days ?? 30,
      status: query.status,
      search: query.search,
      page: query.page ?? 1,
    });

    res.status(200).json(result);
  });

  return router;
}
