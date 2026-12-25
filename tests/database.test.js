import test, { after } from "node:test";
import assert from "node:assert/strict";
import { MongoMemoryServer } from "mongodb-memory-server";

const mongo = await MongoMemoryServer.create();
Object.assign(process.env, { MONGO_URI: "mongodb://127.0.0.1:1/none", JWT_SECRET: "test-secret" });
const { env } = await import("../config/env.js");
const { app } = await import("../app.js");
const { default: mongoose } = await import("mongoose");
const server = await new Promise((resolve) => {
  const instance = app.listen(0, () => resolve(instance));
});
after(async () => {
  server.closeAllConnections();
  server.close();
  await mongoose.disconnect();
  await mongo.stop();
});

const get = async (path) =>
  (await fetch(`http://127.0.0.1:${server.address().port}${path}`)).status;

test("requests wait for the database, and recover after it was unreachable", async () => {
  assert.deepEqual(await Promise.all([get("/health"), get("/api/v1/progress")]), [503, 503]);

  env.mongoUri = mongo.getUri("recovery");
  // Nothing connected in the background: the first requests do it and wait.
  assert.deepEqual(await Promise.all([get("/health"), get("/api/v1/progress")]), [200, 401]);
  assert.equal(await get("/health"), 200);
});
