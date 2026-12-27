import { describe, expect, it } from "vitest";
import { loadEnv } from "./env.js";

const VALID_MONGO = "mongodb://127.0.0.1:27017/flakeledger";
const VALID_SECRET = "a".repeat(32);

describe("loadEnv", () => {
  it("parses valid settings including explicit NODE_ENV and coerced PORT", () => {
    const env = loadEnv({
      NODE_ENV: "production",
      PORT: "8080",
      MONGODB_URI: `  ${VALID_MONGO}  `,
      JWT_SECRET: VALID_SECRET,
    });

    expect(env).toEqual({
      NODE_ENV: "production",
      PORT: 8080,
      MONGODB_URI: VALID_MONGO,
      JWT_SECRET: VALID_SECRET,
    });
  });

  it("applies default NODE_ENV and PORT when omitted", () => {
    const env = loadEnv({
      MONGODB_URI: VALID_MONGO,
      JWT_SECRET: VALID_SECRET,
    });

    expect(env).toEqual({
      NODE_ENV: "development",
      PORT: 4000,
      MONGODB_URI: VALID_MONGO,
      JWT_SECRET: VALID_SECRET,
    });
  });

  it("accepts boundary TCP ports 1 and 65535", () => {
    expect(
      loadEnv({
        PORT: "1",
        MONGODB_URI: VALID_MONGO,
        JWT_SECRET: VALID_SECRET,
      }).PORT,
    ).toBe(1);

    expect(
      loadEnv({
        PORT: "65535",
        MONGODB_URI: VALID_MONGO,
        JWT_SECRET: VALID_SECRET,
      }).PORT,
    ).toBe(65535);
  });

  it("rejects missing or whitespace-only MONGODB_URI", () => {
    for (const badUri of [undefined, "", "   "]) {
      expect(() =>
        loadEnv({
          MONGODB_URI: badUri,
          JWT_SECRET: VALID_SECRET,
        }),
      ).toThrow(/MONGODB_URI/);
    }
  });

  it("rejects missing or short JWT_SECRET (under 32 characters)", () => {
    for (const badSecret of [undefined, "", "a".repeat(31)]) {
      expect(() =>
        loadEnv({
          MONGODB_URI: VALID_MONGO,
          JWT_SECRET: badSecret,
        }),
      ).toThrow(/JWT_SECRET/);
    }
  });

  it("rejects invalid PORT values", () => {
    for (const badPort of ["", "0", "-1", "65536", "4000.5", "abc"]) {
      expect(() =>
        loadEnv({
          PORT: badPort,
          MONGODB_URI: VALID_MONGO,
          JWT_SECRET: VALID_SECRET,
        }),
      ).toThrow(/PORT/);
    }
  });

  it("rejects unsupported NODE_ENV values", () => {
    expect(() =>
      loadEnv({
        NODE_ENV: "staging",
        MONGODB_URI: VALID_MONGO,
        JWT_SECRET: VALID_SECRET,
      }),
    ).toThrow(/NODE_ENV/);
  });

  it("never includes JWT_SECRET in thrown error messages", () => {
    const shortSecret = "sensitive-short-secret-value";
    let caughtShort = "";
    try {
      loadEnv({
        MONGODB_URI: VALID_MONGO,
        JWT_SECRET: shortSecret,
      });
    } catch (error) {
      caughtShort = error instanceof Error ? error.message : String(error);
    }
    expect(caughtShort).toContain("JWT_SECRET");
    expect(caughtShort).not.toContain(shortSecret);

    const validSecret = "sensitive-valid-jwt-secret-over-32-chars";
    let caughtOtherError = "";
    try {
      loadEnv({
        PORT: "not-a-number",
        JWT_SECRET: validSecret,
      });
    } catch (error) {
      caughtOtherError = error instanceof Error ? error.message : String(error);
    }
    expect(caughtOtherError).toContain("PORT");
    expect(caughtOtherError).toContain("MONGODB_URI");
    expect(caughtOtherError).not.toContain(validSecret);
  });
});
