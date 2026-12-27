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
const idOf = (user) => new api.mongoose.Types.ObjectId(user.id);

test("diary: write, read by title, change and remove, per user", async () => {
  const entry = { mediaType: "movie", mediaID: 9, title: "Heat", date: "2026-03-01", text: " The diner! " };
  const first = await call(ann, "POST", "/diary", entry);
  assert.equal(first.status, 201);
  assert.equal(first.body.text, "The diner!");
  await call(ann, "POST", "/diary", { ...entry, date: "2026-05-02", text: undefined });
  await call(ann, "POST", "/diary", { ...entry, mediaType: "tv", title: "Dark", date: "2026-04-01" });

  const list = async (user, query = "") => (await call(user, "GET", `/diary${query}`)).body;
  assert.deepEqual((await list(ann)).entries.map(({ date }) => date), ["2026-05-02", "2026-04-01", "2026-03-01"]);
  assert.equal((await list(ann, "?mediaType=movie&mediaID=9")).total, 2);
  const page = await list(ann, "?limit=2");
  assert.deepEqual([page.entries.length, page.hasMore], [2, true]);
  assert.equal((await list(bob)).total, 0);

  const path = `/diary/${first.body.id}`;
  assert.equal((await call(bob, "PATCH", path, { text: "mine" })).status, 404);
  await call(bob, "DELETE", path);
  const changed = await call(ann, "PATCH", path, { text: "Better every time" });
  assert.deepEqual([changed.body.text, changed.body.date], ["Better every time", "2026-03-01"]);
  assert.equal((await call(ann, "DELETE", path)).status, 200);
  assert.equal((await list(ann)).total, 2);

  for (const bad of [{ date: "2026-02-30" }, { date: "yesterday" }, { mediaType: "person" }, { text: "x".repeat(4001) }]) {
    assert.equal((await call(ann, "POST", "/diary", { ...entry, ...bad })).status, 400);
  }
  assert.equal((await call(ann, "PATCH", path, {})).status, 400);
  assert.equal((await call(null, "GET", "/diary")).status, 401);
});

test("people: follow once, per user, and only so many", async () => {
  const names = async (user) => (await call(user, "GET", "/people")).body.people.map(({ name }) => name);
  await Promise.all([1, 2, 3].map(() => call(ann, "PUT", "/people/5", { name: "Al Pacino" })));
  await call(ann, "PUT", "/people/6", { name: "Michael Mann", profilePath: "/m.jpg" });
  assert.deepEqual(await names(ann), ["Michael Mann", "Al Pacino"]);
  assert.deepEqual(await names(bob), []);
  await call(ann, "DELETE", "/people/5");
  assert.deepEqual(await names(ann), ["Michael Mann"]);

  const people = api.mongoose.connection.collection("personfollows");
  await people.insertMany(Array.from({ length: 50 }, (_, i) => ({ user: idOf(bob), personID: 100 + i, name: "x" })));
  assert.equal((await call(bob, "PUT", "/people/7", { name: "One too many" })).status, 409);
  assert.equal((await call(bob, "PUT", "/people/100", { name: "Known" })).status, 200);
  assert.equal((await call(ann, "PUT", "/people/abc", { name: "x" })).status, 400);
});

test("import adds what is missing and leaves the rest as it is", async () => {
  await call(ann, "POST", "/user/addToWishlist", { movieID: 1, name: "Here already" });
  await call(ann, "POST", "/user/addToWishlist", { movieID: 2, name: "Seen already" });
  await call(ann, "PATCH", "/user/library/movie/2", { watched: true });
  await call(ann, "PUT", "/ratings/movie/2", { value: 2, title: "Seen already" });
  const items = [
    { mediaType: "movie", id: 1, title: "Other name", watched: true, watchedAt: "2020-05-01", rating: 4 },
    { mediaType: "movie", id: 2, title: "Seen already", watched: true, watchedAt: "2001-01-01", rating: 5 },
    { mediaType: "movie", id: 3, title: "New", watched: true, rating: 3, runtime: 100, posterPath: "/n.jpg" },
    { mediaType: "tv", id: 3, title: "New show" },
    { mediaType: "tv", id: 3, title: "New show" },
  ];
  const { status, body } = await call(ann, "POST", "/user/import", { items });
  assert.deepEqual([status, body.added], [200, 2]);
  assert.equal((await call(ann, "POST", "/user/import", { items })).body.added, 0);

  const index = (await call(ann, "GET", "/user/library-index")).body;
  assert.deepEqual(index.movies.sort((a, b) => a.id - b.id), [1, 2, 3].map((id) => ({ id, watched: true })));
  assert.deepEqual(index.shows, [{ id: 3, watched: false }]);

  const { movies, ratings } = (await call(ann, "GET", "/user/export")).body;
  const movie = (id) => movies.find(({ movieID }) => movieID === id);
  assert.deepEqual([movie(1).name, movie(1).watchedAt.slice(0, 10)], ["Here already", "2020-05-01"]);
  assert.notEqual(movie(2).watchedAt.slice(0, 4), "2001");
  assert.deepEqual([movie(3).watchedAt, movie(3).runtime, movie(3).movieImg], [null, 100, "/n.jpg"]);
  assert.deepEqual(ratings.map(({ mediaID, value }) => [mediaID, value]).sort(), [[1, 4], [2, 2], [3, 3]]);

  assert.equal((await call(ann, "POST", "/user/import", { items: [] })).status, 400);
  assert.equal((await call(ann, "POST", "/user/import", { items: Array(101).fill(items[3]) })).status, 400);
  assert.equal((await call(ann, "POST", "/user/import", { items: [{ ...items[0], rating: 9 }] })).status, 400);
});

