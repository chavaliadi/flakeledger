import { describe, expect, it } from "vitest";
import { assessFlakiness } from "./flakiness.js";

describe("assessFlakiness", () => {
  it("returns insufficient-data with score 0 for empty input", () => {
    expect(assessFlakiness([])).toEqual({
      status: "insufficient-data",
      comparablePairs: 0,
      conflictingPairs: 0,
      score: 0,
    });
  });

  it("returns insufficient-data for a pair with only one result", () => {
    expect(
      assessFlakiness([
        { commitSha: "aaa111", environment: "linux", passed: 1, failed: 0 },
      ]),
    ).toEqual({
      status: "insufficient-data",
      comparablePairs: 0,
      conflictingPairs: 0,
      score: 0,
    });
  });

  it("does not mark a pass on one commit and failure on the next as flaky", () => {
    expect(
      assessFlakiness([
        { commitSha: "aaa111", environment: "linux", passed: 2, failed: 0 },
        { commitSha: "bbb222", environment: "linux", passed: 0, failed: 2 },
      ]),
    ).toEqual({
      status: "consistent",
      comparablePairs: 2,
      conflictingPairs: 0,
      score: 0,
    });
  });

  it("does not compare results across different environments on the same commit", () => {
    expect(
      assessFlakiness([
        { commitSha: "aaa111", environment: "linux", passed: 2, failed: 0 },
        { commitSha: "aaa111", environment: "macos", passed: 0, failed: 2 },
      ]),
    ).toEqual({
      status: "consistent",
      comparablePairs: 2,
      conflictingPairs: 0,
      score: 0,
    });
  });

  it("returns suspected when exactly one pair conflicts", () => {
    expect(
      assessFlakiness([
        { commitSha: "aaa111", environment: "linux", passed: 1, failed: 1 },
        { commitSha: "bbb222", environment: "linux", passed: 3, failed: 0 },
      ]),
    ).toEqual({
      status: "suspected",
      comparablePairs: 2,
      conflictingPairs: 1,
      score: 0.5,
    });
  });

  it("returns confirmed when two or more pairs conflict", () => {
    expect(
      assessFlakiness([
        { commitSha: "aaa111", environment: "linux", passed: 2, failed: 1 },
        { commitSha: "bbb222", environment: "linux", passed: 1, failed: 1 },
        { commitSha: "ccc333", environment: "linux", passed: 2, failed: 0 },
        { commitSha: "ddd444", environment: "linux", passed: 0, failed: 3 },
      ]),
    ).toEqual({
      status: "confirmed",
      comparablePairs: 4,
      conflictingPairs: 2,
      score: 0.5,
    });
  });

  it("excludes single-result pairs from the comparable count and score", () => {
    expect(
      assessFlakiness([
        { commitSha: "aaa111", environment: "linux", passed: 1, failed: 1 },
        { commitSha: "bbb222", environment: "linux", passed: 1, failed: 0 },
        { commitSha: "ccc333", environment: "linux", passed: 0, failed: 1 },
      ]),
    ).toEqual({
      status: "suspected",
      comparablePairs: 1,
      conflictingPairs: 1,
      score: 1,
    });
  });

  it("does not count a pair with passed=0 and failed=0 as comparable", () => {
    expect(
      assessFlakiness([
        { commitSha: "aaa111", environment: "linux", passed: 0, failed: 0 },
      ]),
    ).toEqual({
      status: "insufficient-data",
      comparablePairs: 0,
      conflictingPairs: 0,
      score: 0,
    });
  });

  it("counts two ungrouped entries with the same commit and environment as separate pairs", () => {
    expect(
      assessFlakiness([
        { commitSha: "aaa111", environment: "linux", passed: 1, failed: 0 },
        { commitSha: "aaa111", environment: "linux", passed: 0, failed: 1 },
      ]),
    ).toEqual({
      status: "insufficient-data",
      comparablePairs: 0,
      conflictingPairs: 0,
      score: 0,
    });

    expect(
      assessFlakiness([
        { commitSha: "aaa111", environment: "linux", passed: 2, failed: 0 },
        { commitSha: "aaa111", environment: "linux", passed: 0, failed: 2 },
      ]),
    ).toEqual({
      status: "consistent",
      comparablePairs: 2,
      conflictingPairs: 0,
      score: 0,
    });
  });
});
