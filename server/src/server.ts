import { createApp } from "./app.js";
import { connectDatabase } from "./config/db.js";
import { loadEnv } from "./config/env.js";

async function start(): Promise<void> {
  const env = loadEnv();
  await connectDatabase(env.MONGODB_URI);

  const app = createApp({
    jwtSecret: env.JWT_SECRET,
    isProduction: env.NODE_ENV === "production",
  });
  app.listen(env.PORT, () => {
    process.stdout.write(`FlakeLedger server listening on port ${env.PORT}\n`);
  });
}

start().catch((error: unknown) => {
  const message =
    error instanceof Error ? error.message : "Failed to start server";
  process.stderr.write(`${message}\n`);
  process.exit(1);
});
