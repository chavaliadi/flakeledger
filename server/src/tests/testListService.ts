import type { FlakinessStatus } from "../domain/flakiness.js";
import { getOwnedProject } from "../projects/projectService.js";
import { QuarantineModel } from "../quarantines/quarantineModel.js";
import {
  aggregateTestPairs,
  type AggregatedPairRow,
  getWindowStart,
} from "./testQueries.js";
import {
  buildTestSummary,
  compareRankedTests,
  computeSummaryCounts,
  type RankedTestSummary,
  type TestQuarantineSummary,
  type TestsSummaryCounts,
} from "./testRanking.js";
import type { WindowDays } from "./testSchemas.js";

const TESTS_PAGE_SIZE = 25;

interface PaginatedTestsResponse {
  tests: RankedTestSummary[];
  summary: TestsSummaryCounts;
  days: WindowDays;
  page: number;
  pageSize: number;
  totalItems: number;
}

interface ListTestsOptions {
  ownerId: string;
  projectId: string;
  days: WindowDays;
  status?: FlakinessStatus;
  search?: string;
  page: number;
}

export async function listTestsForProject(
  options: ListTestsOptions,
): Promise<PaginatedTestsResponse> {
  await getOwnedProject(options.ownerId, options.projectId);

  const windowStart = getWindowStart(options.days);
  const [rows, activeQuarantines] = await Promise.all([
    aggregateTestPairs(options.projectId, windowStart),
    QuarantineModel.find({
      projectId: options.projectId,
      releasedAt: null,
    }).select("testId owner reason createdAt"),
  ]);

  const quarantineByTestId = new Map<string, TestQuarantineSummary>(
    activeQuarantines.map((q) => [
      q.testId,
      {
        id: q._id.toString(),
        owner: q.owner,
        reason: q.reason,
        createdAt: q.createdAt.toISOString(),
      },
    ]),
  );

  const pairsByTestId = new Map<string, AggregatedPairRow[]>();
  for (const row of rows) {
    const existing = pairsByTestId.get(row._id.testId);
    if (existing) {
      existing.push(row);
    } else {
      pairsByTestId.set(row._id.testId, [row]);
    }
  }

  const allTests: RankedTestSummary[] = [];
  for (const [testId, pairs] of pairsByTestId.entries()) {
    allTests.push(
      buildTestSummary(testId, pairs, quarantineByTestId.get(testId) ?? null),
    );
  }

  const summary = computeSummaryCounts(allTests);

  const loweredSearch = options.search?.toLowerCase();
  const filtered = allTests.filter((test) => {
    if (options.status && test.status !== options.status) {
      return false;
    }
    if (loweredSearch !== undefined) {
      return (
        test.suite.toLowerCase().includes(loweredSearch) ||
        test.name.toLowerCase().includes(loweredSearch)
      );
    }
    return true;
  });

  filtered.sort(compareRankedTests);

  const start = (options.page - 1) * TESTS_PAGE_SIZE;
  const pageItems = filtered.slice(start, start + TESTS_PAGE_SIZE);

  return {
    tests: pageItems,
    summary,
    days: options.days,
    page: options.page,
    pageSize: TESTS_PAGE_SIZE,
    totalItems: filtered.length,
  };
}
