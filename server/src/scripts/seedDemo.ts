import { createHash } from "node:crypto";
import mongoose from "mongoose";
import { registerUser } from "../auth/authService.js";
import { UserModel } from "../auth/userModel.js";
import { connectDatabase, ensureDatabaseIndexes } from "../config/db.js";
import { loadEnv } from "../config/env.js";
import { ingestReport } from "../ingestion/ingestService.js";
import { ResultModel } from "../ingestion/resultModel.js";
import { RunModel } from "../ingestion/runModel.js";
import { computeTestId } from "../ingestion/testId.js";
import { ProjectModel } from "../projects/projectModel.js";
import { createProject } from "../projects/projectService.js";
import { QuarantineModel } from "../quarantines/quarantineModel.js";
import { createQuarantine } from "../quarantines/quarantineService.js";
import { listTestsForProject } from "../tests/testListService.js";

const DEMO_NAME = "Demo User";
const DEMO_EMAIL = "demo@flakeledger.local";
const DEMO_PASSWORD = "demo-password-123";
const DEMO_PROJECT_NAME = "Demo shop";
const MS_PER_DAY = 24 * 60 * 60 * 1000;

interface CaseSpec {
  suite: string;
  name: string;
  status: "passed" | "failed" | "skipped";
  timeSeconds: number;
  message?: string;
}

interface RunSpec {
  externalId: string;
  commitSha: string;
  environment: string;
  daysAgo: number;
  minutesOffset: number;
  cases: CaseSpec[];
}

const COMMITS = Array.from({ length: 10 }, (_, index) =>
  createHash("sha1")
    .update(`flakeledger-demo-commit-${index + 1}`, "utf8")
    .digest("hex"),
);

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function buildXml(cases: readonly CaseSpec[]): string {
  const nodes = cases.map((test) => {
    const attrs = `classname="${escapeXml(test.suite)}" name="${escapeXml(test.name)}" time="${test.timeSeconds.toFixed(3)}"`;
    if (test.status === "passed") {
      return `  <testcase ${attrs} />`;
    }
    if (test.status === "skipped") {
      const msgAttr = test.message
        ? ` message="${escapeXml(test.message)}"`
        : "";
      return `  <testcase ${attrs}><skipped${msgAttr} /></testcase>`;
    }
    const msgAttr = test.message
      ? ` message="${escapeXml(test.message)}"`
      : "";
    return `  <testcase ${attrs}><failure${msgAttr} /></testcase>`;
  });
  return `<testsuite name="demo-shop">\n${nodes.join("\n")}\n</testsuite>`;
}

