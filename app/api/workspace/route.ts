import { verifyToken } from "@clerk/backend";
import { Pool } from "pg";
import {
  init,
  settings,
  example,
  member,
  change,
  store,
  type User,
} from "../../../lib/store";
import { answer, prompt } from "../../../lib/assist";
const demo =
  process.env.NODE_ENV === "development" &&
  process.env.LOCAL_DEMO === "1" &&
  !process.env.RAILWAY_ENVIRONMENT;
function configuration() {
  if (demo) return example;
  const raw = process.env.TEAM_CONFIG_JSON;
  return raw ? settings.parse(JSON.parse(raw)) : undefined;
}
async function connect() {
  if (!demo && !process.env.DATABASE_URL) throw Error("configuration");
  const db = demo
    ? new (await import("@electric-sql/pglite")).PGlite()
    : new Pool({
        connectionString: process.env.DATABASE_URL,
        max: 6,
        connectionTimeoutMillis: 5000,
      });
  const q = async (s: string, a: unknown[] = []) =>
    db instanceof Pool ? db.query(s, a) : db.query(s, a);
  await init(q, configuration());
  return q;
}
let connection: ReturnType<typeof connect> | undefined;
async function identity(r: Request): Promise<User | null> {
  if (demo && ["localhost", "127.0.0.1"].includes(new URL(r.url).hostname))
    return { id: "demo", name: "Alex", org: "team", role: "founder" };
  const secretKey = process.env.CLERK_SECRET_KEY,
    origin = process.env.APP_ORIGIN;
  const token = r.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1];
  if (!token || !secretKey || !origin) return null;
  try {
    const claims = await verifyToken(token, {
      secretKey,
      authorizedParties: [origin],
    });
    if (
      !claims.sub ||
      !claims.sid ||
      claims.azp !== origin ||
      claims.sts === "pending"
    )
      return null;
    const m = member.parse(
      JSON.parse(process.env.MEMBERS_JSON || "{}")[claims.sub],
    );
    return { ...m, id: claims.sub };
  } catch {
    return null;
  }
}
const fail = (error: string, status = 400) =>
  Response.json({ error }, { status });
export async function POST(r: Request) {
  const user = await identity(r);
  if (!user)
    return fail(
      "Access restricted. Ask the founder to verify your membership.",
      403,
    );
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
    const db = store(await connection, user);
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
  } catch {
    return fail("Workspace unavailable. Check database settings.", 503);
  }
}
