import type { Note } from "./store";

// Keep the whole small playbook. For larger libraries rank only guides already
// scoped to this workspace. Examples never become instructions or policy.
export function reference(notes: Note[], question: string, mode: string) {
  const words = (s: string) =>
    new Set(s.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []);
  const query = words(question);
  const ordered = notes
    .map(({ title, body }) => {
      const headings = words(title),
        terms = words(body);
      let score = 0;
      for (const w of query)
        if (headings.has(w)) score += 5;
        else if (terms.has(w)) score++;
      if (
        mode === "Reply assistant" &&
        /repl|messag|tone|tonality/i.test(title)
      )
        score += 10;
      if (/opt.out|escalat|refusal|restrictions/i.test(body)) score += 15;
      return { title, body, score };
    })
    .sort((a, b) => b.score - a.score);
  let left = 68000;
  const selected = [];
  for (const { title, body } of ordered) {
    const entry = { title, body };
    const size = JSON.stringify(entry).length + 1;
    if (size > left) continue;
    selected.push(entry);
    left -= size;
  }
  return selected;
}
