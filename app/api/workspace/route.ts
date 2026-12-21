import { allowedOrigin } from "../../../lib/origin";
import { NextRequest, NextResponse } from "next/server";
import {
  accounts,
  initAuth,
  authInput,
  Denied,
  ttl,
} from "../../../lib/accounts";
import { Pool } from "pg";
import { init, settings, example, change, store } from "../../../lib/store";
import { z } from "zod";
import { answer, prompt, cleanImage } from "../../../lib/assist";
const demo =
  process.env.NODE_ENV === "development" &&
  process.env.LOCAL_DEMO === "1" &&
  !process.env.RAILWAY_ENVIRONMENT;
const memory =
  demo ||
  (process.env.NODE_ENV === "development" &&
    process.env.LOCAL_AUTH_TEST === "1" &&
    !process.env.RAILWAY_ENVIRONMENT);
const production = process.env.NODE_ENV === "production";
const cookieName = production ? "__Host-founder_session" : "founder_session";
function configuration() {
  if (demo) return example;
  const raw = process.env.TEAM_CONFIG_JSON;
  return raw ? settings.parse(JSON.parse(raw)) : undefined;
}
async function connect() {
  if (!memory && !process.env.DATABASE_URL) throw Error("configuration");
  const db = memory
    ? new (await import("@electric-sql/pglite")).PGlite()
    : new Pool({
        connectionString: process.env.DATABASE_URL,
        max: 6,
        connectionTimeoutMillis: 5000,
      });
  const q = async (s: string, a: unknown[] = []) =>
    db instanceof Pool ? db.query(s, a) : db.query(s, a);
  await initAuth(q);
  await init(q, configuration());
  return q;
}
let connection: ReturnType<typeof connect> | undefined;
const fail = (error: string, status = 400) =>
  Response.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
export async function POST(r: NextRequest) {
  if (
    !allowedOrigin(
      r.headers.get("origin"),
      process.env.APP_ORIGIN,
      process.env.RAILWAY_PUBLIC_DOMAIN,
      memory,
    )
  )
    return fail("Check the workspace domain in APP_ORIGIN.", 403);
  if (!r.headers.get("content-type")?.startsWith("application/json"))
    return fail("Expected JSON");
  const size = Number(r.headers.get("content-length"));
  if (!size || size > 13000000) return fail("Request too large", 413);
  const data = await r.json().catch(() => null);
  try {
    connection ??= connect().catch((e) => {
      connection = undefined;
      throw e;
    });
    const q = await connection;
    const auth = accounts(q);
    const token = r.cookies.get(cookieName)?.value ?? "";
    if (data?.auth) {
      if (demo || size > 8192) return fail("Unavailable");
      const parsed = authInput.safeParse(data);
      if (!parsed.success)
        return fail(
          "Check email, name, password (14–256 characters) and code.",
        );
      const out = await auth.handle(
        parsed.data,
        token,
        process.env.FOUNDER_SETUP_CODE?.trim() || "",
        configuration()?.org || "team",
      );
      const res = NextResponse.json(out.result, {
        headers: { "Cache-Control": "no-store" },
      });
      if (out.token !== undefined)
        res.cookies.set(cookieName, out.token, {
          httpOnly: true,
          secure: production,
          sameSite: "strict",
          path: "/",
          maxAge: out.token ? ttl : 0,
        });
      return res;
    }
    const user = demo
      ? { id: "demo", name: "Alex", org: "team", role: "founder" as const }
      : await auth.identity(token);
    if (!user) return fail("Sign in again.", 401);
    const db = store(q, user);
    if (data?.op === "attachments") {
      const target = z
        .object({ kind: z.enum(["request", "guide"]), id: z.uuid() })
        .safeParse(data);
      if (!target.success) return fail("Invalid record");
      const files = await db.attachments(target.data.kind, target.data.id);
      return files
        ? Response.json(files, {
            headers: { "Cache-Control": "private, no-store" },
          })
        : fail("Record unavailable.", 404);
    }
    const config = configuration();
    const targets = config?.org === user.org ? config?.targets : undefined;
    if (data?.op === "ask") {
      const x = prompt.safeParse(data);
      if (!x.success) return fail("Check the question and image sizes.");
      const key = process.env.OPENAI_API_KEY;
      if (demo || !key)
        return fail(
          "AI is offline. Configure the OpenAI key in a live workspace.",
          503,
        );
      const notes = await db.notes();
      if (!notes.length && !targets)
        return fail(
          "The team playbook is empty. Ask the founder to add guides or configure campaign benchmarks.",
          503,
        );
      if (!(await db.quota()))
        return fail("Hourly limit reached. Try again next hour.", 429);
      try {
        const result = await answer(x.data, notes, key, targets);
        return Response.json({
          ...result,
          answer: [result.draft, result.answer].filter(Boolean).join("\n\n"),
        });
      } catch {
        return fail(
          "Analysis failed. Check images and model configuration, then try again.",
          502,
        );
      }
    }
    let imported;
    if (data?.op === "importGuides") {
      if (user.role !== "founder") return fail("Founder access required.", 403);
      if (size > 2000000) return fail("Guide file too large.", 413);
      imported = await db.importGuides(data.pack);
      if (!imported)
        return fail("Invalid guide file. Check titles and lengths.");
    } else if (data?.op !== "load") {
      const c = change.safeParse(data);
      if (!c.success) return fail("Check the required fields and length.");
      if (user.role !== "founder" && c.data.op !== "submit")
        return fail("Founder access required.", 403);
      const parsed = prompt.shape.images.optional().safeParse(data.images);
      if (!parsed.success) return fail("Choose up to three screenshots.");
      const images: string[] = [];
      if (parsed.data?.length) {
        if (!(await db.quota()))
          return fail("Hourly limit reached. Try again next hour.", 429);
        try {
          for (const src of parsed.data) {
            const image = await cleanImage(src);
            if (image.length > 4000024) throw Error("size");
            images.push(image);
          }
        } catch {
          return fail(
            "Use a readable PNG, JPEG or WebP screenshot up to 3 MB.",
          );
        }
      }
      if (!(await db.write(c.data, parsed.data ? images : undefined)))
        return fail(
          "No change made. Check access, duplicate titles or a previous decision.",
          409,
        );
    }
    return Response.json(
      {
        user,
        targets,
        notes: await db.notes(),
        personalGuides:
          user.role === "founder" ? await db.personalGuides() : undefined,
        imported,
        tickets: await db.tickets(),
        demo,
        ai: !demo && !!process.env.OPENAI_API_KEY,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    if (e instanceof Denied) return fail(e.message, e.status);
    return fail("Workspace unavailable. Check database settings.", 503);
  }
}
