import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import { startMongoTestEnv, type MongoTestEnv } from "../test/mongoTestEnv.js";
import { SESSION_COOKIE_NAME } from "./authToken.js";
import { UserModel } from "./userModel.js";

const TEST_JWT_SECRET = "test-jwt-secret-that-is-at-least-32-characters-long";

function getSetCookieHeader(res: request.Response): string {
  const header = res.headers["set-cookie"];
  if (Array.isArray(header)) {
    return header[0] ?? "";
  }
  return typeof header === "string" ? header : "";
}

describe("auth routes", () => {
  let mongoEnv: MongoTestEnv;
  const app = createApp({
    jwtSecret: TEST_JWT_SECRET,
    isProduction: false,
  });

  beforeAll(async () => {
    mongoEnv = await startMongoTestEnv();
    await UserModel.init();
  }, 120_000);

  beforeEach(async () => {
    await mongoEnv.clearCollections();
  });

  afterAll(async () => {
    await mongoEnv?.stop();
  });

  it("registers a user, normalizes email, sets an httpOnly cookie, and omits passwordHash", async () => {
    const res = await request(app).post("/api/auth/register").send({
      name: "  Ada Lovelace  ",
      email: "  ADA@Example.COM ",
      password: "strong-password-1",
    });

    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({
      name: "Ada Lovelace",
      email: "ada@example.com",
    });
    expect(res.body.user.id).toBeTypeOf("string");
    expect(res.body.user).not.toHaveProperty("passwordHash");

    const cookie = getSetCookieHeader(res);
    expect(cookie).toContain(`${SESSION_COOKIE_NAME}=`);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(cookie).toMatch(/Max-Age=604800/i);
  });

  it("rejects duplicate emails even with different casing and whitespace", async () => {
    const first = await request(app).post("/api/auth/register").send({
      name: "Ada",
      email: "ada@example.com",
      password: "strong-password-1",
    });
    expect(first.status).toBe(201);

    const duplicate = await request(app).post("/api/auth/register").send({
      name: "Ada Again",
      email: "  ADA@example.com ",
      password: "another-password-1",
    });

    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe("EMAIL_TAKEN");
  });

  it("rejects invalid registration input including passwords over 72 bytes", async () => {
    const badInput = await request(app).post("/api/auth/register").send({
      name: "   ",
      email: "not-an-email",
      password: "short",
    });

    expect(badInput.status).toBe(400);
    expect(badInput.body.error.code).toBe("VALIDATION_ERROR");
    expect(badInput.body.error.fields).toHaveProperty("name");
    expect(badInput.body.error.fields).toHaveProperty("email");
    expect(badInput.body.error.fields).toHaveProperty("password");

    const tooLongBytes = await request(app).post("/api/auth/register").send({
      name: "Ada",
      email: "ada@example.com",
      password: "é".repeat(37),
    });

    expect(tooLongBytes.status).toBe(400);
    expect(tooLongBytes.body.error.fields).toHaveProperty("password");
  });

  it("logs in an existing user with normalized email", async () => {
    await request(app).post("/api/auth/register").send({
      name: "Ada",
      email: "ada@example.com",
      password: "strong-password-1",
    });

    const res = await request(app).post("/api/auth/login").send({
      email: " ADA@EXAMPLE.COM ",
      password: "strong-password-1",
    });

    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({
      name: "Ada",
      email: "ada@example.com",
    });
    expect(res.body.user).not.toHaveProperty("passwordHash");
    expect(getSetCookieHeader(res)).toContain(`${SESSION_COOKIE_NAME}=`);
  });

  it("returns the same 401 message for wrong password and unknown email", async () => {
    await request(app).post("/api/auth/register").send({
      name: "Ada",
      email: "ada@example.com",
      password: "strong-password-1",
    });

    const wrongPassword = await request(app).post("/api/auth/login").send({
      email: "ada@example.com",
      password: "wrong-password",
    });
    const wrongEmail = await request(app).post("/api/auth/login").send({
      email: "nobody@example.com",
      password: "wrong-password",
    });

    expect(wrongPassword.status).toBe(401);
    expect(wrongEmail.status).toBe(401);
    expect(wrongPassword.body).toEqual(wrongEmail.body);
  });

  it("returns the current user from /api/auth/me with a valid cookie", async () => {
    const agent = request.agent(app);
    await agent.post("/api/auth/register").send({
      name: "Ada",
      email: "ada@example.com",
      password: "strong-password-1",
    });

    const meRes = await agent.get("/api/auth/me");
    expect(meRes.status).toBe(200);
    expect(meRes.body.user).toMatchObject({
      name: "Ada",
      email: "ada@example.com",
    });
    expect(meRes.body.user).not.toHaveProperty("passwordHash");
  });

  it("rejects /api/auth/me without a cookie or with a tampered token", async () => {
    const noCookie = await request(app).get("/api/auth/me");
    expect(noCookie.status).toBe(401);

    const registerRes = await request(app).post("/api/auth/register").send({
      name: "Ada",
      email: "ada@example.com",
      password: "strong-password-1",
    });
    const validCookie = getSetCookieHeader(registerRes).split(";")[0] ?? "";
    const tamperedCookie = `${validCookie}tampered`;

    const tampered = await request(app)
      .get("/api/auth/me")
      .set("Cookie", tamperedCookie);
    expect(tampered.status).toBe(401);
  });

  it("clears the session cookie on logout", async () => {
    const agent = request.agent(app);
    await agent.post("/api/auth/register").send({
      name: "Ada",
      email: "ada@example.com",
      password: "strong-password-1",
    });

    const logoutRes = await agent.post("/api/auth/logout");
    expect(logoutRes.status).toBe(204);
    expect(getSetCookieHeader(logoutRes)).toMatch(/Expires=/i);

    const meAfterLogout = await agent.get("/api/auth/me");
    expect(meAfterLogout.status).toBe(401);
  });

  it("marks the session cookie as Secure in production", async () => {
    const prodApp = createApp({
      jwtSecret: TEST_JWT_SECRET,
      isProduction: true,
    });

    const res = await request(prodApp).post("/api/auth/register").send({
      name: "Ada",
      email: "prod@example.com",
      password: "strong-password-1",
    });

    expect(res.status).toBe(201);
    expect(getSetCookieHeader(res)).toMatch(/; Secure/i);
  });
});
