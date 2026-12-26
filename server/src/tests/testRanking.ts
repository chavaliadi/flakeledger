import {
  assessFlakiness,
  type FlakinessStatus,
} from "../domain/flakiness.js";
import type { AggregatedPairRow } from "./testQueries.js";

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

const STATUS_RANK: Record<FlakinessStatus, number> = {
  confirmed: 0,
  suspected: 1,
  consistent: 2,
  "insufficient-data": 3,
};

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

export function compareRankedTests(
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

export function computeSummaryCounts(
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
