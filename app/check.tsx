import { useState } from "react";
import { diagnose } from "../lib/diagnose";
export function Check({ targets }: { targets: number[] }) {
  const [result, set] = useState("");
  return (
    <details className="check">
      <summary>Check launch benchmarks without AI</summary>
      <p>
        Use one campaign and the same group of prospects. Leads agreed to meet.
        Targets for days {targets[0]}–{targets[1]} are {targets[2]}% acceptance,{" "}
        {targets[3]}% replies and at least {targets[4]} leads.
      </p>
      <form
        onChange={() => set("")}
        onSubmit={(e) => {
          e.preventDefault();
          const [days, acceptance, replies, leads, booked] = Array.from(
            new FormData(e.currentTarget).values(),
            Number,
          );
          try {
            set(diagnose(days, acceptance, replies, leads, booked, targets));
          } catch (e) {
            set((e as Error).message);
          }
        }}
      >
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 my-4">
          {["Days live", "Acceptance %", "Replies %", "Leads", "Booked"].map(
            (s, i) => (
              <label key={s}>
                {s}
                <input
                  type="number"
                  name={s}
                  min={i === 0 ? 1 : 0}
                  max={i === 1 || i === 2 ? 100 : undefined}
                  step={i === 1 || i === 2 ? "any" : 1}
                  required
                />
              </label>
            ),
          )}
        </div>
        <button className="primary">Check results</button>
      </form>
      {result && (
        <p className="mt-3" aria-live="polite">
          {result}
        </p>
      )}
    </details>
  );
}
