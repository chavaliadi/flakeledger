import { type PublicRun, toPublicRun } from "../ingestion/ingestService.js";
import { RunModel } from "../ingestion/runModel.js";
import { getOwnedProject } from "../projects/projectService.js";

export const RUNS_PAGE_SIZE = 25;

export interface PaginatedRuns {
  runs: PublicRun[];
  page: number;
  pageSize: number;
  totalItems: number;
}

export async function listRunsForProject(
  ownerId: string,
  projectId: string,
  page: number,
): Promise<PaginatedRuns> {
  await getOwnedProject(ownerId, projectId);

  const [runs, totalItems] = await Promise.all([
    RunModel.find({ projectId })
      .sort({ ranAt: -1, _id: -1 })
      .skip((page - 1) * RUNS_PAGE_SIZE)
      .limit(RUNS_PAGE_SIZE),
    RunModel.countDocuments({ projectId }),
  ]);

  return {
    runs: runs.map(toPublicRun),
    page,
    pageSize: RUNS_PAGE_SIZE,
    totalItems,
  };
}
