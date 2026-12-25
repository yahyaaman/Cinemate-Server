import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { startApp } from "./helpers.js";

let api;
let ann;
let bob;
before(async () => {
  api = await startApp();
  ann = await api.signup("ann");
  bob = await api.signup("bob");
});
after(() => api.stop());

const call = (user, method, path = "", body) =>
  api.request(method, `/alerts${path}`, { token: user?.token, body });
const list = async (user) => (await call(user, "GET")).body.alerts;

test("follow, list and unfollow, per user", async () => {
  assert.equal((await call(ann, "PUT", "/tv/1396", { title: "Dark", posterPath: "/d.jpg" })).status, 200);
  assert.equal((await call(ann, "PUT", "/movie/1396", { title: "Heat" })).status, 200);
  assert.deepEqual(await list(ann), [
    { mediaType: "movie", mediaID: 1396, title: "Heat", posterPath: null },
    { mediaType: "tv", mediaID: 1396, title: "Dark", posterPath: "/d.jpg" },
  ]);
  assert.deepEqual(await list(bob), []);

  await call(bob, "DELETE", "/tv/1396");
  assert.equal((await list(ann)).length, 2);
  assert.equal((await call(ann, "DELETE", "/tv/1396")).status, 200);
  assert.equal((await call(ann, "DELETE", "/tv/1396")).status, 200);
  assert.deepEqual((await list(ann)).map(({ mediaType }) => mediaType), ["movie"]);
});

test("simultaneous taps follow once", async () => {
  const results = await Promise.all(
    Array.from({ length: 8 }, () => call(bob, "PUT", "/tv/7", { title: "Dark" }))
  );
  assert.deepEqual([...new Set(results.map(({ status }) => status))], [200]);
  assert.equal((await list(bob)).length, 1);
});

test("needs a session and valid input", async () => {
  assert.equal((await call(null, "GET")).status, 401);
  assert.equal((await call(ann, "PUT", "/person/7", { title: "x" })).status, 400);
  assert.equal((await call(ann, "PUT", "/tv/abc", { title: "x" })).status, 400);
  assert.equal((await call(ann, "PUT", "/tv/7", {})).status, 400);
});

test("the list is bounded, and goes away with the account", async () => {
  const alerts = api.mongoose.connection.collection("alerts");
  const user = new api.mongoose.Types.ObjectId(bob.id);
  await alerts.insertMany(
    Array.from({ length: 199 }, (_, i) => ({ user, mediaType: "movie", mediaID: 1000 + i, title: "x" }))
  );
  assert.equal((await call(bob, "PUT", "/tv/8", { title: "One too many" })).status, 409);
  assert.equal((await call(bob, "PUT", "/tv/7", { title: "Already followed" })).status, 200);

  await api.request("DELETE", "/user/delete-user", {
    token: bob.token,
    body: { email: bob.email, password: bob.password },
  });
  assert.equal(await alerts.countDocuments({ user }), 0);
  assert.equal((await list(ann)).length, 1);
});
