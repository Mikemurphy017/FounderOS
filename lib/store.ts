import { guidePack } from "./guide-pack";
import { z } from "zod";
const percent = z.number().min(0).max(100);
const days = z.number().int().positive();
export const settings = z.object({
  org: z.string().regex(/^[a-z0-9-]+$/),
  notes: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(80),
        body: z.string().trim().min(1).max(6000),
      }),
    )
    .max(50),
  targets: z
    .tuple([days, days, percent, percent, days])
    .refine((t) => t[0] <= t[1])
    .optional(),
});
export type Settings = z.infer<typeof settings>;
export const example: Settings = {
  org: "team",
  notes: [
    {
      title: "Using the workspace",
      body: "Describe the situation without identifying details. Ask a founder to resolve exceptions.",
    },
  ],
  targets: [10, 30, 22, 16, 3],
};

export const member = z.object({
  org: z.string().regex(/^[a-z0-9-]+$/),
  role: z.enum(["founder", "member"]),
  name: z.string().min(1).max(60),
});
export type User = z.infer<typeof member> & { id: string };
export type Note = { id: string; title: string; body: string };
export type Ticket = {
  id: string;
  kind: string;
  author: string;
  body: string;
  status: string;
  response: string;
  created: string;
};
export type Workspace = {
  user: User;
  notes: Note[];
  personalGuides?: Note[];
  imported?: { team: number; personal: number };
  targets?: Settings["targets"];
  tickets: Ticket[];
  demo: boolean;
  ai: boolean;
};
export type Query = (sql: string, args?: unknown[]) => Promise<{ rows: any[] }>;
export async function init(q: Query, config?: Settings) {
  await q(
    "CREATE TABLE IF NOT EXISTS guide(id uuid primary key default gen_random_uuid(),org text not null,title text not null,body text not null,unique(org,title))",
  );
  await q(
    "CREATE TABLE IF NOT EXISTS requests(id uuid primary key default gen_random_uuid(),org text not null,uid text not null,author text not null,kind text not null,body text not null,status text default 'Pending',response text default '',created timestamptz default now(),reviewer text)",
  );
  await q(
    "CREATE TABLE IF NOT EXISTS usage_hour(uid text primary key,period timestamptz, n int)",
  );
  await q("CREATE TABLE IF NOT EXISTS provisioned(org text primary key)");
  await q(
    "ALTER TABLE requests ADD COLUMN IF NOT EXISTS images jsonb NOT NULL DEFAULT '[]', ADD COLUMN IF NOT EXISTS replies jsonb NOT NULL DEFAULT '[]'",
  );
  await q(
    "ALTER TABLE guide ADD COLUMN IF NOT EXISTS images jsonb NOT NULL DEFAULT '[]'",
  );
  await q(
    "CREATE TABLE IF NOT EXISTS personal_guide(id uuid primary key default gen_random_uuid(),org text not null,owner_id text not null,title text not null,body text not null,unique(org,owner_id,title))",
  );
  if (!config?.notes.length) return;
  await q(
    `with fresh as (insert into provisioned values ($2) on conflict do nothing returning org)
 insert into guide(org,title,body) select org,x.title,x.body from fresh cross join jsonb_to_recordset($1::jsonb) as x(title text,body text) on conflict do nothing`,
    [JSON.stringify(config.notes), config.org],
  );
}
const body = z.string().trim().min(1).max(6000);
export const change = z.discriminatedUnion("op", [
  z
    .object({
      op: z.literal("submit"),
      kind: z.enum(["Approval", "Correction"]),
      body: z.string().trim().min(1).max(17100),
    })
    .refine((x) => x.kind === "Correction" || x.body.length <= 6000),
  z.object({
    op: z.literal("resolve"),
    id: z.uuid(),
    status: z.enum(["Approved", "Declined", "Reviewed"]),
    response: body,
  }),
  z.object({
    op: z.literal("save"),
    id: z.uuid().optional(),
    title: body.max(80),
    body,
  }),
  z.object({ op: z.literal("remove"), id: z.uuid() }),
]);
export function store(q: Query, u: User) {
  const admin = u.role === "founder";
  return {
    async quota() {
      return !!(
        await q(
          `insert into usage_hour values ($1,date_trunc('hour',now()),1)
 on conflict(uid) do update set period=excluded.period,n=case when usage_hour.period=excluded.period then usage_hour.n+1 else 1 end
 where usage_hour.period<>excluded.period or usage_hour.n<30 returning n`,
          [u.id],
        )
      ).rows.length;
    },
    async notes() {
      return (
        await q("select id,title,body from guide where org=$1 order by title", [
          u.org,
        ])
      ).rows as Note[];
    },
    async personalGuides() {
      if (!admin) return [];
      return (
        await q(
          "select id,title,body from personal_guide where org=$1 and owner_id=$2 order by title",
          [u.org, u.id],
        )
      ).rows as Note[];
    },
    async importGuides(input: unknown) {
      if (!admin) return null;
      const parsed = guidePack.safeParse(input);
      if (!parsed.success) return null;
      const { team, founderOnly } = parsed.data;
      // One statement makes both sections atomic. Never overwrite local edits.
      const result = await q(
        `with shared_rows as (
        insert into guide(org,title,body)
        select $1,x.title,x.body from jsonb_to_recordset($3::jsonb) as x(title text,body text)
        where not exists(select 1 from guide g where g.org=$1 and lower(trim(g.title))=lower(x.title))
        on conflict do nothing returning id
      ), private_rows as (
        insert into personal_guide(org,owner_id,title,body)
        select $1,$2,x.title,x.body from jsonb_to_recordset($4::jsonb) as x(title text,body text)
        where not exists(select 1 from personal_guide g where g.org=$1 and g.owner_id=$2 and lower(trim(g.title))=lower(x.title))
        on conflict do nothing returning id
      ) select (select count(*) from shared_rows)::int as team,(select count(*) from private_rows)::int as personal`,
        [u.org, u.id, JSON.stringify(team), JSON.stringify(founderOnly)],
      );
      return result.rows[0] as { team: number; personal: number };
    },
    async tickets() {
      return (
        await q(
          "select id,author,kind,body,status,response,created from requests where org=$1 and (uid=$2 or $3) order by (status='Pending') desc,created desc limit 200",
          [u.org, u.id, admin],
        )
      ).rows as Ticket[];
    },
    async attachments(kind: "request" | "guide", id: string) {
      const result =
        kind === "request"
          ? await q(
              "select images,replies from requests where org=$1 and id=$2 and (uid=$3 or $4)",
              [u.org, id, u.id, admin],
            )
          : await q(
              "select images,'[]'::jsonb as replies from guide where org=$1 and id=$2",
              [u.org, id],
            );
      return result.rows[0];
    },
    async write(c: z.infer<typeof change>, images?: string[]) {
      const files = images ? JSON.stringify(images) : null;
      const run = async (s: string, a: unknown[]) =>
        (await q(s + " returning id", [u.org, ...a])).rows.length === 1;
      if (c.op === "submit")
        return run(
          "insert into requests(org,uid,author,kind,body,images) values($1,$2,$3,$4,$5,$6::jsonb)",
          [u.id, u.name, c.kind, c.body, files ?? "[]"],
        );
      if (!admin) return false;
      if (c.op === "resolve")
        return run(
          "update requests set status=$2,response=$3,reviewer=$4,replies=$6::jsonb where org=$1 and id=$5 and status='Pending'",
          [c.status, c.response, u.id, c.id, files ?? "[]"],
        );
      if (c.op === "remove")
        return run("delete from guide where org=$1 and id=$2", [c.id]);
      return c.id
        ? run(
            "update guide set title=$2,body=$3,images=coalesce($5::jsonb,images) where org=$1 and id=$4",
            [c.title, c.body, c.id, files],
          )
        : run(
            "insert into guide(org,title,body,images) values($1,$2,$3,$4::jsonb) on conflict do nothing",
            [c.title, c.body, files ?? "[]"],
          );
    },
  };
}