test("the year counts by the user's own calendar, without bulk marks", async () => {
  const items = [
    { mediaType: "movie", id: 10, title: "New Year's Eve", watched: true, watchedAt: "2025-12-31T23:30:00Z", runtime: 100, rating: 5 },
    { mediaType: "movie", id: 11, title: "Summer", watched: true, watchedAt: "2026-07-10T12:00:00Z", runtime: 120 },
    { mediaType: "movie", id: 12, title: "No date", watched: true },
  ];
  await call(bob, "POST", "/user/import", { items });
  await call(bob, "POST", "/user/addToTvWishlist", { tvID: 70, name: "Dark", tvImg: "/d.jpg" });
  const view = (tvID, episode, watchedAt, rest) => ({ user: idOf(bob), tvID, season: 1, episode, watchedAt: new Date(watchedAt), ...rest });
  await api.mongoose.connection.collection("episodeviews").insertMany([
    view(70, 1, "2026-07-10T20:00:00Z", { runtime: 50 }),
    view(70, 2, "2026-07-11T20:00:00Z", { runtime: 50 }),
    view(70, 3, "2026-07-11T20:00:00Z", { backfill: true }),
    view(71, 1, "2026-02-01T20:00:00Z"),
  ]);
  const year = async (y, timezone) => (await call(bob, "GET", `/user/year?year=${y}&timezone=${timezone}`)).body;

  const utc = await year(2026, "UTC");
  assert.deepEqual(utc.movies.map(({ title }) => title), ["Summer"]);
  assert.deepEqual([utc.episodes, utc.episodeMinutes, utc.showCount, utc.movieMinutes], [3, 140, 2, 120]);
  assert.deepEqual(utc.shows, [
    { id: 70, episodes: 2, minutes: 100, title: "Dark", posterPath: "/d.jpg" },
    { id: 71, episodes: 1, minutes: 40, title: null, posterPath: null },
  ]);
  assert.deepEqual([utc.months[1], utc.months[6], utc.activeDays], [40, 220, 3]);
  assert.deepEqual(utc.busiestDay, { day: "2026-07-10", minutes: 170 });
  assert.deepEqual(utc.years, [2026, 2025]);

  // Half past midnight on New Year's Day in Berlin.
  const berlin = await year(2026, "Europe/Berlin");
  assert.deepEqual(berlin.movies.map(({ title, rating }) => [title, rating]), [["New Year's Eve", 5], ["Summer", null]]);
  const empty = await year(2010, "UTC");
  assert.deepEqual([empty.movies.length, empty.busiestDay, empty.years.length], [0, null, 2]);
  assert.equal((await call(bob, "GET", "/user/year")).status, 400);
});

test("goals travel with the settings; everything goes with the account", async () => {
  const saved = await call(ann, "PATCH", "/settings", { goals: { movies: 50, episodes: 0 } });
  assert.deepEqual(saved.body.settings.goals, { movies: 50, episodes: 0 });
  assert.equal((await call(ann, "PATCH", "/settings", { goals: { movies: -1, episodes: 0 } })).status, 400);

  const tastes = {
    kind: "tv",
    genres: [28],
    languages: ["ko"],
    era: null,
    favorites: [{ mediaType: "movie", id: 9, title: "Heat", posterPath: null }],
  };
  assert.deepEqual((await call(ann, "PATCH", "/settings", { tastes })).body.settings.tastes, tastes);
  for (const bad of [{ kind: "radio" }, { languages: ["korean"] }, { favorites: Array(21).fill(tastes.favorites[0]) }]) {
    assert.equal((await call(ann, "PATCH", "/settings", { tastes: { ...tastes, ...bad } })).status, 400);
  }

  const exported = (await call(ann, "GET", "/user/export")).body;
  assert.deepEqual([exported.diary.length, exported.people.length], [2, 1]);
  await call(ann, "DELETE", "/user/delete-user", { email: ann.email, password: ann.password });
  for (const name of ["diaryentries", "personfollows", "settings"]) {
    assert.equal(await api.mongoose.connection.collection(name).countDocuments({ user: idOf(ann) }), 0);
  }
});
