import { createApp } from "./app.js";
import { connectDatabase, ensureDatabaseIndexes } from "./config/db.js";
import { loadEnv } from "./config/env.js";

async function start(): Promise<void> {
  const env = loadEnv();
  const app = createApp({
    jwtSecret: env.JWT_SECRET,
    isProduction: env.NODE_ENV === "production",
  });
  await connectDatabase(env.MONGODB_URI);
  await ensureDatabaseIndexes();

  await new Promise<void>((resolve, reject) => {
    app.listen(env.PORT, (error?: Error) => {
      if (error) {
        const code =
          "code" in error && typeof error.code === "string" ? error.code : null;
        if (code === "EADDRINUSE") {
          reject(
            new Error(
              `Port ${env.PORT} is already in use. Stop the other process or set a different PORT.`,
            ),
          );
          return;
        }
        reject(
          new Error(`Failed to listen on port ${env.PORT}: ${error.message}`),
        );
        return;
      }
      process.stdout.write(`FlakeLedger server listening on port ${env.PORT}\n`);
      resolve();
    });
  });
}

start().catch((error: unknown) => {
  const message =
    error instanceof Error ? error.message : "Failed to start server";
  process.stderr.write(`${message}\n`);
  process.exit(1);
});
