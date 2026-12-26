import { isPairConflicting } from "../domain/flakiness.js";
import { AppError } from "../http/errors.js";
import { ResultModel } from "../ingestion/resultModel.js";
import { RunModel } from "../ingestion/runModel.js";
import { getOwnedProject } from "../projects/projectService.js";
import { QuarantineModel } from "../quarantines/quarantineModel.js";
import { aggregateTestPairs, getWindowStart } from "./testQueries.js";
import {
  buildTestSummary,
  type RankedTestSummary,
  sortPairsNewestFirst,
  type TestQuarantineSummary,
} from "./testRanking.js";
import type { WindowDays } from "./testSchemas.js";

const HISTORY_LIMIT = 100;

interface TestPairDetail {
  commitSha: string;
  environment: string;
  passed: number;
  failed: number;
  skipped: number;
  isConflicting: boolean;
  lastRanAt: string;
}

interface TestHistoryEntry {
  runId: string;
  externalId: string;
  commitSha: string;
  environment: string;
  status: "passed" | "failed" | "skipped";
  durationMs: number;
  message: string | null;
  ranAt: string;
}

interface TestDetailResponse {
  test: RankedTestSummary;
  days: WindowDays;
  pairs: TestPairDetail[];
  history: TestHistoryEntry[];
}

export async function getTestDetail(
  ownerId: string,
  projectId: string,
  testId: string,
  days: WindowDays,
): Promise<TestDetailResponse> {
  await getOwnedProject(ownerId, projectId);

  const latestKnown = await ResultModel.findOne({ projectId, testId })
    .sort({ ranAt: -1, _id: -1 })
    .select("suite name ranAt");

  if (!latestKnown) {
    throw new AppError(404, "NOT_FOUND", "Test not found");
  }

  const windowStart = getWindowStart(days);
  const [rawPairs, activeQuarantine] = await Promise.all([
    aggregateTestPairs(projectId, windowStart, testId),
    QuarantineModel.findOne({
      projectId,
      testId,
      releasedAt: null,
    }).select("owner reason createdAt"),
  ]);
  const orderedPairs = sortPairsNewestFirst(rawPairs);
  const quarantineSummary: TestQuarantineSummary | null = activeQuarantine
    ? {
        id: activeQuarantine._id.toString(),
        owner: activeQuarantine.owner,
        reason: activeQuarantine.reason,
        createdAt: activeQuarantine.createdAt.toISOString(),
      }
    : null;
  const summary = buildTestSummary(testId, orderedPairs, quarantineSummary);

  if (orderedPairs.length === 0) {
    summary.suite = latestKnown.suite;
    summary.name = latestKnown.name;
    summary.lastRanAt = latestKnown.ranAt.toISOString();
  }

  const pairs: TestPairDetail[] = orderedPairs.map((pair) => ({
    commitSha: pair._id.commitSha,
    environment: pair._id.environment,
    passed: pair.passed,
    failed: pair.failed,
    skipped: pair.skipped,
    isConflicting: isPairConflicting(pair),
    lastRanAt: pair.lastRanAt.toISOString(),
  }));

  const results = await ResultModel.find({
    projectId,
    testId,
    ranAt: { $gte: windowStart },
  })
    .sort({ ranAt: -1, _id: -1 })
    .limit(HISTORY_LIMIT)
    .select("runId commitSha environment status durationMs message ranAt");

  const runIds = [...new Set(results.map((result) => result.runId.toString()))];
  const runs =
    runIds.length === 0
      ? []
      : await RunModel.find({ _id: { $in: runIds } }).select("_id externalId");
  const externalIdByRunId = new Map<string, string>(
    runs.map((run) => [run._id.toString(), run.externalId]),
  );

  const history: TestHistoryEntry[] = results.map((result) => {
    const runId = result.runId.toString();
    return {
      runId,
      externalId: externalIdByRunId.get(runId) ?? "",
      commitSha: result.commitSha,
      environment: result.environment,
      status: result.status,
      durationMs: result.durationMs,
      message: result.message ?? null,
      ranAt: result.ranAt.toISOString(),
    };
  });

  return {
    test: summary,
    days,
    pairs,
    history,
  };
}
