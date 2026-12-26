import { Router } from "express";
import { getAuthenticatedUserId } from "../auth/requireAuth.js";
import { AppError } from "../http/errors.js";
import {
  listTestsQuerySchema,
  testDetailQuerySchema,
  testIdParamSchema,
} from "./testSchemas.js";
import { getTestDetail } from "./testDetailService.js";
import { listTestsForProject } from "./testListService.js";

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

  router.get<{ projectId: string; testId: string }>(
    "/:testId",
    async (req, res) => {
      const ownerId = getAuthenticatedUserId(req);
      const projectId = String(req.params.projectId ?? "");
      const testIdParsed = testIdParamSchema.safeParse(req.params.testId);
      if (!testIdParsed.success) {
        throw new AppError(400, "INVALID_TEST_ID", "Invalid test id");
      }

      const query = testDetailQuerySchema.parse(req.query);
      const detail = await getTestDetail(
        ownerId,
        projectId,
        testIdParsed.data,
        query.days ?? 30,
      );

      res.status(200).json(detail);
    },
  );

  return router;
}
