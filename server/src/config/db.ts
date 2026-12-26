import mongoose from "mongoose";

export function isDuplicateKeyError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    err.code === 11000
  );
}

export async function connectDatabase(mongoUri: string): Promise<void> {
  await mongoose.connect(mongoUri);
}

export async function ensureDatabaseIndexes(): Promise<void> {
  const modelNames = mongoose.modelNames();
  try {
    await Promise.all(modelNames.map((name) => mongoose.model(name).init()));
  } catch (err) {
    const detail = err instanceof Error ? err.message : "unknown error";
    throw new Error(`Failed to build database indexes: ${detail}`);
  }
}
