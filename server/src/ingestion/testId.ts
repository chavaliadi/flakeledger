import { createHash } from "node:crypto";

const TEST_ID_HEX_LENGTH = 24;

export function computeTestId(suite: string, name: string): string {
  // JSON encoding keeps ("a", "bc") and ("ab", "c") distinct before hashing.
  const payload = JSON.stringify([suite, name]);
  return createHash("sha256")
    .update(payload, "utf8")
    .digest("hex")
    .slice(0, TEST_ID_HEX_LENGTH);
}
