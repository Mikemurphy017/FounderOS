import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { init, store, example } from "../lib/store";
import { guidePack } from "../lib/guide-pack";
test("imports stay with the correct workspace and owner and never overwrite edited guides", async () => {
  const db = new PGlite();
  try {
    const q = (s: string, a: unknown[] = []) => db.query(s, a);
    await init(q, example);
    const owner = {
      org: "team",
      id: "1",
      name: "Test",
      role: "founder" as const,
    };
    const f = store(q, owner),
      other = store(q, { ...owner, org: "other" }),
      member = store(q, { ...owner, role: "member" }),
      second = store(q, { ...owner, id: "2" });
    const pack = {
      format: "FounderOS-guides-v1",
      team: [
        { title: "Public example", body: "shared" },
        { title: "using the workspace", body: "changed" },
      ],
      founderOnly: [{ title: "Memo", body: "private" }],
    };
    assert.equal(
      guidePack.safeParse({ ...pack, team: pack.founderOnly }).success,
      false,
    );
    assert.equal(await member.importGuides(pack), null);
    assert.equal(
      await f.importGuides({
        ...pack,
        founderOnly: [{ title: "memo", body: "" }],
      }),
      null,
    );
    assert.equal((await f.notes()).length, 1);
    assert.deepEqual(await f.importGuides(pack), { team: 1, personal: 1 });
    assert.deepEqual(await f.importGuides(pack), { team: 0, personal: 0 });
    assert.deepEqual(
      (await member.notes()).map((n) => n.body),
      ["shared", example.notes[0].body],
    );
    assert.deepEqual(await f.notes(), await member.notes());
    const [memo] = await f.personalGuides();
    assert.equal(memo.body, "private");
    for (const account of [second, member, other])
      assert.deepEqual(await account.personalGuides(), []);
    assert.deepEqual(await other.notes(), []);
    assert.equal(await member.attachments("guide", memo.id), undefined);
    assert.equal(await f.write({ op: "remove", id: memo.id }), false);
  } finally {
    await db.close();
  }
});
