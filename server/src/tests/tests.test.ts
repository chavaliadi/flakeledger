import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import { UserModel } from "../auth/userModel.js";
import { ResultModel } from "../ingestion/resultModel.js";
import { RunModel } from "../ingestion/runModel.js";
import { computeTestId } from "../ingestion/testId.js";
import { ProjectModel } from "../projects/projectModel.js";
import { startMongoTestEnv, type MongoTestEnv } from "../test/mongoTestEnv.js";

const TEST_JWT_SECRET = "test-jwt-secret-that-is-at-least-32-characters-long";
const SHA_1 = "1".repeat(40);
const SHA_2 = "2".repeat(40);
const SHA_3 = "3".repeat(40);

function daysAgoIso(daysAgo: number): string {
  return new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000).toISOString();
}

describe("project flaky tests route", () => {
  let mongoEnv: MongoTestEnv;
  const app = createApp({
    jwtSecret: TEST_JWT_SECRET,
    isProduction: false,
  });

  async function createUserAndProject(email: string, name: string) {
    const agent = request.agent(app);
    await agent.post("/api/auth/register").send({
      name: "Owner",
      email,
      password: "strong-password-1",
    });
    const res = await agent.post("/api/projects").send({ name });
    return {
      agent,
      projectId: String(res.body.project.id),
      apiKey: String(res.body.apiKey),
    };
  }

  async function uploadRun(
    apiKey: string,
    opts: {
      externalId: string;
      commitSha: string;
      environment: string;
      ranAt: string;
      xml: string;
    },
  ) {
    const res = await request(app)
      .post("/api/ingest")
      .query({
        externalId: opts.externalId,
        commitSha: opts.commitSha,
        environment: opts.environment,
        ranAt: opts.ranAt,
      })
      .set("Authorization", `Bearer ${apiKey}`)
      .set("Content-Type", "application/xml")
      .send(opts.xml);
    expect(res.status).toBe(201);
  }

  beforeAll(async () => {
    mongoEnv = await startMongoTestEnv();
    await Promise.all([
      UserModel.init(),
      ProjectModel.init(),
      RunModel.init(),
      ResultModel.init(),
    ]);
  }, 120_000);

  beforeEach(async () => {
    await mongoEnv.clearCollections();
  });

  afterAll(async () => {
    await mongoEnv?.stop();
  });

  it("ranks all four statuses, keeps regressions and environments non-flaky, ignores skips, and filters cleanly", async () => {
    const { agent, projectId, apiKey } = await createUserAndProject(
      "ada@example.com",
      "Shop",
    );
    const other = await createUserAndProject("grace@example.com", "Other");

    // Upload a test in another project to confirm strict project isolation.
    await uploadRun(other.apiKey, {
      externalId: "other-1",
      commitSha: SHA_1,
      environment: "linux",
      ranAt: daysAgoIso(1),
      xml: `<testsuite name="other"><testcase name="leaked" /><testcase name="leaked"><failure /></testcase></testsuite>`,
    });

    // Commit 1, linux: run 1
    await uploadRun(apiKey, {
      externalId: "r1",
      commitSha: SHA_1,
      environment: "linux",
      ranAt: daysAgoIso(3),
      xml: `<testsuite name="shop">
        <testcase classname="auth" name="flaky two commits" />
        <testcase classname="cart" name="flaky one commit" />
        <testcase classname="billing" name="real regression" />
        <testcase classname="env" name="only fails on macos" />
        <testcase classname="ui" name="handles .*(regex)" />
        <testcase classname="single" name="only once" />
        <testcase classname="old" name="stale flaky"><failure /></testcase>
      </testsuite>`,
    });
    // Commit 1, linux: run 2
    await uploadRun(apiKey, {
      externalId: "r2",
      commitSha: SHA_1,
      environment: "linux",
      ranAt: daysAgoIso(2),
      xml: `<testsuite name="shop">
        <testcase classname="auth" name="flaky two commits"><failure message="boom" /></testcase>
        <testcase classname="cart" name="flaky one commit"><failure /></testcase>
        <testcase classname="billing" name="real regression" />
        <testcase classname="env" name="only fails on macos" />
        <testcase classname="ui" name="handles .*(regex)"><skipped /></testcase>
        <testcase classname="ui" name="handles .*(regex)" />
      </testsuite>`,
    });
    // Commit 2, linux: run 1 & 2
    await uploadRun(apiKey, {
      externalId: "r3",
      commitSha: SHA_2,
      environment: "linux",
      ranAt: daysAgoIso(2),
      xml: `<testsuite name="shop">
        <testcase classname="auth" name="flaky two commits" />
        <testcase classname="cart" name="flaky one commit" />
        <testcase classname="billing" name="real regression"><failure /></testcase>
      </testsuite>`,
    });
    await uploadRun(apiKey, {
      externalId: "r4",
      commitSha: SHA_2,
      environment: "linux",
      ranAt: daysAgoIso(1),
      xml: `<testsuite name="shop">
        <testcase classname="auth" name="flaky two commits"><failure /></testcase>
        <testcase classname="cart" name="flaky one commit" />
        <testcase classname="billing" name="real regression"><failure /></testcase>
      </testsuite>`,
    });
    // Commit 1, macos: 2 failures for env test -> different env from linux so NOT flaky.
    await uploadRun(apiKey, {
      externalId: "r5",
      commitSha: SHA_1,
      environment: "macos",
      ranAt: daysAgoIso(1),
      xml: `<testsuite name="shop">
        <testcase classname="env" name="only fails on macos"><failure /></testcase>
        <testcase classname="env" name="only fails on macos"><failure /></testcase>
      </testsuite>`,
    });
    // Outside 7-day and 30-day windows for "stale flaky" (40 days ago, passes + fails).
    await uploadRun(apiKey, {
      externalId: "r-old",
      commitSha: SHA_3,
      environment: "linux",
      ranAt: daysAgoIso(40),
      xml: `<testsuite name="shop">
        <testcase classname="old" name="stale flaky" />
        <testcase classname="old" name="stale flaky"><failure /></testcase>
      </testsuite>`,
    });

    const res30 = await agent.get(`/api/projects/${projectId}/tests?days=30`);
    expect(res30.status).toBe(200);
    expect(res30.body.days).toBe(30);
    expect(res30.body.summary).toEqual({
      total: 7,
      confirmed: 1,
      suspected: 1,
      consistent: 3,
      insufficientData: 2,
      quarantined: 0,
    });

    const byName = new Map<string, Record<string, unknown>>(
      res30.body.tests.map((t: Record<string, unknown>) => [String(t.name), t]),
    );
    expect(byName.has("leaked")).toBe(false);
    expect(byName.get("flaky two commits")).toMatchObject({
      testId: computeTestId("auth", "flaky two commits"),
      status: "confirmed",
      score: 1,
      comparablePairs: 2,
      conflictingPairs: 2,
      quarantine: null,
    });
    expect(byName.get("flaky one commit")).toMatchObject({
      status: "suspected",
      score: 0.5,
      comparablePairs: 2,
      conflictingPairs: 1,
    });
    expect(byName.get("real regression")).toMatchObject({
      status: "consistent",
      score: 0,
    });
    expect(byName.get("only fails on macos")).toMatchObject({
      status: "consistent",
      score: 0,
    });
    expect(byName.get("handles .*(regex)")).toMatchObject({
      status: "consistent",
      score: 0,
      passed: 2,
      failed: 0,
      skipped: 1,
    });
    expect(byName.get("only once")).toMatchObject({
      status: "insufficient-data",
      score: 0,
    });
    expect(byName.get("stale flaky")).toMatchObject({
      status: "insufficient-data",
      passed: 0,
      failed: 1,
    });

    // Verify ranking order: confirmed, suspected, consistent, insufficient-data.
    expect(res30.body.tests[0].status).toBe("confirmed");
    expect(res30.body.tests[1].status).toBe("suspected");
    expect(res30.body.tests[2].status).toBe("consistent");
    expect(res30.body.tests[5].status).toBe("insufficient-data");

    // 90-day window picks up the old conflicting pair for "stale flaky".
    const res90 = await agent.get(
      `/api/projects/${projectId}/tests?days=90&search=stale`,
    );
    expect(res90.body.tests[0]).toMatchObject({
      name: "stale flaky",
      status: "suspected",
      comparablePairs: 1,
      conflictingPairs: 1,
    });

    // status filter keeps summary counts over the full window.
    const filtered = await agent.get(
      `/api/projects/${projectId}/tests?days=30&status=suspected`,
    );
    expect(filtered.body.totalItems).toBe(1);
    expect(filtered.body.tests[0].name).toBe("flaky one commit");
    expect(filtered.body.summary.total).toBe(7);

    // Search with regex metacharacters is treated strictly as literal text.
    const regexSearch = await agent.get(
      `/api/projects/${projectId}/tests?days=30&search=${encodeURIComponent(".*(")}`,
    );
    expect(regexSearch.status).toBe(200);
    expect(regexSearch.body.tests).toHaveLength(1);
    expect(regexSearch.body.tests[0].name).toBe("handles .*(regex)");
    expect(regexSearch.body.summary.total).toBe(7);
  });

  it("paginates tests stably with 25 per page and validates query params", async () => {
    const { agent, projectId, apiKey } = await createUserAndProject(
      "ada@example.com",
      "Shop",
    );
    const cases = Array.from(
      { length: 27 },
      (_, idx) => `<testcase classname="suite" name="test-${String(idx).padStart(2, "0")}" />`,
    ).join("");
    await uploadRun(apiKey, {
      externalId: "p1",
      commitSha: SHA_1,
      environment: "linux",
      ranAt: daysAgoIso(1),
      xml: `<testsuite name="suite">${cases}</testsuite>`,
    });

    const page1 = await agent.get(`/api/projects/${projectId}/tests?page=1`);
    const page2 = await agent.get(`/api/projects/${projectId}/tests?page=2`);
    expect(page1.body.pageSize).toBe(25);
    expect(page1.body.totalItems).toBe(27);
    expect(page1.body.tests).toHaveLength(25);
    expect(page2.body.tests).toHaveLength(2);

    const allIds = [...page1.body.tests, ...page2.body.tests].map(
      (t: { testId: string }) => t.testId,
    );
    expect(new Set(allIds).size).toBe(27);

    const badDays = await agent.get(`/api/projects/${projectId}/tests?days=14`);
    expect(badDays.status).toBe(400);
    const badStatus = await agent.get(
      `/api/projects/${projectId}/tests?status=flaky`,
    );
    expect(badStatus.status).toBe(400);
    const badSearch = await agent.get(
      `/api/projects/${projectId}/tests?search=${"a".repeat(101)}`,
    );
    expect(badSearch.status).toBe(400);
  });

  it("returns test history, handles invalid/unknown/out-of-window testIds, and matches the list view", async () => {
    const { agent, projectId, apiKey } = await createUserAndProject(
      "ada@example.com",
      "Shop",
    );
    const flakyId = computeTestId("checkout", "submit");
    const staleId = computeTestId("legacy", "old-test");

    await uploadRun(apiKey, {
      externalId: "h-old",
      commitSha: SHA_1,
      environment: "linux",
      ranAt: daysAgoIso(45),
      xml: `<testsuite name="legacy"><testcase classname="legacy" name="old-test" /></testsuite>`,
    });
    await uploadRun(apiKey, {
      externalId: "h-1",
      commitSha: SHA_1,
      environment: "linux",
      ranAt: daysAgoIso(2),
      xml: `<testsuite name="checkout">
        <testcase classname="checkout" name="submit" time="0.2"><failure message="timeout" /></testcase>
        <testcase classname="checkout" name="submit" time="0.1" />
      </testsuite>`,
    });
    await uploadRun(apiKey, {
      externalId: "h-2",
      commitSha: SHA_2,
      environment: "linux",
      ranAt: daysAgoIso(1),
      xml: `<testsuite name="checkout">
        <testcase classname="checkout" name="submit" time="0.3" />
      </testsuite>`,
    });

    // Invalid testId format -> 400.
    const invalidRes = await agent.get(
      `/api/projects/${projectId}/tests/not-a-valid-id`,
    );
    expect(invalidRes.status).toBe(400);
    expect(invalidRes.body.error.code).toBe("INVALID_TEST_ID");

    // Unknown testId -> 404.
    const unknownRes = await agent.get(
      `/api/projects/${projectId}/tests/${"f".repeat(24)}`,
    );
    expect(unknownRes.status).toBe(404);

    // Known test with no results inside 30-day window -> insufficient-data with empty lists.
    const staleRes = await agent.get(
      `/api/projects/${projectId}/tests/${staleId}?days=30`,
    );
    expect(staleRes.status).toBe(200);
    expect(staleRes.body.test).toMatchObject({
      testId: staleId,
      suite: "legacy",
      name: "old-test",
      status: "insufficient-data",
      score: 0,
      comparablePairs: 0,
      conflictingPairs: 0,
    });
    expect(staleRes.body.pairs).toEqual([]);
    expect(staleRes.body.history).toEqual([]);

    // Active test: detail matches list status and score, pairs newest first, retries in stable order.
    const listRes = await agent.get(`/api/projects/${projectId}/tests?days=30`);
    const listItem = listRes.body.tests.find(
      (item: { testId: string }) => item.testId === flakyId,
    );
    const detailRes = await agent.get(
      `/api/projects/${projectId}/tests/${flakyId}?days=30`,
    );
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.days).toBe(30);
    expect(detailRes.body.test.status).toBe(listItem.status);
    expect(detailRes.body.test.score).toBe(listItem.score);
    expect(detailRes.body.pairs).toHaveLength(2);
    expect(detailRes.body.pairs[0]).toMatchObject({
      commitSha: SHA_2,
      environment: "linux",
      passed: 1,
      failed: 0,
      isConflicting: false,
    });
    expect(detailRes.body.pairs[1]).toMatchObject({
      commitSha: SHA_1,
      environment: "linux",
      passed: 1,
      failed: 1,
      isConflicting: true,
    });
    expect(detailRes.body.history).toHaveLength(3);
    expect(detailRes.body.history[0]).toMatchObject({
      externalId: "h-2",
      status: "passed",
    });
    expect(detailRes.body.history[1]).toMatchObject({
      externalId: "h-1",
      status: "passed",
    });
    expect(detailRes.body.history[2]).toMatchObject({
      externalId: "h-1",
      status: "failed",
      message: "timeout",
    });
  });

  it("limits test history to the latest 100 results", async () => {
    const { agent, projectId, apiKey } = await createUserAndProject(
      "ada@example.com",
      "Shop",
    );
    const cases = Array.from(
      { length: 105 },
      () => `<testcase classname="bulk" name="many" time="0.01" />`,
    ).join("");
    await uploadRun(apiKey, {
      externalId: "bulk-1",
      commitSha: SHA_1,
      environment: "linux",
      ranAt: daysAgoIso(1),
      xml: `<testsuite name="bulk">${cases}</testsuite>`,
    });

    const detailRes = await agent.get(
      `/api/projects/${projectId}/tests/${computeTestId("bulk", "many")}?days=30`,
    );
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.history).toHaveLength(100);
  });
});
