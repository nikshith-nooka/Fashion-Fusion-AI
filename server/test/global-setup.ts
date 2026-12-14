// One MongoDB for the whole run: an in-memory server (mongodb-memory-server), or TEST_MONGO_URL if set.
// Redis is a real one: TEST_REDIS_URL, default database 15 of the dev compose Redis (CI runs a Redis service).
import { MongoMemoryServer } from 'mongodb-memory-server';

let mem: MongoMemoryServer | undefined;

export async function setup() {
  if (!process.env.TEST_MONGO_URL) {
    mem = await MongoMemoryServer.create();
    process.env.TEST_MONGO_URL = mem.getUri();
  }
}

export async function teardown() {
  await mem?.stop();
}
