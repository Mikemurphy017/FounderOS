import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { init, store, example } from "../lib/store";
import { answer, cleanImage } from "../lib/assist";
import sharp from "sharp";
test("tenant and role isolation, lifecycle, initialization and quota", async () => {
  const db = new PGlite();
  try {
    const q = (s: string, a: unknown[] = []) => db.query(s, a);
    await init(q, example);
    await init(q, example);
    const owner = {
      org: "team",
      id: "f",
      role: "founder" as const,
      name: "Founder",
    };
    const f = store(q, owner),
      other = store(q, { ...owner, org: "other", id: "z" }),
      a = store(q, { ...owner, id: "a", role: "member" }),
      b = store(q, { ...owner, id: "b", role: "member" });
    assert.equal((await a.notes()).length, 1);
    assert.deepEqual(await other.notes(), []);
    const note = (await a.notes())[0];
    for (const user of [a, other]) {
      assert.equal(await user.write({ op: "remove", id: note.id }), false);
      assert.equal(
        await user.write({ ...note, op: "save", body: "replacement" }),
        false,
      );
    }
    assert.equal(
      await f.write({ ...note, op: "save", body: "updated" }, ["guide"]),
      true,
    );
    assert.equal((await a.notes())[0].body, "updated");
    assert.ok(
      await a.write({ op: "submit", kind: "Approval", body: "Test" }, [
        "screenshot",
      ]),
    );
    assert.deepEqual(await b.tickets(), []);
    assert.deepEqual(await other.tickets(), []);
    const id = (await f.tickets())[0].id;
    assert.deepEqual((await a.attachments("guide", note.id)).images, ["guide"]);
    assert.equal(await other.attachments("guide", note.id), undefined);
    assert.equal(await other.attachments("request", id), undefined);
    assert.equal(await b.attachments("request", id), undefined);
    assert.deepEqual((await f.attachments("request", id)).images, [
      "screenshot",
    ]);
    const decision = {
      op: "resolve" as const,
      id,
      status: "Approved" as const,
      response: "reviewed",
    };
    for (const user of [a, b, other])
      assert.equal(await user.write(decision), false);
    assert.ok(await f.write(decision, ["response"]));
    assert.deepEqual(await a.attachments("request", id), {
      images: ["screenshot"],
      replies: ["response"],
    });
    assert.equal("images" in (await a.tickets())[0], false);
    assert.equal(await f.write(decision), false);
    assert.equal((await a.tickets())[0].response, "reviewed");
    for (let i = 0; i < 30; i++) assert.ok(await a.quota());
    assert.equal(await a.quota(), false);
    assert.ok(await b.quota());
  } finally {
    await db.close();
  }
});
test("reject bad uploads, strip metadata and send vision input with storage off", async (t) => {
  await assert.rejects(cleanImage("https://invalid.invalid/"));
  await assert.rejects(cleanImage("data:image/png;base64,AAAA"));
  const data =
    "data:image/png;base64," +
    (
      await sharp({
        create: { width: 400, height: 200, channels: 3, background: "white" },
      })
        .withExif({ IFD0: { Artist: "Example" } })
        .png()
        .toBuffer()
    ).toString("base64");
  const cleaned = await cleanImage(data);
  assert.equal(
    (await sharp(Buffer.from(cleaned.split(",")[1], "base64")).metadata()).exif,
    undefined,
  );
  t.mock.method(globalThis, "fetch", async (_: string, config: RequestInit) => {
    const req = JSON.parse(String(config.body));
    assert.equal(req.store, false);
    assert.equal(req.input[0].content[1].image_url, cleaned);
    return Response.json({
      status: "completed",
      output: [
        {
          content: [
            {
              type: "output_text",
              text: JSON.stringify({
                answer: "ok",
                guideTitle: "Unknown",
                draft: null,
                campaign: null,
              }),
            },
          ],
        },
      ],
    });
  });
  assert.equal(
    (
      await answer(
        {
          op: "ask",
          images: [data],
          mode: "Screenshots",
          question: "test",
          history: [],
        },
        [],
        "fake",
      )
    ).answer,
    "ok",
  );
});
import { diagnose as calculate } from "../lib/diagnose";
const diagnose = (a: number, b: number, c: number, d: number, e: number) =>
  calculate(a, b, c, d, e, example.targets!);
test("meeting interest and follow-through are separate", () => {
  assert.match(diagnose(23, 34, 27, 1, 1), /hook/);
  assert.match(diagnose(28, 25, 20, 5, 0), /scheduling/);
  assert.doesNotMatch(diagnose(28, 25, 20, 5, 0), /hook/);
  assert.match(diagnose(14, 25, 20, 4, 4), /are met/);
  assert.match(diagnose(9, 1, 0, 0, 0), /Early/);
  assert.throws(() => diagnose(21, 40, 20, 1, 2));
});

