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
import { answer, prompt } from "../../../lib/assist";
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
  const origin = memory
    ? "http://127.0.0.1:3000"
    : process.env.APP_ORIGIN?.trim().replace(/\/$/, "");
  if (
    !origin ||
    r.headers.get("origin") !== origin ||
    (production && !origin.startsWith("https://"))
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
    if (data?.op === "ask") {
      const x = prompt.safeParse(data);
      if (!x.success) return fail("Check the question and image sizes.");
      const key = process.env.OPENAI_API_KEY;
      if (demo || !key)
        return fail(
          "AI is offline. Configure the OpenAI key in a live workspace.",
          503,
        );
      if (!(await db.quota()))
        return fail("Hourly limit reached. Try again next hour.", 429);
      try {
        return Response.json({
          answer: await answer(x.data, await db.notes(), key),
        });
      } catch {
        return fail(
          "Analysis failed. Check images and model configuration, then try again.",
          502,
        );
      }
    }
    if (data?.op !== "load") {
      const c = change.safeParse(data);
      if (!c.success) return fail("Check the required fields and length.");
      if (!(await db.write(c.data)))
        return fail(
          "No change made. Check access, duplicate titles or a previous decision.",
          409,
        );
    }
    const config = configuration();
    return Response.json(
      {
        user,
        targets: config?.org === user.org ? config?.targets : undefined,
        notes: await db.notes(),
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
