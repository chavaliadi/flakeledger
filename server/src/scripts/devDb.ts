import { MongoMemoryReplSet } from "mongodb-memory-server";

const PORT = 27017;
const DB_NAME = "flakeledger";
const REPL_SET_NAME = "rs0";

async function main(): Promise<void> {
  const replSet = await MongoMemoryReplSet.create({
    replSet: {
      name: REPL_SET_NAME,
      count: 1,
      ip: "127.0.0.1",
    },
    instanceOpts: [{ port: PORT }],
  });

  const uri = replSet.getUri(DB_NAME);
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