function buildDeterministicRuns(): RunSpec[] {
  const runs: RunSpec[] = [];

  for (let commitIdx = 0; commitIdx < COMMITS.length; commitIdx += 1) {
    const commitSha = COMMITS[commitIdx];
    if (!commitSha) {
      continue;
    }
    const envs: Array<"linux" | "macos"> = ["linux", "macos"];

    for (let envIdx = 0; envIdx < envs.length; envIdx += 1) {
      const environment = envs[envIdx] ?? "linux";
      for (let attempt = 0; attempt < 2; attempt += 1) {
        const runNumber = commitIdx * 4 + envIdx * 2 + attempt + 1;
        const daysAgo = 25 - commitIdx * 2.4;
        const minutesOffset = envIdx * 2 + attempt;
        const isPaymentRetryRun =
          commitIdx === 9 && environment === "linux" && attempt === 1;

        const cases: CaseSpec[] = [
          {
            suite: "auth.login",
            name: "accepts valid email and password",
            status: "passed",
            timeSeconds: 0.14 + attempt * 0.01,
          },
          {
            suite: "auth.login",
            name: "rejects invalid password",
            status: "passed",
            timeSeconds: 0.11,
          },
          {
            suite: "catalog.product",
            name: "renders gallery thumbnails",
            status: "passed",
            timeSeconds: 0.32,
          },
          {
            suite: "catalog.product",
            name: "shows stock count badge",
            status: "passed",
            timeSeconds: 0.19,
          },
          {
            suite: "account.profile",
            name: "saves display name",
            status: "passed",
            timeSeconds: 0.24,
          },
          {
            suite: "checkout.coupons",
            name: "applies holiday promo code",
            status: "passed",
            timeSeconds: 0.29,
          },
          // Skipped test on macos runs; skipped results do not affect flakiness score.
          {
            suite: "notifications.email",
            name: "sends order confirmation receipt",
            status: environment === "macos" ? "skipped" : "passed",
            timeSeconds: environment === "macos" ? 0 : 0.41,
            message:
              environment === "macos" ? "SMTP sandbox disabled on macos" : undefined,
          },
          // Real regression: passes on commits 0-7, fails on commits 8-9 in both envs.
          {
            suite: "orders.refund",
            name: "calculates partial refund amount",
            status: commitIdx >= 8 ? "failed" : "passed",
            timeSeconds: 0.22,
            message:
              commitIdx >= 8 ? "Expected 15.00 but received 14.99" : undefined,
          },
          // Fails only on macos (consistent on both linux and macos -> not flaky).
          {
            suite: "shipping.rates",
            name: "formats decimal weight on macos",
            status: environment === "macos" ? "failed" : "passed",
            timeSeconds: 0.16,
            message:
              environment === "macos"
                ? "Locale formatted 2,5 kg instead of 2.5 kg"
                : undefined,
          },
          // Confirmed flake #1 (also quarantined): conflicts on 3 linux pairs.
          // Replaced by an explicit fail-then-pass retry pair on the retry run below.
          ...(isPaymentRetryRun
            ? []
            : [
                {
                  suite: "checkout.payment",
                  name: "retries card charge after gateway timeout",
                  status: (environment === "linux" &&
                  (commitIdx === 2 || commitIdx === 5 || commitIdx === 9) &&
                  attempt === 0
                    ? "failed"
                    : "passed") as "passed" | "failed",
                  timeSeconds: 0.85,
                  message:
                    environment === "linux" &&
                    (commitIdx === 2 || commitIdx === 5 || commitIdx === 9) &&
                    attempt === 0
                      ? "Gateway mock timed out after 800ms"
                      : undefined,
                },
              ]),
          // Confirmed flake #2: conflicts on 2 macos pairs.
          {
            suite: "checkout.cart",
            name: "updates quantity badge after rapid clicks",
            status:
              environment === "macos" &&
              (commitIdx === 4 || commitIdx === 8) &&
              attempt === 1
                ? "failed"
                : "passed",
            timeSeconds: 0.37,
            message:
              environment === "macos" &&
              (commitIdx === 4 || commitIdx === 8) &&
              attempt === 1
                ? "Badge text remained 1 instead of 2"
                : undefined,
          },
          // Suspected flake #1: conflicts on exactly 1 linux pair.
          {
            suite: "search.results",
            name: "debounces filter query before rendering",
            status:
              environment === "linux" && commitIdx === 6 && attempt === 0
                ? "failed"
                : "passed",
            timeSeconds: 0.44,
            message:
              environment === "linux" && commitIdx === 6 && attempt === 0
                ? "Stale search results still rendered"
                : undefined,
          },
          // Suspected flake #2: conflicts on exactly 1 macos pair.
          {
            suite: "auth.session",
            name: "refreshes expiring token in background",
            status:
              environment === "macos" && commitIdx === 7 && attempt === 0
                ? "failed"
                : "passed",
            timeSeconds: 0.27,
            message:
              environment === "macos" && commitIdx === 7 && attempt === 0
                ? "Refresh promise settled after navigation"
                : undefined,
          },
        ];

        // Include an in-report retry (exactly 2 attempts: fail then pass) on one run.
        if (isPaymentRetryRun) {
          cases.push({
            suite: "checkout.payment",
            name: "retries card charge after gateway timeout",
            status: "failed",
            timeSeconds: 0.72,
            message: "First attempt timed out before retry succeeded",
          });
          cases.push({
            suite: "checkout.payment",
            name: "retries card charge after gateway timeout",
            status: "passed",
            timeSeconds: 0.31,
          });
        }

        // Single execution only so it stays insufficient-data.
        if (runNumber === 40) {
          cases.push({
            suite: "analytics.export",
            name: "downloads yearly csv archive",
            status: "passed",
            timeSeconds: 1.12,
          });
        }

        runs.push({
          externalId: `demo-ci-${String(runNumber).padStart(2, "0")}`,
          commitSha,
          environment,
          daysAgo,
          minutesOffset,
          cases,
        });
      }
    }
  }

  return runs;
}

