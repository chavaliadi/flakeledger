import request from "supertest";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { createApp } from "../app.js";
import { UserModel } from "../auth/userModel.js";
import { ProjectModel } from "../projects/projectModel.js";
import { startMongoTestEnv, type MongoTestEnv } from "../test/mongoTestEnv.js";
import { ResultModel } from "./resultModel.js";
import { RunModel } from "./runModel.js";
import { computeTestId } from "./testId.js";

const TEST_JWT_SECRET = "test-jwt-secret-that-is-at-least-32-characters-long";
const SHA_A = "A".repeat(40);
const SHA_A_LOWER = "a".repeat(40);

const SAMPLE_XML = `<testsuite name="checkout">
  <testcase classname="checkout.pay" name="charges card" time="0.2" />
  <testcase classname="checkout.pay" name="handles declined" time="0.3">
    <failure message="declined">${"x".repeat(2500)}</failure>
  </testcase>
  <testcase classname="checkout.pay" name="skips apple pay" time="0">
    <skipped />
  </testcase>
</testsuite>`;

describe("ingest routes", () => {
  let mongoEnv: MongoTestEnv;
  const app = createApp({
    jwtSecret: TEST_JWT_SECRET,
    isProduction: false,
  });

  async function createProjectWithKey(email: string, projectName: string) {
    const agent = request.agent(app);
    await agent.post("/api/auth/register").send({
      name: "Test User",
      email,
      password: "strong-password-1",
    });
    const res = await agent.post("/api/projects").send({ name: projectName });
    expect(res.status).toBe(201);
    return {
      agent,
      projectId: String(res.body.project.id),
      apiKey: String(res.body.apiKey),
    };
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

  it("produces distinct 24-hex testIds for ambiguous suite/name boundaries", () => {
    const id1 = computeTestId("a", "bc");
    const id2 = computeTestId("ab", "c");
    expect(id1).toMatch(/^[0-9a-f]{24}$/);
    expect(id2).toMatch(/^[0-9a-f]{24}$/);
    expect(id1).not.toBe(id2);
  });

  it("ingests a valid JUnit report, normalizes fields, computes totals, and truncates messages", async () => {
    const { apiKey } = await createProjectWithKey("ada@example.com", "Shop");
    const longMsg = "m".repeat(2500);
    const xml = `<testsuite name="checkout">
      <testcase classname="checkout.pay" name="charges card" time="0.2" />
      <testcase classname="checkout.pay" name="declines card" time="0.3">
        <failure>${longMsg}</failure>
      </testcase>
      <testcase classname="checkout.pay" name="skips apple pay" time="0">
        <skipped />
      </testcase>
    </testsuite>`;

    const res = await request(app)
      .post("/api/ingest")
      .query({
        externalId: "  ci-101  ",
        commitSha: SHA_A,
        environment: "LINUX-CI_1.0",
        ranAt: "2026-01-10T12:00:00Z",
      })
      .set("Authorization", `Bearer ${apiKey}`)
      .set("Content-Type", "application/xml; charset=utf-8")
      .send(xml);

    expect(res.status).toBe(201);
    expect(res.body.duplicate).toBe(false);
    expect(res.body.run).toMatchObject({
      externalId: "ci-101",
      commitSha: SHA_A_LOWER,
      environment: "linux-ci_1.0",
      ranAt: "2026-01-10T12:00:00.000Z",
      totals: { total: 3, passed: 1, failed: 1, skipped: 1 },
    });
    expect(res.body.failures.blocking).toEqual([
      {
        testId: computeTestId("checkout.pay", "declines card"),
        suite: "checkout.pay",
        name: "declines card",
      },
    ]);
    expect(res.body.failures.quarantined).toEqual([]);

    const savedFailure = await ResultModel.findOne({
      name: "declines card",
    });
    expect(savedFailure?.message).toHaveLength(2000);
  });

  it("returns the same 401 INVALID_API_KEY for missing, malformed, wrong, and rotated keys before reading body", async () => {
    const { agent, projectId, apiKey } = await createProjectWithKey(
      "ada@example.com",
      "Shop",
    );

    const missing = await request(app)
      .post("/api/ingest")
      .set("Content-Type", "text/plain")
      .send("not xml");
    const malformed = await request(app)
      .post("/api/ingest")
      .set("Authorization", "Bearer bad-format")
      .set("Content-Type", "text/plain")
      .send("not xml");
    const unknown = await request(app)
      .post("/api/ingest")
      .set("Authorization", `Bearer flk_${"z".repeat(43)}`)
      .set("Content-Type", "text/plain")
      .send("not xml");

    await agent.post(`/api/projects/${projectId}/rotate-key`);
    const rotated = await request(app)
      .post("/api/ingest")
      .set("Authorization", `Bearer ${apiKey}`)
      .set("Content-Type", "application/xml")
      .send(SAMPLE_XML);

    for (const res of [missing, malformed, unknown, rotated]) {
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe("INVALID_API_KEY");
    }
    expect(missing.body).toEqual(unknown.body);
    expect(unknown.body).toEqual(rotated.body);
  });

  it("rejects unsupported Content-Type with 415 UNSUPPORTED_MEDIA_TYPE", async () => {
    const { apiKey } = await createProjectWithKey("ada@example.com", "Shop");
    const res = await request(app)
      .post("/api/ingest")
      .query({
        externalId: "ci-1",
        commitSha: SHA_A_LOWER,
        environment: "linux",
      })
      .set("Authorization", `Bearer ${apiKey}`)
      .set("Content-Type", "application/json")
      .send({ xml: SAMPLE_XML });

    expect(res.status).toBe(415);
    expect(res.body.error.code).toBe("UNSUPPORTED_MEDIA_TYPE");
  });

  it("validates every query parameter", async () => {
    const { apiKey } = await createProjectWithKey("ada@example.com", "Shop");
    const futureIso = new Date(Date.now() + 10 * 60 * 1000).toISOString();

    const invalidCases: Array<[Record<string, string>, string]> = [
      [{ commitSha: SHA_A_LOWER, environment: "linux" }, "externalId"],
      [
        {
          externalId: "a".repeat(201),
          commitSha: SHA_A_LOWER,
          environment: "linux",
        },
        "externalId",
      ],
      [{ externalId: "ci-1", commitSha: "abc", environment: "linux" }, "commitSha"],
      [
        { externalId: "ci-1", commitSha: "g".repeat(40), environment: "linux" },
        "commitSha",
      ],
      [
        { externalId: "ci-1", commitSha: SHA_A_LOWER, environment: "bad env!" },
        "environment",
      ],
      [
        {
          externalId: "ci-1",
          commitSha: SHA_A_LOWER,
          environment: "a".repeat(61),
        },
        "environment",
      ],
      [
        {
          externalId: "ci-1",
          commitSha: SHA_A_LOWER,
          environment: "linux",
          ranAt: "2026-01-10T12:00:00",
        },
        "ranAt",
      ],
      [
        {
          externalId: "ci-1",
          commitSha: SHA_A_LOWER,
          environment: "linux",
          ranAt: futureIso,
        },
        "ranAt",
      ],
    ];

    for (const [query, field] of invalidCases) {
      const res = await request(app)
        .post("/api/ingest")
        .query(query)
        .set("Authorization", `Bearer ${apiKey}`)
        .set("Content-Type", "text/xml")
        .send(SAMPLE_XML);

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
      expect(res.body.error.fields).toHaveProperty(field);
    }
  });

  it("rejects malformed XML with 400 INVALID_REPORT", async () => {
    const { apiKey } = await createProjectWithKey("ada@example.com", "Shop");
    const res = await request(app)
      .post("/api/ingest")
      .query({
        externalId: "ci-bad-xml",
        commitSha: SHA_A_LOWER,
        environment: "linux",
      })
      .set("Authorization", `Bearer ${apiKey}`)
      .set("Content-Type", "application/xml")
      .send("<testsuite><testcase name='open'>");

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("INVALID_REPORT");
    expect(res.body.error.message).toMatch(/Invalid XML/i);
  });

  it("rejects XML bodies over 5 MB with 413 PAYLOAD_TOO_LARGE", async () => {
    const { apiKey } = await createProjectWithKey("ada@example.com", "Shop");
    const oversized = `<testsuite name="big"><testcase name="t"><failure>${"x".repeat(5 * 1024 * 1024 + 1024)}</failure></testcase></testsuite>`;

    const res = await request(app)
      .post("/api/ingest")
      .query({
        externalId: "ci-big",
        commitSha: SHA_A_LOWER,
        environment: "linux",
      })
      .set("Authorization", `Bearer ${apiKey}`)
      .set("Content-Type", "application/xml")
      .send(oversized);

    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe("PAYLOAD_TOO_LARGE");
  });

  it("rejects reports with more than 10,000 test cases with 413 REPORT_TOO_LARGE", async () => {
    const { apiKey } = await createProjectWithKey("ada@example.com", "Shop");
    const cases = Array.from(
      { length: 10_001 },
      (_, idx) => `<testcase name="t${idx}"/>`,
    ).join("");
    const xml = `<testsuite name="huge">${cases}</testsuite>`;

    const res = await request(app)
      .post("/api/ingest")
      .query({
        externalId: "ci-many",
        commitSha: SHA_A_LOWER,
        environment: "linux",
      })
      .set("Authorization", `Bearer ${apiKey}`)
      .set("Content-Type", "application/xml")
      .send(xml);

    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe("REPORT_TOO_LARGE");
  });

  it("returns the saved run with 200 when the same externalId is uploaded twice", async () => {
    const { apiKey } = await createProjectWithKey("ada@example.com", "Shop");

    const first = await request(app)
      .post("/api/ingest")
      .query({
        externalId: "ci-dup",
        commitSha: SHA_A_LOWER,
        environment: "linux",
      })
      .set("Authorization", `Bearer ${apiKey}`)
      .set("Content-Type", "application/xml")
      .send(SAMPLE_XML);

    const second = await request(app)
      .post("/api/ingest")
      .query({
        externalId: "ci-dup",
        commitSha: "b".repeat(40),
        environment: "macos",
      })
      .set("Authorization", `Bearer ${apiKey}`)
      .set("Content-Type", "application/xml")
      .send(`<testsuite name="other"><testcase name="only pass" /></testsuite>`);

    expect(first.status).toBe(201);
    expect(second.status).toBe(200);
    expect(second.body.duplicate).toBe(true);
    expect(second.body.run).toEqual(first.body.run);
    expect(await RunModel.countDocuments()).toBe(1);
    expect(await ResultModel.countDocuments()).toBe(3);
  });

  it("handles two identical concurrent uploads by creating only one run and one set of results", async () => {
    const { apiKey } = await createProjectWithKey("ada@example.com", "Shop");
    const upload = () =>
      request(app)
        .post("/api/ingest")
        .query({
          externalId: "ci-race",
          commitSha: SHA_A_LOWER,
          environment: "linux",
        })
        .set("Authorization", `Bearer ${apiKey}`)
        .set("Content-Type", "application/xml")
        .send(SAMPLE_XML);

    const [a, b] = await Promise.all([upload(), upload()]);
    const statuses = [a.status, b.status].sort((x, y) => x - y);

    expect(statuses).toEqual([200, 201]);
    expect(a.body.run.id).toBe(b.body.run.id);
    expect(await RunModel.countDocuments()).toBe(1);
    expect(await ResultModel.countDocuments()).toBe(3);
  });

  it("allows the same externalId in two different projects", async () => {
    const shop = await createProjectWithKey("ada@example.com", "Shop");
    const api = await createProjectWithKey("grace@example.com", "API");

    const res1 = await request(app)
      .post("/api/ingest")
      .query({
        externalId: "build-1",
        commitSha: SHA_A_LOWER,
        environment: "linux",
      })
      .set("Authorization", `Bearer ${shop.apiKey}`)
      .set("Content-Type", "application/xml")
      .send(SAMPLE_XML);
    const res2 = await request(app)
      .post("/api/ingest")
      .query({
        externalId: "build-1",
        commitSha: SHA_A_LOWER,
        environment: "linux",
      })
      .set("Authorization", `Bearer ${api.apiKey}`)
      .set("Content-Type", "application/xml")
      .send(SAMPLE_XML);

    expect(res1.status).toBe(201);
    expect(res2.status).toBe(201);
    expect(res1.body.run.id).not.toBe(res2.body.run.id);
    expect(await RunModel.countDocuments()).toBe(2);
  });

  it("keeps both retry results and treats a test as blocking only if its last attempt failed", async () => {
    const { apiKey } = await createProjectWithKey("ada@example.com", "Shop");
    const xml = `<testsuite name="retries">
      <testcase classname="cart" name="flaky ok" time="0.2">
        <failure message="boom" />
      </testcase>
      <testcase classname="cart" name="flaky ok" time="0.1" />
      <testcase classname="cart" name="still failing" time="0.1" />
      <testcase classname="cart" name="still failing" time="0.2">
        <failure message="still broken" />
      </testcase>
    </testsuite>`;

    const res = await request(app)
      .post("/api/ingest")
      .query({
        externalId: "ci-retries",
        commitSha: SHA_A_LOWER,
        environment: "linux",
      })
      .set("Authorization", `Bearer ${apiKey}`)
      .set("Content-Type", "application/xml")
      .send(xml);

    expect(res.status).toBe(201);
    expect(res.body.run.totals).toEqual({
      total: 4,
      passed: 2,
      failed: 2,
      skipped: 0,
    });
    expect(res.body.failures.blocking).toEqual([
      {
        testId: computeTestId("cart", "still failing"),
        suite: "cart",
        name: "still failing",
      },
    ]);
    expect(await ResultModel.countDocuments()).toBe(4);
  });

  it("does not treat a Surefire flakyFailure-only testcase as a blocking failure", async () => {
    const { apiKey } = await createProjectWithKey("ada@example.com", "Shop");
    const xml = `<testsuite name="checkout">
      <testcase classname="checkout.pay" name="retries once" time="0.2">
        <flakyFailure message="temporary timeout" />
      </testcase>
    </testsuite>`;

    const res = await request(app)
      .post("/api/ingest")
      .query({
        externalId: "ci-surefire-flaky",
        commitSha: SHA_A_LOWER,
        environment: "linux",
      })
      .set("Authorization", `Bearer ${apiKey}`)
      .set("Content-Type", "application/xml")
      .send(xml);

    expect(res.status).toBe(201);
    expect(res.body.run.totals).toEqual({
      total: 2,
      passed: 1,
      failed: 1,
      skipped: 0,
    });
    expect(res.body.failures.blocking).toEqual([]);
    expect(await ResultModel.countDocuments()).toBe(2);
  });

  it("rolls back the run if saving results fails", async () => {
    const { apiKey } = await createProjectWithKey("ada@example.com", "Shop");
    const spy = vi
      .spyOn(ResultModel, "insertMany")
      .mockRejectedValueOnce(new Error("simulated insert failure"));
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      const res = await request(app)
        .post("/api/ingest")
        .query({
          externalId: "ci-rollback",
          commitSha: SHA_A_LOWER,
          environment: "linux",
        })
        .set("Authorization", `Bearer ${apiKey}`)
        .set("Content-Type", "application/xml")
        .send(SAMPLE_XML);

      expect(res.status).toBe(500);
      expect(await RunModel.countDocuments()).toBe(0);
      expect(await ResultModel.countDocuments()).toBe(0);
    } finally {
      spy.mockRestore();
      errorSpy.mockRestore();
    }
  });

  it("checks optional projectId against the API key without leaking the key's project", async () => {
    const shop = await createProjectWithKey("ada@example.com", "Shop");
    const other = await createProjectWithKey("grace@example.com", "Other");

    // Matching projectId succeeds.
    const matching = await request(app)
      .post("/api/ingest")
      .query({
        projectId: shop.projectId,
        externalId: "pid-match",
        commitSha: SHA_A_LOWER,
        environment: "linux",
      })
      .set("Authorization", `Bearer ${shop.apiKey}`)
      .set("Content-Type", "application/xml")
      .send(SAMPLE_XML);
    expect(matching.status).toBe(201);
    expect(matching.body.run.projectId).toBe(shop.projectId);

    // Non-matching projectId returns 403, leaks nothing, and saves nothing in either project.
    const mismatch = await request(app)
      .post("/api/ingest")
      .query({
        projectId: other.projectId,
        externalId: "pid-mismatch",
        commitSha: SHA_A_LOWER,
        environment: "linux",
      })
      .set("Authorization", `Bearer ${shop.apiKey}`)
      .set("Content-Type", "application/xml")
      .send(SAMPLE_XML);
    expect(mismatch.status).toBe(403);
    expect(mismatch.body).toEqual({
      error: {
        code: "API_KEY_PROJECT_MISMATCH",
        message: "This API key belongs to a different project",
      },
    });
    expect(JSON.stringify(mismatch.body)).not.toContain(shop.projectId);
    expect(await RunModel.countDocuments({ externalId: "pid-mismatch" })).toBe(
      0,
    );
    expect(await RunModel.countDocuments({ projectId: other.projectId })).toBe(
      0,
    );
    expect(await RunModel.countDocuments({ projectId: shop.projectId })).toBe(1);

    // Badly formatted projectId returns 400.
    const malformed = await request(app)
      .post("/api/ingest")
      .query({
        projectId: "not-a-valid-id",
        externalId: "pid-bad",
        commitSha: SHA_A_LOWER,
        environment: "linux",
      })
      .set("Authorization", `Bearer ${shop.apiKey}`)
      .set("Content-Type", "application/xml")
      .send(SAMPLE_XML);
    expect(malformed.status).toBe(400);
    expect(malformed.body.error.code).toBe("VALIDATION_ERROR");
    expect(malformed.body.error.fields).toHaveProperty("projectId");

    // Missing projectId continues to work as before.
    const missing = await request(app)
      .post("/api/ingest")
      .query({
        externalId: "pid-missing",
        commitSha: SHA_A_LOWER,
        environment: "linux",
      })
      .set("Authorization", `Bearer ${shop.apiKey}`)
      .set("Content-Type", "application/xml")
      .send(SAMPLE_XML);
    expect(missing.status).toBe(201);
    expect(missing.body.run.projectId).toBe(shop.projectId);
  });
});
