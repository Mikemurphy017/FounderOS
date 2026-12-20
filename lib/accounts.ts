import { randomBytes, createHash, timingSafeEqual, scrypt } from "node:crypto";
import { z } from "zod";
import type { User, Query } from "./store";
const random = () => randomBytes(32).toString("base64url");
const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");
const same = (a: string, b: string) =>
  timingSafeEqual(Buffer.from(digest(a)), Buffer.from(digest(b)));
let running = 0;
async function derive(password: string, salt: string) {
  if (running >= 2)
    throw new Denied("Sign-in is busy. Try again shortly.", 429);
  running++;
  try {
    return await deriveKey(password, salt);
  } finally {
    running--;
  }
}
function deriveKey(password: string, salt: string) {
  return new Promise<string>((resolve, reject) =>
    scrypt(
      password,
      salt,
      64,
      { N: 131072, r: 8, p: 1, maxmem: 160 * 1024 * 1024 },
      (err, key) =>
        err ? reject(err) : resolve(salt + "." + key.toString("hex")),
    ),
  );
}
const email = z.string().trim().toLowerCase().email().max(254);
const password = z
  .string()
  .min(14)
  .max(256)
  .refine((v) => v.trim().length >= 14);
const code = z.string().trim().min(32).max(256);
const profile = {
  email,
  password,
  name: z.string().trim().min(1).max(60),
  code,
};
export const authInput = z.discriminatedUnion("op", [
  z.object({ op: z.literal("status") }),
  z.object({ op: z.literal("logout") }),
  z.object({ op: z.literal("setup"), ...profile }),
  z.object({ op: z.literal("join"), ...profile }),
  z.object({ op: z.literal("login"), email, password }),
  z.object({ op: z.literal("password"), current: password, password }),
  z.object({ op: z.literal("list") }),
  z.object({ op: z.literal("invite"), email }),
  z.object({ op: z.literal("revoke"), id: z.uuid() }),
]);
export async function initAuth(q: Query) {
  await q(`create table if not exists accounts(
 id uuid primary key default gen_random_uuid(),org text not null,email text unique not null,name text,
 role text not null check(role in ('founder','member')), password_hash text, revoked boolean default false not null,
 invitation text,invite_until timestamptz,session_hash text unique,session_until timestamptz)`);
  await q(
    "create unique index if not exists bootstrap_founder on accounts((1)) where role='founder'",
  );
  await q(
    "create table if not exists auth_limits(bucket text primary key,until_at timestamptz not null,attempts int not null)",
  );
}
export class Denied extends Error {
  constructor(
    message = "Check your email, password or one-time code.",
    public status = 400,
  ) {
    super(message);
  }
}
export const ttl = 12 * 60 * 60;
export function accounts(q: Query) {
  const one = async (s: string, a: unknown[] = []) => (await q(s, a)).rows[0];
  const identity = async (token: string): Promise<User | null> =>
    token
      ? ((await one(
          "select id,org,name,role from accounts where session_hash=$1 and session_until>now() and not revoked",
          [digest(token)],
        )) ?? null)
      : null;
  async function limit(bucket: string, n: number) {
    const result = await one(
      `insert into auth_limits values ($1,now()+interval '10 minutes',1)
 on conflict(bucket) do update set
 attempts=case when auth_limits.until_at<=now() then 1 else auth_limits.attempts+1 end,
 until_at=case when auth_limits.until_at<=now() then excluded.until_at else auth_limits.until_at end returning attempts`,
      [digest(bucket)],
    );
    if (result.attempts > n)
      throw new Denied("Too many attempts. Try again in 10 minutes.", 429);
  }
  async function handle(
    data: z.infer<typeof authInput>,
    token: string,
    setup: string,
    org: string,
  ) {
    const user = await identity(token);
    if (data.op === "status") {
      const configured = !!(await one(
        "select id from accounts where role='founder'",
      ));
      return {
        result: {
          user,
          configured,
          ready: setup.length >= 32 && setup.length <= 256,
        },
      };
    }
    if (data.op === "logout") {
      await q(
        "update accounts set session_hash=null,session_until=null where session_hash=$1",
        [digest(token)],
      );
      return { result: { ok: true }, token: "" };
    }
    if (
      data.op === "setup" ||
      data.op === "join" ||
      data.op === "login" ||
      data.op === "password"
    ) {
      await limit("total", 150);
      await q("delete from auth_limits where until_at<=now()");
      if (data.op === "password" && !user)
        throw new Denied("Sign in again.", 401);
      const login = data.op === "password" ? undefined : data.email;
      await limit(
        data.op === "setup" ? "setup" : "account:" + (login || user?.id),
        10,
      );
      const next = random();
      const fields = [digest(next), new Date(Date.now() + ttl * 1000)];
      let row;
      if (data.op === "setup") {
        if (!setup || !same(data.code, setup) || same(data.password, setup))
          throw new Denied();
        row = await one(
          `insert into accounts(session_hash,session_until,org,name,email,password_hash,role)
 values($1,$2,$3,$4,$5,$6,'founder') on conflict do nothing returning id`,
          [
            ...fields,
            org,
            data.name,
            login,
            await derive(data.password, random()),
          ],
        );
      } else if (data.op === "join") {
        const invite = digest(data.code);
        if (
          !(await one(
            "select id from accounts where invitation=$1 and email=$2 and invite_until>now() and not revoked",
            [invite, login],
          ))
        )
          throw new Denied();
        row = await one(
          `update accounts set session_hash=$1,session_until=$2,name=$3,password_hash=$4,invitation=null,invite_until=null
 where invitation=$5 and invite_until>now() and email=$6 and role='member' and not revoked returning id`,
          [
            ...fields,
            data.name,
            await derive(data.password, random()),
            invite,
            login,
          ],
        );
      } else {
        const current = await one(
          "select id,password_hash from accounts where not revoked and (email=$1 or id=$2)",
          [login ?? null, data.op === "password" ? user?.id : null],
        );
        const hash = current?.password_hash;
        const candidate = await derive(
          data.op === "password" ? data.current : data.password,
          hash?.split(".")[0] ?? random(),
        );
        if (!hash || !same(candidate, hash)) throw new Denied();
        row = await one(
          `update accounts set session_hash=$1,session_until=$2,password_hash=$3 where id=$4 and password_hash=$5 and not revoked returning id`,
          [
            ...fields,
            data.op === "password"
              ? await derive(data.password, random())
              : hash,
            current.id,
            hash,
          ],
        );
      }
      if (!row) throw new Denied();
      return { result: { ok: true }, token: next };
    }
    if (!user) throw new Denied("Sign in again.", 401);
    if (user.role !== "founder")
      throw new Denied("Founder access required.", 403);
    if (data.op === "list")
      return {
        result: {
          members: (
            await q(
              `select id,name,email,case when revoked then 'Revoked' when password_hash is not null then 'Active' when invite_until>now() then 'Invited' else 'Expired' end as state from accounts where org=$1 and role='member' order by email`,
              [user.org],
            )
          ).rows,
        },
      };
    if (data.op === "invite") {
      const invitation = random();
      const invited = await one(
        `insert into accounts(org,email,role,invitation,invite_until)
 values($1,$2,'member',$3,now()+interval '48 hours')
 on conflict(email) do update set invitation=excluded.invitation,invite_until=excluded.invite_until,revoked=false
 where accounts.role='member' and accounts.org=excluded.org and accounts.password_hash is null returning id`,
        [user.org, data.email, digest(invitation)],
      );
      if (!invited)
        throw new Denied(
          "Unable to invite this address. Check existing accounts.",
        );
      return { result: { invitation } };
    }
    if (
      !(await one(
        "update accounts set revoked=true,password_hash=null,session_hash=null,session_until=null,invitation=null,invite_until=null where org=$1 and id=$2 and role='member' returning id",
        [user.org, data.id],
      ))
    )
      throw new Denied();
    return { result: { ok: true } };
  }
  return { identity, handle };
}