test("Ask uses workspace thresholds for weak lead conversion and validates sources", async (t) => {
  let leads = 1;
  t.mock.method(globalThis, "fetch", async (_: string, config: RequestInit) => {
    const req = JSON.parse(String(config.body));
    assert.match(req.instructions, /minimum acceptance 22%/);
    assert.equal(req.text.format.strict, true);
    const text = JSON.stringify({
      answer: "Review scheduling",
      guideTitle: "Launch",
      draft: null,
      campaign: { days: 21, acceptance: 29, replies: 23, leads },
    });
    return Response.json({
      status: "completed",
      output: [{ content: [{ type: "output_text", text }] }],
    });
  });
  const ask = () =>
    answer(
      {
        op: "ask",
        question: "Review this campaign",
        images: [],
        mode: "Ask Mike",
        history: [],
      },
      [{ id: "a", title: "Launch", body: "Check lead counts." }],
      "fake",
      example.targets,
    );
  const result = await ask();
  assert.match(result.answer, /Test a new message hook first/);
  assert.doesNotMatch(result.answer, /scheduling/);
  leads = 3;
  assert.deepEqual(await ask(), {
    answer: "Review scheduling",
    source: "Launch",
  });
});

import { reference } from "../lib/reference";
test("selects relevant approved examples even beyond the prompt size limit", () => {
  const notes = Array.from({ length: 24 }, (_, i) => ({
    id: String(i),
    title: "Example " + i,
    body: "x".repeat(5800),
  }));
  notes.push({ id: "25", title: "Scheduling", body: "Offer a slot." });
  const refs = reference(notes, "Scheduling", "Ask Mike");
  assert.equal(refs[0].title, "Scheduling");
  assert.ok(JSON.stringify(refs).length < 74002);
});
test("separate draft, advice and verified source in either chat mode", async (t) => {
  const reply = {
    answer: "",
    guideTitle: "Replies",
    draft: "What does that cover today?" as string | null,
    campaign: null,
  };
  t.mock.method(globalThis, "fetch", async (_: string, config: RequestInit) => {
    const req = JSON.parse(String(config.body));
    assert.ok(req.text.format.schema.required.includes("draft"));
    assert.match(req.instructions, /write the actual message in draft/);
    return Response.json({
      status: "completed",
      output: [
        { content: [{ type: "output_text", text: JSON.stringify(reply) }] },
      ],
    });
  });
  const ask = (mode: "Ask Mike" | "Reply assistant" = "Ask Mike") =>
    answer(
      {
        op: "ask",
        mode,
        question: "How do I respond?",
        history: [],
        images: [],
      },
      [{ id: "1", title: "Replies", body: "Clarify scope." }],
      "fake",
    );
  assert.deepEqual(await ask(), {
    answer: "",
    draft: reply.draft,
    source: "Replies",
  });
  reply.guideTitle = "Unknown";
  assert.ok(!(await ask()).draft);
  reply.guideTitle = "Replies";
  reply.draft = "Ask them about coverage.";
  assert.ok(!(await ask("Reply assistant")).draft);
  reply.draft = null;
  reply.answer = "Stop outreach.";
  assert.equal((await ask()).answer, "Stop outreach.");
});

test("retry coaching once for a direct request, keeping the source outside the message", async (t) => {
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => {
    const text = JSON.stringify({
      campaign: null,
      guideTitle: "Objections",
      ...(++calls === 1
        ? {
            answer: "Acknowledge the concern and ask about scope.",
            draft: null,
          }
        : { answer: "", draft: "What does the existing agreement cover?" }),
    });
    return Response.json({
      status: "completed",
      output: [{ content: [{ type: "output_text", text }] }],
    });
  });
  const result = await answer(
    {
      op: "ask",
      question: "How should I respond?",
      history: [],
      images: [],
      mode: "Ask Mike",
    },
    [{ id: "1", title: "Objections", body: "Clarify the scope." }],
    "fake",
  );
  assert.equal(calls, 2);
  assert.equal(result.draft, "What does the existing agreement cover?");
  assert.equal(result.source, "Objections");
});

test("keep a single reply without a coaching recap and preserve caveats", async (t) => {
  const draft = "Would a smaller project fit your timeline?";
  let note = "Ask if a smaller project would fit their timeline.";
  t.mock.method(globalThis, "fetch", async () => {
    const text = JSON.stringify({
      campaign: null,
      draft,
      answer: note,
      guideTitle: "Scope",
    });
    return Response.json({
      status: "completed",
      output: [{ content: [{ type: "output_text", text }] }],
    });
  });
  const ask = (question = "How should I reply?") =>
    answer(
      { op: "ask", question, history: [], images: [], mode: "Ask Mike" },
      [{ id: "1", title: "Scope", body: "Offer a smaller project." }],
      "fake",
    );
  assert.deepEqual(await ask(), { draft, answer: "", source: "Scope" });
  assert.equal((await ask("Draft a reply and explain why.")).answer, note);
  note = "Ask the prospect for permission before sharing.";
  assert.equal((await ask()).answer, note);
});
