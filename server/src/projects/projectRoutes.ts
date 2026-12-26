import { Router } from "express";
import {
  createRequireAuth,
  getAuthenticatedUserId,
} from "../auth/requireAuth.js";
import { createQuarantineRouter } from "../quarantines/quarantineRoutes.js";
import { createRunRouter } from "../runs/runRoutes.js";
import { createTestRouter } from "../tests/testRoutes.js";
import { createProjectSchema } from "./projectSchemas.js";
import {
  createProject,
  getOwnedProject,
  listProjectsForOwner,
  rotateProjectApiKey,
} from "./projectService.js";

export interface ProjectRouterConfig {
  jwtSecret: string;
}

export function createProjectRouter(config: ProjectRouterConfig): Router {
  const router = Router();
  const requireAuth = createRequireAuth(config.jwtSecret);

  router.use(requireAuth);

  router.get("/", async (req, res) => {
    const ownerId = getAuthenticatedUserId(req);
    const projects = await listProjectsForOwner(ownerId);
    res.status(200).json({ projects });
  });

  router.post("/", async (req, res) => {
    const ownerId = getAuthenticatedUserId(req);
    const input = createProjectSchema.parse(req.body);
    const result = await createProject(ownerId, input.name);
    res.status(201).json(result);
  });

  router.get("/:projectId", async (req, res) => {
    const ownerId = getAuthenticatedUserId(req);
    const projectId = String(req.params.projectId ?? "");
    const project = await getOwnedProject(ownerId, projectId);
    res.status(200).json({ project });
  });

  router.post("/:projectId/rotate-key", async (req, res) => {
    const ownerId = getAuthenticatedUserId(req);
    const projectId = String(req.params.projectId ?? "");
    const result = await rotateProjectApiKey(ownerId, projectId);
    res.status(200).json(result);
  });

  router.use("/:projectId/runs", createRunRouter());
  router.use("/:projectId/tests", createTestRouter());
  router.use("/:projectId/quarantines", createQuarantineRouter());

  return router;
}