async function replaceDemoUser(): Promise<void> {
  const existing = await UserModel.findOne({ email: DEMO_EMAIL }).select("_id");
  if (!existing) {
    return;
  }

  const projects = await ProjectModel.find({ ownerId: existing._id }).select(
    "_id",
  );
  const projectIds = projects.map((project) => project._id);

  if (projectIds.length > 0) {
    await Promise.all([
      QuarantineModel.deleteMany({ projectId: { $in: projectIds } }),
      ResultModel.deleteMany({ projectId: { $in: projectIds } }),
      RunModel.deleteMany({ projectId: { $in: projectIds } }),
      ProjectModel.deleteMany({ _id: { $in: projectIds } }),
    ]);
  }

  await UserModel.deleteOne({ _id: existing._id });
}

async function main(): Promise<void> {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to run demo seed script in production");
  }

  const env = loadEnv();
  await connectDatabase(env.MONGODB_URI);

  try {
    // Reference models before building indexes so every collection exists.
    await ensureDatabaseIndexes();
    await replaceDemoUser();

    const demoUser = await registerUser({
      name: DEMO_NAME,
      email: DEMO_EMAIL,
      password: DEMO_PASSWORD,
    });
    const { project } = await createProject(demoUser.id, DEMO_PROJECT_NAME);

    // Anchor timestamps to the start of the current hour so dates stay deterministic.
    const anchorMs = Math.floor(Date.now() / (60 * 60 * 1000)) * (60 * 60 * 1000);
    const runs = buildDeterministicRuns();

    for (const run of runs) {
      const ranAt = new Date(
        anchorMs -
          Math.round(run.daysAgo * MS_PER_DAY) +
          run.minutesOffset * 60 * 1000,
      );
      await ingestReport({
        projectId: project.id,
        externalId: run.externalId,
        commitSha: run.commitSha,
        environment: run.environment,
        ranAt,
        xml: buildXml(run.cases),
      });
    }

    await createQuarantine({
      ownerId: demoUser.id,
      projectId: project.id,
      testId: computeTestId(
        "checkout.payment",
        "retries card charge after gateway timeout",
      ),
      owner: "Checkout team",
      reason: "Gateway mock intermittently times out under parallel CI load",
    });

    const listed = await listTestsForProject({
      ownerId: demoUser.id,
      projectId: project.id,
      days: 30,
      page: 1,
    });

    process.stdout.write(`Seeded project "${DEMO_PROJECT_NAME}" (${runs.length} runs)\n`);
    process.stdout.write(`Demo login: ${DEMO_EMAIL} / ${DEMO_PASSWORD}\n`);
    process.stdout.write(
      `Status counts (30d): total=${listed.summary.total}, confirmed=${listed.summary.confirmed}, suspected=${listed.summary.suspected}, consistent=${listed.summary.consistent}, insufficientData=${listed.summary.insufficientData}, quarantined=${listed.summary.quarantined}\n`,
    );
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((error: unknown) => {
  const message =
    error instanceof Error ? error.message : "Failed to seed demo data";
  process.stderr.write(`${message}\n`);
  process.exit(1);
});
