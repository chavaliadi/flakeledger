import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";

export interface MongoTestEnv {
  clearCollections: () => Promise<void>;
  stop: () => Promise<void>;
}

export async function startMongoTestEnv(): Promise<MongoTestEnv> {
  const mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());

  return {
    async clearCollections(): Promise<void> {
      const collections = Object.values(mongoose.connection.collections);
      await Promise.all(collections.map((collection) => collection.deleteMany({})));
    },
    async stop(): Promise<void> {
      await mongoose.disconnect();
      await mongoServer.stop();
    },
  };
}
