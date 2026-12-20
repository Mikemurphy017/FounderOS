"use client";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Layers, LogOut, Settings2, X, ArrowRight } from "lucide-react";
async function call(op: string, values: Record<string, string> = {}) {
  const r = await fetch("/api/workspace", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...values, auth: true, op }),
  });
  const json = await r.json();
  if (!r.ok) throw Error(json.error);
  return json;
}
const values = (e: FormEvent<HTMLFormElement>) =>
  Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
const message = (e: unknown) =>
  e instanceof Error ? e.message : "Please try again.";
function Password({ current = false }: { current?: boolean }) {
  return (
    <label>
      {current ? "Current password" : "New password"}
      <input
        required
        name={current ? "current" : "password"}
        type="password"
        autoComplete={current ? "current-password" : "new-password"}
        minLength={14}
        maxLength={256}
        placeholder="At least 14 characters"
      />
    </label>
  );
}
export function Access({ children }: { children: ReactNode }) {
  const [mode, modeTo] = useState("loading"),
    [error, E] = useState(""),
    [busy, B] = useState(false);
  useEffect(() => {
    call("status")
      .then((x) =>
        modeTo(
          x.user
            ? "inside"
            : x.configured
              ? "login"
              : x.ready
                ? "setup"
                : "locked",
        ),
      )
      .catch((e) => E(message(e)));
  }, []);
  if (mode === "inside") return children;
  const login = mode === "login",
    setup = mode === "setup";
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    E("");
    B(true);
    try {
      await call(mode, values(e));
      modeTo("inside");
    } catch (err) {
      E(message(err));
    } finally {
      B(false);
    }
  }
  return (
    <main className="entry">
      <div className="signin">
        <div className="brand">
          <Layers />
          FounderOS
        </div>
        {mode === "loading" ? (
          <p>{error ? "Unable to connect." : "Connecting…"}</p>
        ) : mode === "locked" ? (
          <>
            <h1>Private workspace</h1>
            <p>
              Founder setup is waiting for the one-time code to be configured in
              Railway.
            </p>
          </>
        ) : (
          <form key={mode} onSubmit={submit}>
            <h1>
              {login
                ? "Welcome back"
                : setup
                  ? "Create founder account"
                  : "Join your team"}
            </h1>
            <p>
              {login
                ? "Sign in to your decision workspace."
                : setup
                  ? "Use the private setup code you saved in Railway."
                  : "Use the email address and code from your invitation."}
            </p>
            {!login && (
              <label>
                Name
                <input
                  name="name"
                  autoComplete="name"
                  required
                  maxLength={60}
                />
              </label>
            )}
            <label>
              Email
              <input
                type="email"
                name="email"
                required
                autoComplete="username"
              />
            </label>
            {login ? (
              <label>
                Password
                <input
                  name="password"
                  type="password"
                  required
                  autoComplete="current-password"
                />
              </label>
            ) : (
              <>
                <Password />
                <label>
                  {setup ? "Founder setup code" : "Invitation code"}
                  <input
                    type="password"
                    name="code"
                    autoComplete="one-time-code"
                    required
                  />
                </label>
              </>
            )}
            <button className="primary" disabled={busy}>
              {login
                ? "Sign in"
                : setup
                  ? "Create founder account"
                  : "Join workspace"}
              <ArrowRight />
            </button>
            {!setup && (
              <button
                type="button"
                onClick={() => {
                  modeTo(login ? "join" : "login");
                  E("");
                }}
              >
                {login ? "I have an invitation" : "Back to sign in"}
              </button>
            )}
          </form>
        )}
        {error && <p role="alert">{error}</p>}
      </div>
    </main>
  );
}
type Employee = {
  email: string;
  name: string | null;
  id: string;
  state: string;
};
export function AccountMenu({ founder }: { founder: boolean }) {
  const [open, O] = useState(false),
    [members, M] = useState<Employee[]>([]),
    [code, C] = useState(""),
    [error, E] = useState(""),
    [busy, B] = useState(false),
    [info, I] = useState("");
  async function run(op: string, payload: Record<string, string> = {}) {
    B(true);
    E("");
    I("");
    C("");
    try {
      const out = await call(op, payload);
      if (op === "logout") {
        location.reload();
        return;
      }
      if (op === "password") I("Password changed.");
      if (op === "invite") C(out.invitation);
      if (founder) M((op === "list" ? out : await call("list")).members);
    } catch (e) {
      E(message(e));
      O(true);
    } finally {
      B(false);
    }
  }
  return (
    <div style={{ marginTop: "auto" }}>
      <button
        className="nav"
        onClick={() => {
          O(true);
          if (founder) run("list");
        }}
      >
        <Settings2 />
        {founder ? "Team & security" : "Security"}
      </button>
      <button className="nav" onClick={() => run("logout")}>
        <LogOut />
        Sign out
      </button>
      {open && (
        <div className="overlay accountOverlay">
          <div className="dialog" role="dialog" aria-modal="true">
            <div className="row">
              <h2>{founder ? "Team & security" : "Security"}</h2>
              <button
                aria-label="Close"
                disabled={busy}
                onClick={() => {
                  C("");
                  E("");
                  I("");
                  O(false);
                }}
              >
                <X />
              </button>
            </div>
            {founder && (
              <>
                <p>
                  Invite a member. Send their one-time code privately to the
                  address below. It expires in 48 hours. No email is sent
                  automatically.
                </p>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    run("invite", values(e));
                  }}
                >
                  <input
                    required
                    name="email"
                    type="email"
                    placeholder="Employee email"
                  />
                  <button disabled={busy} className="primary">
                    Create invitation
                  </button>
                </form>
                {code && (
                  <div className="invite">
                    <p>Copy this code now. It won’t be shown again.</p>
                    <code>{code}</code>
                    <button
                      onClick={() =>
                        navigator.clipboard
                          .writeText(code)
                          .then(() => I("Code copied."))
                          .catch(() => E("Select and copy the code manually."))
                      }
                    >
                      Copy code
                    </button>
                  </div>
                )}
                {members.map((m) => (
                  <div className="row employee" key={m.id}>
                    <div>
                      {m.name || m.email}
                      <p>
                        {m.name ? m.email + " · " : ""}
                        {m.state}
                      </p>
                    </div>
                    {m.state !== "Revoked" && (
                      <button
                        disabled={busy}
                        onClick={() => {
                          if (
                            confirm(
                              "Revoke access and cancel any invitation for " +
                                m.email +
                                "?",
                            )
                          )
                            run("revoke", { id: m.id });
                        }}
                      >
                        Revoke
                      </button>
                    )}
                  </div>
                ))}
              </>
            )}
            <details className="check mt-4">
              <summary>Change password</summary>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  run("password", values(e));
                  e.currentTarget.reset();
                }}
              >
                <Password current />
                <Password />
                <button className="primary" disabled={busy}>
                  Update password
                </button>
              </form>
            </details>
            {info && <p role="status">{info}</p>}
            {error && <p role="alert">{error}</p>}
          </div>
        </div>
      )}
    </div>
  );
}
