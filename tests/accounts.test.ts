import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { accounts, authInput, initAuth, Denied } from "../lib/accounts";
import { randomBytes } from "node:crypto";
test("setup, invite, sessions, password change, administrative access and revocation", async () => {
  const db = new PGlite();
  const code = randomBytes(32).toString("hex");
  const q = (s: string, args: unknown[] = []) => db.query(s, args);
  try {
    await initAuth(q);
    await initAuth(q);
    const auth = accounts(q);
    const run = (values: unknown, session = "") =>
      auth.handle(authInput.parse(values), session, code, "team");
    const owner = {
      op: "setup",
      email: "alice@example.org",
      name: "Alice",
      password: "correct horse test 01",
      code,
    };
    await assert.rejects(
      run({ ...owner, code: code.split("").reverse().join("") }),
      Denied,
    );
    const founder = (await run(owner)).token!;
    assert.equal((await auth.identity(founder))?.role, "founder");
    await assert.rejects(run({ ...owner, email: "bob@example.org" }), Denied);
    const email = "bob@example.org";
    const invite = { op: "invite", email };
    await assert.rejects(run(invite), Denied);
    const issue = async () =>
      (await run(invite, founder)).result as { invitation: string };
    const old = (await issue()).invitation;
    const next = (await issue()).invitation;
    const join = {
      op: "join",
      email,
      code: next,
      password: "correct horse test 02",
      name: "Bob",
      role: "founder",
    };
    await assert.rejects(run({ ...join, code: old }), Denied);
    await assert.rejects(run({ ...join, email: "wrong@example.org" }), Denied);
    const employee = (await run(join)).token!;
    const user = await auth.identity(employee);
    assert.equal(user?.role, "member");
    await assert.rejects(run(join), Denied);
    await assert.rejects(run({ op: "list" }, employee), Denied);
    await assert.rejects(run({ op: "revoke", id: user!.id }, employee), Denied);
    const password = "replacement test password";
    const changed = (
      await run({ op: "password", password, current: join.password }, employee)
    ).token!;
    assert.equal(await auth.identity(employee), null);
    assert.ok(await auth.identity(changed));
    await run({ op: "logout" }, changed);
    assert.equal(await auth.identity(changed), null);
    const login = { op: "login", email, password };
    await assert.rejects(run({ ...login, password: join.password }), Denied);
    const active = (await run(login)).token!;
    assert.ok(await auth.identity(active));
    await run({ op: "revoke", id: user!.id }, founder);
    assert.equal(await auth.identity(active), null);
    await assert.rejects(run(login), Denied);
    const stored = JSON.stringify((await q("select * from accounts")).rows);
    for (const raw of [founder, owner.password, code, next, join.password])
      assert.equal(stored.includes(raw), false);
    await q("update accounts set session_until=now()-interval '1 second'");
    assert.equal(await auth.identity(founder), null);
  } finally {
    await db.close();
  }
});

import { allowedOrigin } from "../lib/origin";
test("production accepts exact configured HTTPS origins only", () => {
  const match = (origin: string | null) =>
    allowedOrigin(
      origin,
      "https://portal.example.org/",
      "sample.up.railway.app",
      false,
    );
  assert.ok(match("https://portal.example.org"));
  assert.ok(match("https://sample.up.railway.app"));
  for (const origin of [
    null,
    "null",
    "http://sample.up.railway.app",
    "https://other.up.railway.app",
    "https://sample.up.railway.app.example.org",
    "https://portal.example.org:8080",
  ])
    assert.equal(match(origin), false);
});
