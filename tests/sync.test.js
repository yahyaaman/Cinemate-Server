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
const clip = (key, rest) => ({
  mediaType: "movie",
  mediaID: 7,
  key,
  name: "The diner",
  type: "Clip",
  vertical: true,
  title: "Heat",
  ...rest,
});
const like = (user, ...clips) => call(user, "POST", "/clips", { clips });
const keys = async (user) => (await call(user, "GET", "/clips")).body.clips.map(({ key }) => key);

test("liked clips keep their order, belong to one user and can be removed", async () => {
  assert.equal((await like(ann, clip("b"), clip("a"))).status, 200);
  assert.equal((await like(ann, clip("c", { mediaType: "tv", rating: 8.1 }))).status, 200);
  assert.deepEqual(await keys(ann), ["c", "b", "a"]);
  assert.deepEqual(await keys(bob), []);

  await like(ann, clip("a", { title: "Heat (1995)" })); // again: updated, not moved
  assert.deepEqual(await keys(ann), ["c", "b", "a"]);
  const { clips } = (await call(ann, "GET", "/clips")).body;
  assert.deepEqual(clips[2], {
    ...clip("a", { title: "Heat (1995)" }),
    posterPath: null,
    backdropPath: null,
    overview: "",
    date: null,
    rating: null,
  });

  await call(bob, "DELETE", "/clips/movie/7/b");
  assert.equal((await keys(ann)).length, 3);
  assert.equal((await call(ann, "DELETE", "/clips/movie/7/b")).status, 200);
  assert.equal((await call(ann, "DELETE", "/clips/movie/7/b")).status, 200);
  assert.deepEqual(await keys(ann), ["c", "a"]);
});

test("two phones liking the same clip at once like it once", async () => {
  const results = await Promise.all(Array.from({ length: 8 }, () => like(bob, clip("x"), clip("y"))));
  assert.deepEqual([...new Set(results.map(({ status }) => status))], [200]);
  assert.deepEqual((await keys(bob)).sort(), ["x", "y"]);
});

test("the list of clips is bounded", async () => {
  const many = (from, count) => Array.from({ length: count }, (_, i) => clip(`k${from + i}`));
  for (let i = 0; i < 5; i += 1) assert.equal((await like(bob, ...many(i * 50, 50))).status, 200);
  assert.equal((await like(bob, ...many(250, 48))).status, 200);
  assert.equal((await like(bob, clip("over"))).status, 409);
  assert.equal((await like(bob, clip("x"))).status, 200); // already liked
  assert.equal((await like(bob, ...many(900, 51))).status, 400);
});

const appearance = { mode: "dark", primary: "#E11D48", ambient: true, preset: null };
const themes = [{ id: "mine-1", name: "Cherry", primary: "#E11D48" }];
const homeLayout = { movie: { order: ["shortcuts", "nowPlaying"], hidden: ["nowPlaying"] } };
const preferences = { region: "PK", services: [8, 9] };

test("settings are saved by section and only then exist", async () => {
  const read = async (user) => (await call(user, "GET", "/settings")).body.settings;
  const save = (body) => call(ann, "PATCH", "/settings", body);
  assert.deepEqual(await read(ann), {});

  assert.deepEqual((await save({ appearance, themes })).body.settings, { appearance, themes });
  await save({ homeLayout, preferences });
  await save({ themes: [], homeLayout: {} });
  assert.deepEqual(await read(ann), { appearance, themes: [], homeLayout: {}, preferences });
  assert.deepEqual(await read(bob), {});

  const parallel = await Promise.all(
    [{ appearance }, { themes }, { homeLayout }, { preferences }].map((body) =>
      call(bob, "PATCH", "/settings", body)
    )
  );
  assert.deepEqual([...new Set(parallel.map(({ status }) => status))], [200]);
  assert.deepEqual(await read(bob), { appearance, themes, homeLayout, preferences });
});

test("needs a session and valid input", async () => {
  for (const [method, path] of [["GET", "/clips"], ["GET", "/settings"], ["PATCH", "/settings"]]) {
    assert.equal((await call(null, method, path)).status, 401);
  }
  const rejected = async (method, path, body) =>
    assert.equal((await call(ann, method, path, body)).status, 400, JSON.stringify(body));
  await rejected("POST", "/clips", { clips: [] });
  await rejected("POST", "/clips", { clips: [clip('"><script>')] });
  await rejected("POST", "/clips", { clips: [clip("a", { mediaType: "person" })] });
  await rejected("PATCH", "/settings", {});
  await rejected("PATCH", "/settings", { user: bob.id });
  await rejected("PATCH", "/settings", { appearance: { $where: "1" } });
  await rejected("PATCH", "/settings", { appearance: { "a.b": "1" } });
  await rejected("PATCH", "/settings", { appearance: { primary: { $ne: null } } });
  await rejected("PATCH", "/settings", { appearance: { primary: "x".repeat(61) } });
  await rejected("PATCH", "/settings", { themes: Array(25).fill({ id: "a" }) });
  await rejected("PATCH", "/settings", { preferences: { region: "usa", services: [] } });
});

test("both are part of the export and go away with the account", async () => {
  const exported = (await call(bob, "GET", "/user/export")).body;
  assert.equal(exported.clips.length, 300);
  assert.deepEqual(exported.settings, { appearance, themes, homeLayout, preferences });

  const user = new api.mongoose.Types.ObjectId(bob.id);
  await call(bob, "DELETE", "/user/delete-user", { email: bob.email, password: bob.password });
  for (const name of ["clips", "settings"]) {
    assert.equal(await api.mongoose.connection.collection(name).countDocuments({ user }), 0);
  }
  assert.equal((await keys(ann)).length, 2);
});
