import mongoose from "mongoose";
import {
  assessFlakiness,
  type FlakinessStatus,
} from "../domain/flakiness.js";
import { ResultModel } from "../ingestion/resultModel.js";
import { getOwnedProject } from "../projects/projectService.js";
import type { WindowDays } from "./testSchemas.js";

export const TESTS_PAGE_SIZE = 25;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface AggregatedPairRow {
  _id: {
    testId: string;
    commitSha: string;
    environment: string;
  };
  suite: string;
  name: string;
  passed: number;
  failed: number;
  skipped: number;
  lastRanAt: Date;
}

export interface TestQuarantineSummary {
  id: string;
  owner: string;
  reason: string;
  createdAt: string;
}

export interface RankedTestSummary {
  testId: string;
  suite: string;
  name: string;
  status: FlakinessStatus;
  score: number;
  comparablePairs: number;
  conflictingPairs: number;
  passed: number;
  failed: number;
  skipped: number;
  lastRanAt: string;
  quarantine: TestQuarantineSummary | null;
}

export interface TestsSummaryCounts {
  total: number;
  confirmed: number;
  suspected: number;
  consistent: number;
  insufficientData: number;
  quarantined: number;
}

export interface PaginatedTestsResponse {
  tests: RankedTestSummary[];
  summary: TestsSummaryCounts;
  days: WindowDays;
  page: number;
  pageSize: number;
  totalItems: number;
}

const STATUS_RANK: Record<FlakinessStatus, number> = {
  confirmed: 0,
  suspected: 1,
  consistent: 2,
  "insufficient-data": 3,
};

export function getWindowStart(days: WindowDays, now = new Date()): Date {
  return new Date(now.getTime() - days * MS_PER_DAY);
}

export async function aggregateTestPairs(
  projectId: string,
  windowStart: Date,
  testId?: string,
): Promise<AggregatedPairRow[]> {
  const match: Record<string, unknown> = {
    projectId: new mongoose.Types.ObjectId(projectId),
    ranAt: { $gte: windowStart },
  };
  if (testId !== undefined) {
    match.testId = testId;
  }

  return ResultModel.aggregate<AggregatedPairRow>([
    { $match: match },
    { $sort: { ranAt: -1, _id: -1 } },
    {
      $group: {
        _id: {
          testId: "$testId",
          commitSha: "$commitSha",
          environment: "$environment",
        },
        suite: { $first: "$suite" },
        name: { $first: "$name" },
        passed: {
          $sum: { $cond: [{ $eq: ["$status", "passed"] }, 1, 0] },
        },
        failed: {
          $sum: { $cond: [{ $eq: ["$status", "failed"] }, 1, 0] },
        },
        skipped: {
          $sum: { $cond: [{ $eq: ["$status", "skipped"] }, 1, 0] },
        },
        lastRanAt: { $max: "$ranAt" },
      },
    },
  ]);
}

export function sortPairsNewestFirst(
  pairs: readonly AggregatedPairRow[],
): AggregatedPairRow[] {
  return [...pairs].sort((a, b) => {
    const timeDiff = b.lastRanAt.getTime() - a.lastRanAt.getTime();
    if (timeDiff !== 0) {
      return timeDiff;
    }
    const commitDiff = a._id.commitSha.localeCompare(b._id.commitSha);
    if (commitDiff !== 0) {
      return commitDiff;
    }
    return a._id.environment.localeCompare(b._id.environment);
  });
}

export function buildTestSummary(
  testId: string,
  rawPairs: readonly AggregatedPairRow[],
  quarantine: TestQuarantineSummary | null = null,
): RankedTestSummary {
  const orderedPairs = sortPairsNewestFirst(rawPairs);
  const newest = orderedPairs[0];

  let passed = 0;
  let failed = 0;
  let skipped = 0;

  const flakinessInput = orderedPairs.map((pair) => {
    passed += pair.passed;
    failed += pair.failed;
    skipped += pair.skipped;
    return {
      commitSha: pair._id.commitSha,
      environment: pair._id.environment,
      passed: pair.passed,
      failed: pair.failed,
    };
  });

  const assessment = assessFlakiness(flakinessInput);

  return {
    testId,
    suite: newest?.suite ?? "",
    name: newest?.name ?? "",
    status: assessment.status,
    score: assessment.score,
    comparablePairs: assessment.comparablePairs,
    conflictingPairs: assessment.conflictingPairs,
    passed,
    failed,
    skipped,
    lastRanAt: newest?.lastRanAt.toISOString() ?? new Date(0).toISOString(),
    quarantine,
  };
}

function compareRankedTests(
  a: RankedTestSummary,
  b: RankedTestSummary,
): number {
  const rankDiff = STATUS_RANK[a.status] - STATUS_RANK[b.status];
  if (rankDiff !== 0) {
    return rankDiff;
  }
  const scoreDiff = b.score - a.score;
  if (scoreDiff !== 0) {
    return scoreDiff;
  }
  const timeDiff = Date.parse(b.lastRanAt) - Date.parse(a.lastRanAt);
  if (timeDiff !== 0) {
    return timeDiff;
  }
  return a.testId.localeCompare(b.testId);
}

function computeSummaryCounts(
  tests: readonly RankedTestSummary[],
): TestsSummaryCounts {
  const counts: TestsSummaryCounts = {
    total: tests.length,
    confirmed: 0,
    suspected: 0,
    consistent: 0,
    insufficientData: 0,
    quarantined: 0,
  };

  for (const test of tests) {
    if (test.status === "confirmed") {
      counts.confirmed += 1;
    } else if (test.status === "suspected") {
      counts.suspected += 1;
    } else if (test.status === "consistent") {
      counts.consistent += 1;
    } else {
      counts.insufficientData += 1;
    }

    if (test.quarantine !== null) {
      counts.quarantined += 1;
    }
  }

  return counts;
}

export interface ListTestsOptions {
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
  const rows = await aggregateTestPairs(options.projectId, windowStart);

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
    allTests.push(buildTestSummary(testId, pairs, null));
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
