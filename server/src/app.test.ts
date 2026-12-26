import express from "express";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { createApp } from "./app.js";
import { SESSION_COOKIE_NAME, signSessionToken } from "./auth/authToken.js";
import { loadEnv } from "./config/env.js";
import { errorHandler } from "./http/middleware/errorHandler.js";
import { apiNotFoundHandler } from "./http/middleware/notFound.js";

const TEST_CONFIG = {
  jwtSecret: "test-secret-key-that-is-at-least-32-chars",
  isProduction: false,
};

describe("loadEnv", () => {
  it("applies default NODE_ENV and PORT when given required variables", () => {
    const env = loadEnv({
      MONGODB_URI: "mongodb://127.0.0.1:27017/flakeledger",
      JWT_SECRET: "a".repeat(32),
    });

    expect(env).toEqual({
      NODE_ENV: "development",
      PORT: 4000,
      MONGODB_URI: "mongodb://127.0.0.1:27017/flakeledger",
      JWT_SECRET: "a".repeat(32),
    });
  });

  it("throws a clear error when JWT_SECRET is shorter than 32 characters", () => {
    expect(() =>
      loadEnv({
        MONGODB_URI: "mongodb://127.0.0.1:27017/flakeledger",
        JWT_SECRET: "too-short",
      }),
    ).toThrow(/JWT_SECRET/);
  });

  it("throws a clear error when MONGODB_URI is missing", () => {
    expect(() => loadEnv({ JWT_SECRET: "a".repeat(32) })).toThrow(
      /MONGODB_URI/,
    );
  });
});

describe("app error handling", () => {
  it("returns the standard error shape for unknown /api routes", async () => {
    const app = createApp(TEST_CONFIG);
    const res = await request(app).get("/api/does-not-exist");

    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      error: { code: "NOT_FOUND", message: "Route not found" },
    });
  });

  it("returns the standard error shape for malformed JSON", async () => {
    const app = createApp(TEST_CONFIG);
    const res = await request(app)
      .post("/api/anything")
      .set("Content-Type", "application/json")
      .send("{bad json");

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: {
        code: "INVALID_JSON",
        message: "Request body contains invalid JSON",
      },
    });
  });

  it("formats validation, duplicate key, and unexpected errors without leaking internals", async () => {
    const app = express();
    app.get("/api/zod", (_req, _res, next) => {
      const schema = z.object({ name: z.string().min(1) });
      try {
        schema.parse({ name: "" });
      } catch (err) {
        next(err);
      }
    });
    app.get("/api/dup", (_req, _res, next) => {
      next({ code: 11000 });
    });
    app.get("/api/boom", (_req, _res, next) => {
      next(new Error("secret internal stack detail"));
    });
    app.use("/api", apiNotFoundHandler);
    app.use(errorHandler);

    const zodRes = await request(app).get("/api/zod");
    expect(zodRes.status).toBe(400);
    expect(zodRes.body.error.code).toBe("VALIDATION_ERROR");
    expect(zodRes.body.error.fields).toHaveProperty("name");

    const dupRes = await request(app).get("/api/dup");
    expect(dupRes.status).toBe(409);
    expect(dupRes.body).toEqual({
      error: { code: "DUPLICATE_KEY", message: "Resource already exists" },
    });

    const boomRes = await request(app).get("/api/boom");
    expect(boomRes.status).toBe(500);
    expect(boomRes.body).toEqual({
      error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred" },
    });
    expect(JSON.stringify(boomRes.body)).not.toContain("secret internal");
  });

  it("returns 413 PAYLOAD_TOO_LARGE for bodies over the size limit", async () => {
    const app = createApp(TEST_CONFIG);
    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: "ada@example.com", password: "x".repeat(120 * 1024) });

    expect(res.status).toBe(413);
    expect(res.body).toEqual({
      error: {
        code: "PAYLOAD_TOO_LARGE",
        message: "Request body is too large",
      },
    });
  });

  it("logs unexpected 500 errors without logging request bodies, cookies, or passwords", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const app = express();
      app.use(express.json());
      app.post("/api/boom", (_req, _res, next) => {
        next(new Error("boom failure"));
      });
      app.use(errorHandler);

      const res = await request(app)
        .post("/api/boom")
        .set("Cookie", "flakeledger_session=secret-cookie-value")
        .send({ password: "super-secret-password" });

      expect(res.status).toBe(500);
      expect(res.body).toEqual({
        error: {
          code: "INTERNAL_ERROR",
          message: "An unexpected error occurred",
        },
      });
      expect(errorSpy).toHaveBeenCalledTimes(1);
      const logged = errorSpy.mock.calls.flat().map(String).join(" ");
      expect(logged).toContain("POST");
      expect(logged).toContain("/api/boom");
      expect(logged).toContain("boom failure");
      expect(logged).not.toContain("super-secret-password");
      expect(logged).not.toContain("secret-cookie-value");
    } finally {
      errorSpy.mockRestore();
    }
  });

  it("returns 415 for invalid charset and unknown Content-Encoding without logging unhandled errors", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const app = createApp(TEST_CONFIG);

      const badCharset = await request(app)
        .post("/api/auth/login")
        .set("Content-Type", "application/json; charset=foo")
        .send("{}");
      expect(badCharset.status).toBe(415);
      expect(badCharset.body).toEqual({
        error: {
          code: "UNSUPPORTED_MEDIA_TYPE",
          message: "Unsupported media type or encoding",
        },
      });

      const badEncoding = await request(app)
        .post("/api/auth/login")
        .set("Content-Type", "application/json")
        .set("Content-Encoding", "unknown-encoding")
        .send("{}");
      expect(badEncoding.status).toBe(415);
      expect(badEncoding.body).toEqual({
        error: {
          code: "UNSUPPORTED_MEDIA_TYPE",
          message: "Unsupported media type or encoding",
        },
      });

      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
    }
  });

  it("returns 400 BAD_REQUEST for malformed percent-encoded URL parameters without logging unhandled errors", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const app = createApp(TEST_CONFIG);
      const token = signSessionToken(
        "507f1f77bcf86cd799439011",
        TEST_CONFIG.jwtSecret,
      );

      const res = await request(app)
        .get("/api/projects/%E0%A4%A")
        .set("Cookie", `${SESSION_COOKIE_NAME}=${token}`);

      expect(res.status).toBe(400);
      expect(res.body).toEqual({
        error: {
          code: "BAD_REQUEST",
          message: "Malformed request",
        },
      });
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
    }
  });

  it("does not trust status properties on non-framework errors", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const app = express();
      app.get("/api/fake-400", (_req, _res, next) => {
        const err = Object.assign(new Error("internal upstream error"), {
          status: 400,
        });
        next(err);
      });
      app.use(errorHandler);

      const res = await request(app).get("/api/fake-400");
      expect(res.status).toBe(500);
      expect(res.body).toEqual({
        error: {
          code: "INTERNAL_ERROR",
          message: "An unexpected error occurred",
        },
      });
      expect(errorSpy).toHaveBeenCalledTimes(1);
    } finally {
      errorSpy.mockRestore();
    }
  });
});
