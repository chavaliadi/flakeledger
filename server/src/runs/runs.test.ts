import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import { UserModel } from "../auth/userModel.js";
import { ResultModel } from "../ingestion/resultModel.js";
import { RunModel } from "../ingestion/runModel.js";
import { ProjectModel } from "../projects/projectModel.js";
import { startMongoTestEnv, type MongoTestEnv } from "../test/mongoTestEnv.js";

const TEST_JWT_SECRET = "test-jwt-secret-that-is-at-least-32-characters-long";
const SAMPLE_XML = `<testsuite name="s"><testcase name="ok" /></testsuite>`;
const COMMIT_SHA = "a".repeat(40);

describe("project runs routes", () => {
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

  it("returns an empty page for a project with no runs", async () => {
    const { agent, projectId } = await createUserAndProject(
      "ada@example.com",
      "Empty",
    );

    const res = await agent.get(`/api/projects/${projectId}/runs`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      runs: [],
      page: 1,
      pageSize: 25,
      totalItems: 0,
    });
  });

  it("lists runs newest first with 25 per page", async () => {
    const { agent, projectId, apiKey } = await createUserAndProject(
      "ada@example.com",
      "Shop",
    );
    const baseTime = Date.parse("2026-01-01T00:00:00Z");

    for (let i = 0; i < 27; i += 1) {
      const ranAt = new Date(baseTime + i * 60_000).toISOString();
      const upload = await request(app)
        .post("/api/ingest")
        .query({
          externalId: `run-${String(i).padStart(2, "0")}`,
          commitSha: COMMIT_SHA,
          environment: "linux",
          ranAt,
        })
        .set("Authorization", `Bearer ${apiKey}`)
        .set("Content-Type", "application/xml")
        .send(SAMPLE_XML);
      expect(upload.status).toBe(201);
    }

    const page1 = await agent.get(`/api/projects/${projectId}/runs?page=1`);
    expect(page1.status).toBe(200);
    expect(page1.body.page).toBe(1);
    expect(page1.body.pageSize).toBe(25);
    expect(page1.body.totalItems).toBe(27);
    expect(page1.body.runs).toHaveLength(25);
    expect(page1.body.runs[0].externalId).toBe("run-26");
    expect(page1.body.runs[24].externalId).toBe("run-02");

    const page2 = await agent.get(`/api/projects/${projectId}/runs?page=2`);
    expect(page2.status).toBe(200);
    expect(page2.body.runs.map((r: { externalId: string }) => r.externalId)).toEqual([
      "run-01",
      "run-00",
    ]);
  });

  it("rejects invalid page values with 400", async () => {
    const { agent, projectId } = await createUserAndProject(
      "ada@example.com",
      "Shop",
    );

    for (const badPage of ["0", "-1", "abc", "1.5", ""]) {
      const res = await agent.get(
        `/api/projects/${projectId}/runs?page=${encodeURIComponent(badPage)}`,
      );
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
      expect(res.body.error.fields).toHaveProperty("page");
    }
  });

  it("returns 404 for another user's project and 401 when unauthenticated", async () => {
    const ada = await createUserAndProject("ada@example.com", "Ada");
    const grace = await createUserAndProject("grace@example.com", "Grace");

    const otherRes = await grace.agent.get(
      `/api/projects/${ada.projectId}/runs`,
    );
    expect(otherRes.status).toBe(404);

    const noAuth = await request(app).get(
      `/api/projects/${ada.projectId}/runs`,
    );
    expect(noAuth.status).toBe(401);
  });
});
