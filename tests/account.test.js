import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { startApp } from "./helpers.js";

let api;
before(async () => (api = await startApp()));
after(() => api.stop());

test("signup and login never expose the password hash", async () => {
  const body = { name: "Ann", email: "Ann@Example.com", password: "password123" };
  const signup = await api.request("POST", "/user/signup", { body });
  assert.equal(signup.status, 201);
  assert.deepEqual(Object.keys(signup.body.newUser).sort(), ["_id", "email", "name"]);

  const login = await api.request("POST", "/user/login", {
    body: { email: "ann@example.com", password: "password123" },
  });
  assert.equal(login.status, 200);
  assert.ok(login.body.result.token);
  assert.deepEqual(Object.keys(login.body.existingUser).sort(), ["_id", "email", "name"]);
});

test("simultaneous signups with one email create one account", async () => {
  const body = { name: "Race", email: "race@example.com", password: "password123" };
  const results = await Promise.all(
    Array.from({ length: 5 }, () => api.request("POST", "/user/signup", { body }))
  );
  const statuses = results.map((r) => r.status).sort();
  assert.deepEqual(statuses, [201, 409, 409, 409, 409]);
});

test("unknown email and wrong password get the same prompt answer", async () => {
  const { email } = await api.signup("known");
  const unknown = await api.request("POST", "/user/login", {
    body: { email: "nobody@example.com", password: "password123" },
  });
  const wrong = await api.request("POST", "/user/login", {
    body: { email, password: "wrong-password" },
  });
  assert.equal(unknown.status, 401);
  assert.deepEqual(unknown, wrong);
});

test("operator injection is rejected", async () => {
  const { status } = await api.request("POST", "/user/login", {
    body: { email: { $ne: null }, password: { $ne: null } },
  });
  assert.equal(status, 400);
});

test("invalid signups and malformed JSON are rejected with 400", async () => {
  for (const body of [
    {},
    { name: "x", email: "not-an-email", password: "password123" },
    { name: "x", email: "x@example.com", password: "short" },
  ]) {
    assert.equal((await api.request("POST", "/user/signup", { body })).status, 400);
  }
});

test("the user directory is gone and routes need a valid token", async () => {
  const { id } = await api.signup("private");
  assert.equal((await api.request("GET", "/user")).status, 401);
  assert.equal((await api.request("GET", `/user/get-user/${id}`)).status, 401);
  assert.equal(
    (await api.request("GET", `/user/get-user/${id}`, { token: "junk" })).status,
    401
  );
});

test("repeated failed logins are rate limited", async () => {
  const body = { email: "nobody@example.com", password: "password123" };
  const statuses = [];
  for (let i = 0; i < 11; i++) {
    statuses.push(
      (await api.request("POST", "/user/login", { body, ip: "9.9.9.9" })).status
    );
  }
  assert.equal(statuses[9], 401);
  assert.equal(statuses[10], 429);
});

test("changing the password renews this session", async () => {
  const { token, email, password } = await api.signup("changer");
  const wrong = await api.request("POST", "/user/change-password", {
    token,
    body: { currentPassword: "nope-nope", newPassword: "newpassword1" },
  });
  assert.equal(wrong.status, 400);

  // Token issue times have one-second resolution.
  await new Promise((resolve) => setTimeout(resolve, 1100));
  const changed = await api.request("POST", "/user/change-password", {
    token,
    body: { currentPassword: password, newPassword: "newpassword1" },
  });
  assert.equal(changed.status, 202);

  const library = (t) => api.request("GET", "/collection", { token: t });
  assert.equal((await library(token)).status, 401);
  assert.equal((await library(changed.body.result.token)).status, 200);
  assert.equal(
    (await api.request("POST", "/user/login", { body: { email, password } })).status,
    401
  );
});

const requestCode = async (email) => {
  const sent = api.mail.length;
  const { status } = await api.request("POST", "/user/generate-token", {
    body: { email },
  });
  assert.equal(status, 200);
  return api.mail.length > sent ? api.mail.at(-1).match(/code is (\d{5})/)[1] : null;
};

test("a reset code works once", async () => {
  const { email } = await api.signup("forgetful");
  const code = await requestCode(email);
  const body = { email, resetToken: code, password: "brand-new-1" };
  assert.equal((await api.request("POST", "/user/forgot-password", { body })).status, 200);
  assert.equal((await api.request("POST", "/user/forgot-password", { body })).status, 400);
  assert.equal(
    (await api.request("POST", "/user/login", { body: { email, password: "brand-new-1" } })).status,
    200
  );
});

test("a reset code dies after five guesses, even parallel ones", async () => {
  const { email } = await api.signup("target");
  const code = await requestCode(email);
  const wrong = code === "00000" ? "00001" : "00000";
  await Promise.all(
    Array.from({ length: 5 }, () =>
      api.request("POST", "/user/forgot-password", {
        body: { email, resetToken: wrong, password: "attacker-1" },
      })
    )
  );
  const { status } = await api.request("POST", "/user/forgot-password", {
    body: { email, resetToken: code, password: "attacker-1" },
  });
  assert.equal(status, 400);
});

test("asking for a code does not reveal whether an account exists", async () => {
  assert.equal(await requestCode("ghost@example.com"), null);
});

test("deleting an account needs its own credentials and removes its data", async () => {
  const victim = await api.signup("victim");
  const other = await api.signup("other");
  await api.request("POST", "/collection/create-collection", {
    token: victim.token,
    body: { name: "Mine" },
  });

  const asOther = await api.request("DELETE", "/user/delete-user", {
    token: other.token,
    body: { email: victim.email, password: victim.password },
  });
  assert.equal(asOther.status, 400);

  const own = await api.request("DELETE", "/user/delete-user", {
    token: victim.token,
    body: { email: victim.email, password: victim.password },
  });
  assert.equal(own.status, 200);
  const { Collection } = api.mongoose.models;
  assert.equal(await Collection.countDocuments({ user: victim.id }), 0);
  assert.equal(
    (await api.request("GET", "/collection", { token: victim.token })).status,
    401
  );
});
