import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import { UserModel } from "../auth/userModel.js";
import { startMongoTestEnv, type MongoTestEnv } from "../test/mongoTestEnv.js";
import { hashApiKey } from "./apiKey.js";
import { ProjectModel } from "./projectModel.js";

const TEST_JWT_SECRET = "test-jwt-secret-that-is-at-least-32-characters-long";

describe("project routes", () => {
  let mongoEnv: MongoTestEnv;
  const app = createApp({
    jwtSecret: TEST_JWT_SECRET,
    isProduction: false,
  });

  async function registerAndGetAgent(name: string, email: string) {
    const agent = request.agent(app);
    const res = await agent.post("/api/auth/register").send({
      name,
      email,
      password: "strong-password-1",
    });
    expect(res.status).toBe(201);
    return agent;
  }

  beforeAll(async () => {
    mongoEnv = await startMongoTestEnv();
    await Promise.all([UserModel.init(), ProjectModel.init()]);
  }, 120_000);

  beforeEach(async () => {
    await mongoEnv.clearCollections();
  });

  afterAll(async () => {
    await mongoEnv?.stop();
  });

  it("creates a project, returns a flk_ API key once, and stores only its SHA-256 hash", async () => {
    const agent = await registerAndGetAgent("Ada", "ada@example.com");

    const res = await agent.post("/api/projects").send({ name: "  Web App  " });
    expect(res.status).toBe(201);
    expect(res.body.project.name).toBe("Web App");
    expect(res.body.project).not.toHaveProperty("apiKey");
    expect(res.body.project).not.toHaveProperty("apiKeyHash");

    const apiKey: unknown = res.body.apiKey;
    expect(apiKey).toBeTypeOf("string");
    expect(String(apiKey)).toMatch(/^flk_[A-Za-z0-9_-]{43}$/);

    const saved = await ProjectModel.findById(res.body.project.id).select(
      "+apiKeyHash",
    );
    expect(saved).not.toBeNull();
    expect(saved?.apiKeyHash).toBe(hashApiKey(String(apiKey)));
    expect(saved?.apiKeyHash).not.toBe(apiKey);
  });

  it("validates project name length", async () => {
    const agent = await registerAndGetAgent("Ada", "ada@example.com");

    const empty = await agent.post("/api/projects").send({ name: "   " });
    expect(empty.status).toBe(400);
    expect(empty.body.error.fields).toHaveProperty("name");

    const tooLong = await agent
      .post("/api/projects")
      .send({ name: "x".repeat(81) });
    expect(tooLong.status).toBe(400);
    expect(tooLong.body.error.fields).toHaveProperty("name");
  });

  it("lists only the signed-in user's projects and never includes API keys or hashes", async () => {
    const ada = await registerAndGetAgent("Ada", "ada@example.com");
    const grace = await registerAndGetAgent("Grace", "grace@example.com");

    const adaCreate = await ada
      .post("/api/projects")
      .send({ name: "Ada Project" });
    await grace.post("/api/projects").send({ name: "Grace Project" });

    const listRes = await ada.get("/api/projects");
    expect(listRes.status).toBe(200);
    expect(listRes.body.projects).toHaveLength(1);
    expect(listRes.body.projects[0].name).toBe("Ada Project");
    expect(listRes.body.projects[0]).not.toHaveProperty("apiKey");
    expect(listRes.body.projects[0]).not.toHaveProperty("apiKeyHash");
    expect(JSON.stringify(listRes.body)).not.toContain(adaCreate.body.apiKey);
  });

  it("replaces the stored hash immediately when rotating the API key", async () => {
    const agent = await registerAndGetAgent("Ada", "ada@example.com");
    const created = await agent.post("/api/projects").send({ name: "API" });
    const projectId = String(created.body.project.id);
    const oldKey = String(created.body.apiKey);

    const rotated = await agent.post(`/api/projects/${projectId}/rotate-key`);
    expect(rotated.status).toBe(200);
    const newKey = String(rotated.body.apiKey);
    expect(newKey).toMatch(/^flk_[A-Za-z0-9_-]{43}$/);
    expect(newKey).not.toBe(oldKey);

    const saved = await ProjectModel.findById(projectId).select("+apiKeyHash");
    expect(saved?.apiKeyHash).toBe(hashApiKey(newKey));
    expect(saved?.apiKeyHash).not.toBe(hashApiKey(oldKey));
  });

  it("returns 404 when rotating another user's project and 400 for an invalid id", async () => {
    const ada = await registerAndGetAgent("Ada", "ada@example.com");
    const grace = await registerAndGetAgent("Grace", "grace@example.com");

    const created = await ada.post("/api/projects").send({ name: "Private" });
    const projectId = String(created.body.project.id);

    const otherUserRes = await grace.post(
      `/api/projects/${projectId}/rotate-key`,
    );
    expect(otherUserRes.status).toBe(404);
    expect(otherUserRes.body.error.code).toBe("NOT_FOUND");

    const invalidIdRes = await ada.post("/api/projects/not-an-id/rotate-key");
    expect(invalidIdRes.status).toBe(400);
    expect(invalidIdRes.body.error.code).toBe("INVALID_ID");
  });

  it("returns a single owned project without its key or hash", async () => {
    const ada = await registerAndGetAgent("Ada", "ada@example.com");
    const grace = await registerAndGetAgent("Grace", "grace@example.com");

    const created = await ada.post("/api/projects").send({ name: "Core API" });
    const projectId = String(created.body.project.id);

    const ownRes = await ada.get(`/api/projects/${projectId}`);
    expect(ownRes.status).toBe(200);
    expect(ownRes.body.project).toMatchObject({
      id: projectId,
      name: "Core API",
    });
    expect(ownRes.body.project).not.toHaveProperty("apiKey");
    expect(ownRes.body.project).not.toHaveProperty("apiKeyHash");

    const otherRes = await grace.get(`/api/projects/${projectId}`);
    expect(otherRes.status).toBe(404);
    expect(otherRes.body.error.code).toBe("NOT_FOUND");

    const invalidRes = await ada.get("/api/projects/not-an-id");
    expect(invalidRes.status).toBe(400);
    expect(invalidRes.body.error.code).toBe("INVALID_ID");
  });

  it("requires authentication for all project routes", async () => {
    const listRes = await request(app).get("/api/projects");
    const getRes = await request(app).get(
      "/api/projects/507f1f77bcf86cd799439011",
    );
    const createRes = await request(app)
      .post("/api/projects")
      .send({ name: "Unauthenticated" });
    const rotateRes = await request(app).post(
      "/api/projects/507f1f77bcf86cd799439011/rotate-key",
    );

    expect(listRes.status).toBe(401);
    expect(getRes.status).toBe(401);
    expect(createRes.status).toBe(401);
    expect(rotateRes.status).toBe(401);
  });
});
