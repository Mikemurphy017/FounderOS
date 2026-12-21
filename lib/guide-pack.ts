import { z } from "zod";
const field = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((s) => !s.includes("\0"));
const section = z
  .array(z.strictObject({ title: field(80), body: field(6000) }))
  .max(100);
export const guidePack = z
  .strictObject({
    format: z.literal("FounderOS-guides-v1"),
    team: section,
    founderOnly: section,
  })
  .refine((p) => {
    const entries = [...p.team, ...p.founderOnly];
    return (
      entries.length > 0 &&
      new Set(entries.map((g) => g.title.toLowerCase())).size === entries.length
    );
  });
export type GuidePack = z.infer<typeof guidePack>;
