import mongoose from "mongoose";
import { ResultModel } from "../ingestion/resultModel.js";
import type { WindowDays } from "./testSchemas.js";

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
    {
      $group: {
        _id: {
          testId: "$testId",
          commitSha: "$commitSha",
          environment: "$environment",
        },
        // suite and name are constant for a given testId, so no pre-sort is needed.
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
