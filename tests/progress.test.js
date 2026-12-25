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

const get = async (user, tvID) =>
  (await api.request("GET", `/progress/${tvID}`, { token: user.token })).body.seasons;
const mark = (user, tvID, seasons, watched = true) =>
  api.request("POST", `/progress/${tvID}`, { token: user?.token, body: { seasons, watched } });

test("episodes are marked and unmarked, per user and show", async () => {
  assert.deepEqual(await get(ann, 1), []);
  const answer = await mark(ann, 1, [
    { season: 2, episodes: [1] },
    { season: 1, episodes: [3, 1, 2, 2] },
  ]);
  assert.equal(answer.status, 200);
  assert.deepEqual(answer.body.seasons, [
    { season: 1, episodes: [1, 2, 3] },
    { season: 2, episodes: [1] },
  ]);
  assert.deepEqual(await get(ann, 2), []);
  assert.deepEqual(await get(bob, 1), []);

  await mark(bob, 1, [{ season: 1, episodes: [1] }], false);
  await mark(ann, 1, [{ season: 1, episodes: [2, 9] }, { season: 2, episodes: [1] }], false);
  assert.deepEqual(await get(ann, 1), [{ season: 1, episodes: [1, 3] }]);
});

test("marking again keeps the first date, also in parallel", async () => {
  const views = api.mongoose.connection.collection("episodeviews");
  await mark(ann, 5, [{ season: 1, episodes: [1] }]);
  const first = await views.findOne({ tvID: 5 });
  const results = await Promise.all(
    Array.from({ length: 6 }, () => mark(ann, 5, [{ season: 1, episodes: [1, 2, 3] }]))
  );
  assert.deepEqual([...new Set(results.map(({ status }) => status))], [200]);
  assert.equal(await views.countDocuments({ tvID: 5 }), 3);
  assert.deepEqual((await views.findOne({ tvID: 5, episode: 1 })).watchedAt, first.watchedAt);
});

test("a very long show can be marked in one go", async () => {
  const seasons = Array.from({ length: 40 }, (_, i) => ({
    season: i + 1,
    episodes: Array.from({ length: 25 }, (_unused, n) => n + 1),
  }));
  const { status, body } = await mark(ann, 6, seasons);
  assert.equal(status, 200);
  assert.deepEqual(body.seasons, seasons);
});

test("needs a session and valid input", async () => {
  assert.equal((await mark(null, 1, [{ season: 1, episodes: [1] }])).status, 401);
  for (const seasons of [[], [{ season: 1, episodes: [] }], [{ season: -1, episodes: [1] }], [{ season: { $gt: 0 }, episodes: [1] }]]) {
    assert.equal((await mark(ann, 1, seasons)).status, 400);
  }
  assert.equal((await mark(ann, 1, [{ season: 1, episodes: Array(5001).fill(1) }])).status, 400);
});

test("progress goes away with the account", async () => {
  const views = api.mongoose.connection.collection("episodeviews");
  const user = new api.mongoose.Types.ObjectId(ann.id);
  assert.ok(await views.countDocuments({ user }));
  await api.request("DELETE", "/user/delete-user", {
    token: ann.token,
    body: { email: ann.email, password: ann.password },
  });
  assert.equal(await views.countDocuments({ user }), 0);
});
