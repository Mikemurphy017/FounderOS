"use client";
import { useState } from "react";
import { guidePack, type GuidePack } from "../lib/guide-pack";
import type { Workspace } from "../lib/store";
import { Upload } from "lucide-react";
export function GuideImport({
  workspace,
  busy,
  save,
}: {
  workspace: Workspace;
  busy: boolean;
  save: (pack: GuidePack) => Promise<{ team: number; personal: number }>;
}) {
  const [pack, setPack] = useState<GuidePack>();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  return (
    <div className="my-4">
      <label className="inline-flex items-center gap-2 cursor-pointer font-semibold text-teal-800 focus-within:underline">
        <Upload size={18} />
        Import guides
        <input
          className="sr-only"
          type="file"
          accept=".json"
          aria-label="Import guides"
          disabled={busy || pending}
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            setPending(true);
            setPack(undefined);
            setMessage("");
            try {
              if (file.size > 1900000) throw Error();
              setPack(guidePack.parse(JSON.parse(await file.text())));
            } catch {
              setMessage(
                "Choose a FounderOS guide pack with unique titles and up to 6,000 characters per guide. Nothing was saved.",
              );
            } finally {
              setPending(false);
            }
          }}
        />
      </label>
      {pack && (
        <article>
          <h2>Review guide import</h2>
          <p>
            Existing titles will be skipped. Team guides are available to Ask
            Mike and everyone in this workspace. Private guides stay with your
            account and are excluded from AI answers.
          </p>
          {(["team", "founderOnly"] as const).map((k) => (
            <div className="my-4" key={k}>
              <strong>
                {k === "team" ? "Team" : "Only you"} · {pack[k].length}
              </strong>
              {pack[k].map((g) => (
                <details className="my-2" key={g.title}>
                  <summary className="cursor-pointer">
                    {g.title}
                    {(k === "team"
                      ? workspace.notes
                      : workspace.personalGuides
                    )?.some(
                      (n) =>
                        n.title.trim().toLowerCase() === g.title.toLowerCase(),
                    )
                      ? " (skip)"
                      : ""}
                  </summary>
                  <p className="prose">{g.body}</p>
                </details>
              ))}
            </div>
          ))}
          <div className="flex flex-wrap gap-4">
            <button
              className="primary"
              disabled={pending || busy}
              onClick={async () => {
                setPending(true);
                try {
                  const { team, personal } = await save(pack);
                  setMessage(
                    `Added ${team} team guides and ${personal} private guides. Skipped ${pack.team.length + pack.founderOnly.length - team - personal} existing titles.`,
                  );
                  setPack(undefined);
                } catch {
                  setMessage(
                    "Unable to confirm import. Refresh to check saved guides before retrying.",
                  );
                } finally {
                  setPending(false);
                }
              }}
            >
              Import new guides
            </button>
            <button disabled={pending} onClick={() => setPack(undefined)}>
              Cancel
            </button>
          </div>
        </article>
      )}
      {message && <p role="status">{message}</p>}
    </div>
  );
}
