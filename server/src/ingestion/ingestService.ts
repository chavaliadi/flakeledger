import mongoose from "mongoose";
import { isDuplicateKeyError } from "../config/db.js";
import { AppError } from "../http/errors.js";
import { QuarantineModel } from "../quarantines/quarantineModel.js";
import {
  type JUnitTestResult,
  JUnitParseError,
  parseJUnitXml,
} from "./junitParser.js";
import { ResultModel } from "./resultModel.js";
import { RunModel } from "./runModel.js";
import { computeTestId } from "./testId.js";

const MAX_TEST_CASES = 10_000;
const MAX_MESSAGE_LENGTH = 2_000;

export interface RunTotals {
  total: number;
  passed: number;
  failed: number;
  skipped: number;
}

export interface PublicRun {
  id: string;
  projectId: string;
  externalId: string;
  commitSha: string;
  environment: string;
  ranAt: string;
  totals: RunTotals;
}

export interface FailedTestRef {
  testId: string;
  suite: string;
  name: string;
}

export interface IngestFailures {
  blocking: FailedTestRef[];
  quarantined: FailedTestRef[];
}

export interface IngestInput {
  projectId: string;
  externalId: string;
  commitSha: string;
  environment: string;
  ranAt: Date;
  xml: string;
}

export interface IngestResponse {
  run: PublicRun;
  duplicate: boolean;
  failures: IngestFailures;
}

interface ParsedResultWithId extends JUnitTestResult {
  testId: string;
  truncatedMessage: string | null;
}

export function toPublicRun(run: {
  _id: mongoose.Types.ObjectId;
  projectId: mongoose.Types.ObjectId;
  externalId: string;
  commitSha: string;
  environment: string;
  ranAt: Date;
  totals: RunTotals;
}): PublicRun {
  return {
    id: run._id.toString(),
    projectId: run.projectId.toString(),
    externalId: run.externalId,
    commitSha: run.commitSha,
    environment: run.environment,
    ranAt: run.ranAt.toISOString(),
    totals: {
      total: run.totals.total,
      passed: run.totals.passed,
      failed: run.totals.failed,
      skipped: run.totals.skipped,
    },
  };
}

function computeTotals(results: readonly ParsedResultWithId[]): RunTotals {
  let passed = 0;
  let failed = 0;
  let skipped = 0;

  for (const result of results) {
    if (result.status === "passed") {
      passed += 1;
    } else if (result.status === "failed") {
      failed += 1;
    } else {
      skipped += 1;
    }
  }

  return {
    total: results.length,
    passed,
    failed,
    skipped,
  };
}

function findLastAttemptFailures(
  results: readonly {
    testId: string;
    suite: string;
    name: string;
    status: "passed" | "failed" | "skipped";
  }[],
): FailedTestRef[] {
  const lastByTestId = new Map<
    string,
    { testId: string; suite: string; name: string; status: string }
  >();

  for (const result of results) {
    lastByTestId.set(result.testId, result);
  }

  const failures: FailedTestRef[] = [];
  for (const entry of lastByTestId.values()) {
    if (entry.status === "failed") {
      failures.push({
        testId: entry.testId,
        suite: entry.suite,
        name: entry.name,
      });
    }
  }
  return failures;
}

function parseReport(xml: string): ParsedResultWithId[] {
  let parsed: JUnitTestResult[];
  try {
    parsed = parseJUnitXml(xml);
  } catch (err) {
    if (err instanceof JUnitParseError) {
      throw new AppError(400, "INVALID_REPORT", err.message);
    }
    throw err;
  }

  if (parsed.length > MAX_TEST_CASES) {
    throw new AppError(
      413,
      "REPORT_TOO_LARGE",
      `Report exceeds maximum of ${MAX_TEST_CASES} test cases`,
    );
  }

  return parsed.map((item) => ({
    ...item,
    testId: computeTestId(item.suite, item.name),
    truncatedMessage:
      item.message === null ? null : item.message.slice(0, MAX_MESSAGE_LENGTH),
  }));
}

async function partitionFailuresByQuarantine(
  projectId: string,
  failures: readonly FailedTestRef[],
): Promise<IngestFailures> {
  if (failures.length === 0) {
    return { blocking: [], quarantined: [] };
  }

  const active = await QuarantineModel.find({
    projectId,
    releasedAt: null,
    testId: { $in: failures.map((item) => item.testId) },
  }).select("testId");

  const quarantinedIds = new Set(active.map((doc) => doc.testId));
  const blocking: FailedTestRef[] = [];
  const quarantined: FailedTestRef[] = [];

  for (const failure of failures) {
    if (quarantinedIds.has(failure.testId)) {
      quarantined.push(failure);
    } else {
      blocking.push(failure);
    }
  }

  return { blocking, quarantined };
}

async function buildDuplicateResponse(
  projectId: string,
  externalId: string,
): Promise<IngestResponse | null> {
  const existing = await RunModel.findOne({ projectId, externalId });
  if (!existing) {
    return null;
  }

  // Sort by insertion order (_id ascending) so retries replay in report order.
  const savedResults = await ResultModel.find({ runId: existing._id })
    .sort({ _id: 1 })
    .select("testId suite name status");

  const failures = await partitionFailuresByQuarantine(
    projectId,
    findLastAttemptFailures(savedResults),
  );

  return {
    run: toPublicRun(existing),
    duplicate: true,
    failures,
  };
}

export async function ingestReport(input: IngestInput): Promise<IngestResponse> {
  const parsed = parseReport(input.xml);
  const existing = await buildDuplicateResponse(
    input.projectId,
    input.externalId,
  );
  if (existing) {
    return existing;
  }

  const totals = computeTotals(parsed);
  const session = await mongoose.startSession();
  let createdRun: PublicRun | null = null;

  try {
    await session.withTransaction(async () => {
      const [run] = await RunModel.create(
        [
          {
            projectId: input.projectId,
            externalId: input.externalId,
            commitSha: input.commitSha,
            environment: input.environment,
            ranAt: input.ranAt,
            totals,
          },
        ],
        { session },
      );

      if (!run) {
        throw new Error("Run document was not returned by MongoDB");
      }

      const resultDocs = parsed.map((item) => ({
        projectId: input.projectId,
        runId: run._id,
        testId: item.testId,
        suite: item.suite,
        name: item.name,
        commitSha: input.commitSha,
        environment: input.environment,
        status: item.status,
        durationMs: item.durationMs,
        message: item.truncatedMessage,
        ranAt: input.ranAt,
      }));

      // Ordered insert preserves report attempt order for retry handling.
      await ResultModel.insertMany(resultDocs, { ordered: true, session });
      createdRun = toPublicRun(run);
    });
  } catch (err) {
    if (isDuplicateKeyError(err)) {
      const duplicate = await buildDuplicateResponse(
        input.projectId,
        input.externalId,
      );
      if (duplicate) {
        return duplicate;
      }
    }
    throw err;
  } finally {
    await session.endSession();
  }

  if (!createdRun) {
    throw new Error("Transaction completed without creating a run");
  }

  const failures = await partitionFailuresByQuarantine(
    input.projectId,
    findLastAttemptFailures(parsed),
  );

  return {
    run: createdRun,
    duplicate: false,
    failures,
  };
}
