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

const movie = (movieID, name, movieDate) => ({ movieID, name, movieDate, movieImg: `/${movieID}.jpg` });
const add = (user, item) =>
  api.request("POST", "/user/addToWishlist", { token: user.token, body: item });
const list = async (user, query = "") =>
  (await api.request("GET", `/user/${user.id}/wishlist?${query}`, { token: user.token })).body;
const names = ({ items }) => items.map((item) => item.name);

test("watchlist: add, search, sort, filter and paginate together", async () => {
  await add(ann, movie(1, "alien", "1979-05-25"));
  await add(ann, movie(2, "Blade Runner", "1982-06-25"));
  await add(ann, movie(3, "Arrival", "2016-11-10"));
  await add(ann, movie(4, "Untitled (2027) [x]", ""));

  assert.deepEqual(names(await list(ann, "sort=name_asc")), ["alien", "Arrival", "Blade Runner", "Untitled (2027) [x]"]);
  assert.deepEqual(names(await list(ann, "sort=date_added_asc")), ["alien", "Blade Runner", "Arrival", "Untitled (2027) [x]"]);
  assert.deepEqual(names(await list(ann, "sort=release_date_desc")), ["Arrival", "Blade Runner", "alien", "Untitled (2027) [x]"]);
  assert.deepEqual(names(await list(ann, "sort=name_asc&yearFrom=1980&yearTo=1989")), ["Blade Runner"]);
  assert.deepEqual(names(await list(ann, "q=(2027) [")), ["Untitled (2027) [x]"]);
  assert.deepEqual(names(await list(ann, "q=.*")), []);

  const first = await list(ann, "sort=name_asc&limit=3");
  const second = await list(ann, "sort=name_asc&limit=3&page=2");
  assert.equal(first.total, 4);
  assert.equal(first.hasMore, true);
  assert.equal(second.hasMore, false);
  assert.deepEqual([...names(first), ...names(second)], names(await list(ann, "sort=name_asc")));
});

test("watched status can be set and filtered", async () => {
  const path = "/user/library/movie/1";
  const { token } = ann;
  assert.deepEqual((await api.request("GET", path, { token })).body, { saved: true, watched: false });
  assert.equal((await api.request("PATCH", path, { token, body: { watched: true } })).status, 200);
  assert.deepEqual((await api.request("GET", path, { token })).body, { saved: true, watched: true });
  assert.deepEqual(names(await list(ann, "watched=true")), ["alien"]);
  assert.equal((await list(ann, "watched=false")).total, 3);
  assert.equal((await api.request("PATCH", "/user/library/movie/999", { token, body: { watched: true } })).status, 404);
});

test("concurrent adds do not create duplicates", async () => {
  await Promise.all(Array.from({ length: 8 }, () => add(bob, movie(7, "Heat", "1995-12-15"))));
  assert.equal((await list(bob)).total, 1);
});

test("movies and TV shows with the same id are independent", async () => {
  const { token, id } = bob;
  await api.request("POST", "/user/addToTvWishlist", { token, body: { tvID: 7, name: "Show", tvImg: null, tvDate: "2020-01-01" } });
  await api.request("POST", "/user/removeFromWishlist", { token, body: { movieID: 7 } });
  assert.equal((await list(bob)).total, 0);
  const tv = await api.request("GET", `/user/${id}/tvwishlist`, { token });
  assert.equal(tv.body.total, 1);
});

test("nobody can read or change another user's data", async () => {
  assert.equal((await api.request("GET", `/user/${ann.id}/wishlist`, { token: bob.token })).status, 403);
  // A forged user id in the body is ignored.
  await api.request("POST", "/user/addToWishlist", { token: bob.token, body: { ...movie(50, "Forged"), user: ann.id } });
  assert.equal((await list(ann, "q=Forged")).total, 0);
});

test("collections: full lifecycle, ownership and duplicates", async () => {
  const call = (user, path, body) => api.request("POST", `/collection/${path}`, { token: user.token, body });
  const summaries = async (query = "") =>
    (await api.request("GET", `/collection${query}`, { token: ann.token })).body.collections;

  const { body: created } = await call(ann, "create-collection", { name: "Noir" });
  const id = created._id;
  assert.equal((await call(ann, "create-collection", { name: "noir" })).status, 409);
  assert.equal((await call(bob, "create-collection", { name: "Noir" })).status, 201);

  const item = { collectionID: id, itemID: 1, itemType: "movie", name: "alien", itemImg: "/1.jpg", itemDate: "1979-05-25" };
  const added = await Promise.all(Array.from({ length: 4 }, () => call(ann, "add-to-collection", item)));
  assert.deepEqual(added.map((r) => r.status).sort(), [201, 400, 400, 400]);
  assert.equal((await call(ann, "add-to-collection", { ...item, itemType: "tv" })).status, 201);

  const [summary] = await summaries("?itemID=1&itemType=movie");
  assert.deepEqual({ ...summary, _id: null }, { _id: null, name: "Noir", itemCount: 2, covers: ["/1.jpg", "/1.jpg"], contains: true });
  assert.equal((await summaries("?itemID=2&itemType=movie"))[0].contains, false);

  for (const [path, body] of [
    ["add-to-collection", { ...item, itemID: 9 }],
    ["remove-from-collection", item],
    [`edit-collection/${id}`, { name: "Stolen" }],
    [`delete-collection/${id}`, {}],
  ]) {
    assert.equal((await call(bob, path, body)).status, 404, path);
  }
  assert.equal((await api.request("GET", `/collection/get-collection/${id}`, { token: bob.token })).status, 404);

  assert.equal((await call(ann, "remove-from-collection", item)).status, 200);
  assert.equal((await call(ann, `edit-collection/${id}`, { name: "Neo noir" })).status, 201);
  assert.equal((await summaries())[0].itemCount, 1);
  assert.equal((await call(ann, `delete-collection/${id}`)).status, 200);
  assert.deepEqual(await summaries(), []);
  const user = await api.mongoose.models.User.findById(ann.id).lean();
  assert.deepEqual(user.collections, []);
});

test("collection queries use the owner index", async () => {
  const plan = await api.mongoose.models.Collection.find({ user: ann.id }).explain("queryPlanner");
  assert.match(JSON.stringify(plan.queryPlanner.winningPlan), /IXSCAN/);
});

test("suggestions are proxied without exposing the key", async (t) => {
  const realFetch = globalThis.fetch;
  let sent;
  t.mock.method(globalThis, "fetch", (url, options) => {
    if (!String(url).includes("generativelanguage")) return realFetch(url, options);
    sent = { url, options };
    return Promise.resolve(Response.json({ candidates: [{ content: { parts: [{ text: '"Heat"\n' }] } }] }));
  });
  const { status, body } = await api.request("POST", "/suggestion", {
    token: ann.token,
    body: { mood: "Crime", mediaType: "movie", exclude: ["Collateral"] },
  });
  assert.equal(status, 200);
  assert.deepEqual(body, { title: "Heat" });
  assert.doesNotMatch(String(sent.url), /key/);
  assert.match(sent.options.body, /Collateral/);
});
