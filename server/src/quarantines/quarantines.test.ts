import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import { UserModel } from "../auth/userModel.js";
import { ResultModel } from "../ingestion/resultModel.js";
import { RunModel } from "../ingestion/runModel.js";
import { computeTestId } from "../ingestion/testId.js";
import { ProjectModel } from "../projects/projectModel.js";
import { startMongoTestEnv, type MongoTestEnv } from "../test/mongoTestEnv.js";
import { QuarantineModel } from "./quarantineModel.js";

const TEST_JWT_SECRET = "test-jwt-secret-that-is-at-least-32-characters-long";
const SHA_1 = "1".repeat(40);

describe("project quarantine routes", () => {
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

  async function uploadRun(apiKey: string, externalId: string, xml: string) {
    const res = await request(app)
      .post("/api/ingest")
      .query({
        externalId,
        commitSha: SHA_1,
        environment: "linux",
      })
      .set("Authorization", `Bearer ${apiKey}`)
      .set("Content-Type", "application/xml")
      .send(xml);
    expect(res.status).toBe(201);
    return res;
  }

  beforeAll(async () => {
    mongoEnv = await startMongoTestEnv();
    await Promise.all([
      UserModel.init(),
      ProjectModel.init(),
      RunModel.init(),
      ResultModel.init(),
      QuarantineModel.init(),
    ]);
  }, 120_000);

  beforeEach(async () => {
    await mongoEnv.clearCollections();
  });

  afterAll(async () => {
    await mongoEnv?.stop();
  });

  it("creates, surfaces in tests list/detail, rejects unknown tests, and rejects duplicate active quarantines", async () => {
    const { agent, projectId, apiKey } = await createUserAndProject(
      "ada@example.com",
      "Shop",
    );
    await uploadRun(
      apiKey,
      "q-1",
      `<testsuite name="checkout"><testcase classname="checkout" name="pays" /></testsuite>`,
    );
    const testId = computeTestId("checkout", "pays");

    const unknown = await agent
      .post(`/api/projects/${projectId}/quarantines`)
      .send({ testId: "f".repeat(24), owner: "Ada", reason: "Flaky" });
    expect(unknown.status).toBe(404);

    const created = await agent
      .post(`/api/projects/${projectId}/quarantines`)
      .send({ testId, owner: "Ada", reason: "Timing issue in CI" });
    expect(created.status).toBe(201);
    expect(created.body.quarantine).toMatchObject({
      testId,
      suite: "checkout",
      name: "pays",
      owner: "Ada",
      reason: "Timing issue in CI",
      releasedAt: null,
    });

    const duplicate = await agent
      .post(`/api/projects/${projectId}/quarantines`)
      .send({ testId, owner: "Grace", reason: "Duplicate" });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe("ALREADY_QUARANTINED");

    const listRes = await agent.get(`/api/projects/${projectId}/tests?days=30`);
    expect(listRes.body.summary.quarantined).toBe(1);
    expect(listRes.body.tests[0].quarantine).toMatchObject({
      id: created.body.quarantine.id,
      owner: "Ada",
      reason: "Timing issue in CI",
    });

    const detailRes = await agent.get(
      `/api/projects/${projectId}/tests/${testId}?days=30`,
    );
    expect(detailRes.body.test.quarantine).toMatchObject({
      id: created.body.quarantine.id,
      owner: "Ada",
      reason: "Timing issue in CI",
    });
  });

  it("allows only one active quarantine when two requests arrive at the same time", async () => {
    const { agent, projectId, apiKey } = await createUserAndProject(
      "ada@example.com",
      "Shop",
    );
    await uploadRun(
      apiKey,
      "q-race",
      `<testsuite name="cart"><testcase classname="cart" name="adds" /></testsuite>`,
    );
    const testId = computeTestId("cart", "adds");

    const [a, b] = await Promise.all([
      agent
        .post(`/api/projects/${projectId}/quarantines`)
        .send({ testId, owner: "Ada", reason: "Race A" }),
      agent
        .post(`/api/projects/${projectId}/quarantines`)
        .send({ testId, owner: "Grace", reason: "Race B" }),
    ]);

    const statuses = [a.status, b.status].sort((x, y) => x - y);
    expect(statuses).toEqual([201, 409]);
    expect(await QuarantineModel.countDocuments({ releasedAt: null })).toBe(1);
  });

  it("releases without deleting, rejects double release, and allows quarantining again", async () => {
    const { agent, projectId, apiKey } = await createUserAndProject(
      "ada@example.com",
      "Shop",
    );
    await uploadRun(
      apiKey,
      "q-rel",
      `<testsuite name="auth"><testcase classname="auth" name="refreshes" /></testsuite>`,
    );
    const testId = computeTestId("auth", "refreshes");

    const first = await agent
      .post(`/api/projects/${projectId}/quarantines`)
      .send({ testId, owner: "Ada", reason: "First" });
    const firstId = String(first.body.quarantine.id);

    const released = await agent.delete(
      `/api/projects/${projectId}/quarantines/${firstId}`,
    );
    expect(released.status).toBe(200);
    expect(released.body.quarantine.releasedAt).toBeTypeOf("string");

    const releaseTwice = await agent.delete(
      `/api/projects/${projectId}/quarantines/${firstId}`,
    );
    expect(releaseTwice.status).toBe(404);

    const activeEmpty = await agent.get(
      `/api/projects/${projectId}/quarantines?state=active`,
    );
    expect(activeEmpty.body.quarantines).toEqual([]);

    const second = await agent
      .post(`/api/projects/${projectId}/quarantines`)
      .send({ testId, owner: "Grace", reason: "Second" });
    expect(second.status).toBe(201);

    const all = await agent.get(
      `/api/projects/${projectId}/quarantines?state=all`,
    );
    expect(all.body.quarantines).toHaveLength(2);
    expect(all.body.quarantines[0].reason).toBe("Second");
    expect(all.body.quarantines[1].reason).toBe("First");
    expect(all.body.quarantines[1].releasedAt).toBeTypeOf("string");

    const invalidId = await agent.delete(
      `/api/projects/${projectId}/quarantines/bad-id`,
    );
    expect(invalidId.status).toBe(400);
  });

  it("blocks another user from accessing or changing quarantines", async () => {
    const ada = await createUserAndProject("ada@example.com", "Ada");
    const grace = await createUserAndProject("grace@example.com", "Grace");

    await uploadRun(
      ada.apiKey,
      "q-iso",
      `<testsuite name="s"><testcase classname="s" name="t" /></testsuite>`,
    );
    const testId = computeTestId("s", "t");
    const created = await ada.agent
      .post(`/api/projects/${ada.projectId}/quarantines`)
      .send({ testId, owner: "Ada", reason: "Private" });

    expect(
      (await grace.agent.get(`/api/projects/${ada.projectId}/quarantines`))
        .status,
    ).toBe(404);
    expect(
      (
        await grace.agent
          .post(`/api/projects/${ada.projectId}/quarantines`)
          .send({ testId, owner: "Grace", reason: "Nope" })
      ).status,
    ).toBe(404);
    expect(
      (
        await grace.agent.delete(
          `/api/projects/${ada.projectId}/quarantines/${created.body.quarantine.id}`,
        )
      ).status,
    ).toBe(404);
  });

  it("moves quarantined failing tests out of blocking failures during ingest", async () => {
    const { agent, projectId, apiKey } = await createUserAndProject(
      "ada@example.com",
      "Shop",
    );
    await uploadRun(
      apiKey,
      "seed-1",
      `<testsuite name="shop">
        <testcase classname="shop" name="quarantined fail" />
        <testcase classname="shop" name="normal fail" />
      </testsuite>`,
    );
    const quarantinedId = computeTestId("shop", "quarantined fail");
    const normalId = computeTestId("shop", "normal fail");

    await agent
      .post(`/api/projects/${projectId}/quarantines`)
      .send({ testId: quarantinedId, owner: "Ada", reason: "Investigating" });

    const upload = await uploadRun(
      apiKey,
      "seed-2",
      `<testsuite name="shop">
        <testcase classname="shop" name="quarantined fail"><failure message="known flake" /></testcase>
        <testcase classname="shop" name="normal fail"><failure message="real bug" /></testcase>
      </testsuite>`,
    );

    expect(upload.body.failures).toEqual({
      blocking: [
        {
          testId: normalId,
          suite: "shop",
          name: "normal fail",
        },
      ],
      quarantined: [
        {
          testId: quarantinedId,
          suite: "shop",
          name: "quarantined fail",
        },
      ],
    });
  });

  it("accepts tests without a suite name through upload, list, detail, quarantine, and release", async () => {
    const { agent, projectId, apiKey } = await createUserAndProject(
      "ada@example.com",
      "Shop",
    );
    const expectedTestId = computeTestId("", "adds item");

    const upload = await uploadRun(
      apiKey,
      "no-suite-1",
      `<testsuite><testcase name="adds item"/></testsuite>`,
    );
    expect(upload.body.run.totals).toEqual({
      total: 1,
      passed: 1,
      failed: 0,
      skipped: 0,
    });

    const listRes = await agent.get(`/api/projects/${projectId}/tests?days=30`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.tests).toHaveLength(1);
    expect(listRes.body.tests[0]).toMatchObject({
      testId: expectedTestId,
      suite: "",
      name: "adds item",
    });

    const detailRes = await agent.get(
      `/api/projects/${projectId}/tests/${expectedTestId}?days=30`,
    );
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.test).toMatchObject({
      testId: expectedTestId,
      suite: "",
      name: "adds item",
    });

    const quarantined = await agent
      .post(`/api/projects/${projectId}/quarantines`)
      .send({
        testId: expectedTestId,
        owner: "Ada",
        reason: "No suite test flake",
      });
    expect(quarantined.status).toBe(201);
    expect(quarantined.body.quarantine).toMatchObject({
      testId: expectedTestId,
      suite: "",
      name: "adds item",
      releasedAt: null,
    });

    const released = await agent.delete(
      `/api/projects/${projectId}/quarantines/${quarantined.body.quarantine.id}`,
    );
    expect(released.status).toBe(200);
    expect(released.body.quarantine.releasedAt).toBeTypeOf("string");

    // Missing (undefined) suite must still be rejected by both models.
    await expect(
      new ResultModel({
        projectId,
        runId: upload.body.run.id,
        testId: expectedTestId,
        name: "missing suite",
        commitSha: SHA_1,
        environment: "linux",
        status: "passed",
        durationMs: 0,
        ranAt: new Date(),
      }).validate(),
    ).rejects.toThrow();
    await expect(
      new QuarantineModel({
        projectId,
        testId: expectedTestId,
        name: "missing suite",
        owner: "Ada",
        reason: "Testing validation",
      }).validate(),
    ).rejects.toThrow();
  });
});
