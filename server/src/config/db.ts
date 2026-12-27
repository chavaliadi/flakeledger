import mongoose from "mongoose";

const SERVER_SELECTION_TIMEOUT_MS = 5_000;

export function isDuplicateKeyError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    err.code === 11000
  );
}

export async function connectDatabase(mongoUri: string): Promise<void> {
  try {
    await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: SERVER_SELECTION_TIMEOUT_MS,
    });
  } catch {
    throw new Error(
      'Could not reach MongoDB. Run "npm run db" to start a local database, or check MONGODB_URI.',
    );
  }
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
