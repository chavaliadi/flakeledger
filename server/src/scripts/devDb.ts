import net from "node:net";
import { MongoMemoryReplSet } from "mongodb-memory-server";

const HOST = "127.0.0.1";
const PORT = 27027;
const DB_NAME = "flakeledger";
const REPL_SET_NAME = "rs0";

function assertPortAvailable(host: string, port: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const tester = net.createServer();
    tester.once("error", (err: NodeJS.ErrnoException) => {
      if (err.code === "EADDRINUSE") {
        reject(
          new Error(
            `Port ${port} is already in use on ${host}. Stop the process using it and try again.`,
          ),
        );
        return;
      }
      reject(err);
    });
    tester.once("listening", () => {
      tester.close(() => resolve());
    });
    tester.listen(port, host);
  });
}

async function main(): Promise<void> {
  await assertPortAvailable(HOST, PORT);

  const replSet = await MongoMemoryReplSet.create({
    replSet: {
      name: REPL_SET_NAME,
      count: 1,
      ip: HOST,
    },
    instanceOpts: [{ port: PORT }],
  });

  const uri = replSet.getUri(DB_NAME);
  if (!uri.includes(`${HOST}:${PORT}/`)) {
    await replSet.stop();
    throw new Error(
      `Expected local MongoDB on port ${PORT}, but received ${uri}. Refusing to continue.`,
    );
  }

  process.stdout.write(`Local MongoDB replica set running at:\n  ${uri}\n`);
  process.stdout.write(
    "Note: data is kept in memory only and is lost when this process stops.\n",
  );
  process.stdout.write("Press Ctrl+C to stop.\n");

  let stopping = false;
  const shutdown = async (): Promise<void> => {
    if (stopping) {
      return;
    }
    stopping = true;
    process.stdout.write("Stopping local MongoDB replica set...\n");
    await replSet.stop();
    process.exit(0);
  };

  process.on("SIGINT", () => {
    void shutdown();
  });
  process.on("SIGTERM", () => {
    void shutdown();
  });
}

main().catch((error: unknown) => {
  const message =
    error instanceof Error ? error.message : "Failed to start local MongoDB";
  process.stderr.write(`${message}\n`);
  process.exit(1);
});
