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

const call = (user, method, path, body) => api.request(method, path, { token: user?.token, body });
const mark = (user, tvID, body) => call(user, "POST", `/progress/${tvID}`, { watched: true, ...body });

test("ratings: set, change, remove, per user and valid only", async () => {
  const path = "/ratings/movie/9";
  const value = async (user) => (await call(user, "GET", path)).body.value;
  assert.equal(await value(ann), null);
  await Promise.all([3, 3, 3].map((v) => call(ann, "PUT", path, { value: v, title: "Heat" })));
  assert.equal(await value(ann), 3);
  assert.equal((await call(ann, "PUT", path, { value: 5, title: "Heat" })).status, 200);
  assert.equal(await value(ann), 5);
  assert.equal(await value(bob), null);
  for (const bad of [0, 6, 2.5, "5", { $gt: 0 }]) {
    assert.equal((await call(ann, "PUT", path, { value: bad, title: "Heat" })).status, 400);
  }
  assert.equal((await call(null, "GET", path)).status, 401);
  await call(bob, "DELETE", path);
  assert.equal(await value(ann), 5);
});

test("started shows: latest first, with the furthest episode and no specials", async () => {
  await mark(ann, 1, { seasons: [{ season: 1, episodes: [1, 2] }, { season: 2, episodes: [1] }] });
  await mark(ann, 2, { seasons: [{ season: 1, episodes: [12, 3] }] });
  await mark(ann, 3, { seasons: [{ season: 0, episodes: [1] }] });
  const { body } = await call(ann, "GET", "/progress");
  assert.deepEqual(
    body.shows.map(({ lastWatchedAt, ...show }) => show),
    [
      { tvID: 2, season: 1, episode: 12 },
      { tvID: 1, season: 2, episode: 1 },
    ]
  );
  assert.deepEqual((await call(bob, "GET", "/progress")).body.shows, []);
});

test("statistics: totals, estimates, and only dated viewing per month", async () => {
  const stats = async (user, zone = "UTC") =>
    (await call(user, "GET", `/user/stats?timezone=${encodeURIComponent(zone)}`)).body;
  const empty = await stats(bob);
  assert.equal(empty.months.length, 12);
  assert.deepEqual(
    [empty.movies, empty.episodes, empty.shows, empty.minutes, empty.estimated, empty.ratings.average],
    [0, 0, 0, 0, false, null]
  );

  for (const movieID of [1, 2]) {
    await call(bob, "POST", "/user/addToWishlist", { movieID, name: `m${movieID}` });
  }
  await call(bob, "PATCH", "/user/library/movie/1", { watched: true, runtime: 120 });
  await mark(bob, 7, { seasons: [{ season: 1, episodes: [2, 1], runtimes: [50, null] }] });
  await mark(bob, 7, { backfill: true, seasons: [{ season: 1, episodes: [3, 4], runtimes: [30, 30] }] });
  const result = await stats(bob, "Asia/Karachi");
  assert.deepEqual(
    [result.movies, result.episodes, result.shows, result.minutes, result.estimated],
    [1, 4, 1, 120 + 50 + 40 + 60, true]
  );
  assert.equal(result.months.at(-1).minutes, 120 + 50 + 40); // without the catch-up
  assert.equal(result.months.slice(0, -1).reduce((sum, { minutes }) => sum + minutes, 0), 0);
  assert.equal((await stats(bob, "Not/AZone")).movies, 1);

  await call(bob, "PATCH", "/user/library/movie/1", { watched: false });
  assert.equal((await stats(bob)).movies, 0);
});

test("the export holds the user's own data and nothing sensitive", async () => {
  const { status, body } = await call(bob, "GET", "/user/export");
  assert.equal(status, 200);
  assert.deepEqual(body.movies.map(({ name }) => name).sort(), ["m1", "m2"]);
  assert.equal(body.episodes.length, 4);
  assert.deepEqual(body.ratings, []);
  assert.doesNotMatch(JSON.stringify(body), /password|token|salt|"user"|"_id"/i);
  assert.equal((await call(ann, "GET", "/user/export")).body.ratings[0].title, "Heat");
  assert.equal((await call(null, "GET", "/user/export")).status, 401);
});
