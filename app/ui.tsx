"use client";
import { GuideImport } from "./guide-import";
import { ScreenshotBox, Gallery } from "./screenshots";
import { Check } from "./check";
import { AccountMenu } from "./access";
import { useState, useRef, useEffect } from "react";
import {
  AudioLines,
  ArrowUp,
  ArrowUpRight,
  ArrowRight,
  Plus,
  CheckCheck,
  MessagesSquare,
  ChartNoAxesCombined,
  ScanLine,
  BookOpen,
  Inbox,
  Menu,
  X,
  RefreshCw,
  ShieldCheck,
  Copy,
  Trash2,
  PenLine,
  MessageSquarePlus,
  Layers,
  ChevronRight,
  Search,
} from "lucide-react";
import type { Workspace, Note, Ticket } from "../lib/store";
const tabs = [
  "Ask Mike",
  "Screenshots",
  "Campaigns",
  "Reply assistant",
  "Approvals",
  "Knowledge base",
];
const icons = [
  AudioLines,
  ScanLine,
  ChartNoAxesCombined,
  MessagesSquare,
  Inbox,
  BookOpen,
];
const hints = [
  "Ask a question or drop a screenshot here…",
  "What should I look for in these screenshots?",
  "Share the duration, acceptance, replies and leads…",
  "Paste a redacted conversation and your intended outcome…",
];
const starts = [
  "Analyze screenshots from the same campaign. Separate what you see from what you recommend.",
  "After four weeks we have 32% acceptance, 24% replies and no bookings. What should we check?",
  "A prospect said “We already have a provider.” What should I say next?",
];
const cards = [
  "Analyze screenshots",
  "Diagnose a campaign",
  "Draft a LinkedIn reply",
];
type Turn = { q: string; a: string; draft?: string; source?: string };
function Wave() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 620 230"
      preserveAspectRatio="none"
      className="wave"
    >
      {Array.from({ length: 55 }, (_, i) => (
        <path
          key={i}
          fill="none"
          strokeWidth="1"
          stroke={"hsl(" + (175 + i / 2) + " 55% " + (39 + i / 3) + "%)"}
          d={`M0 ${85 + i * 3} C 175 ${200 - i * 3},185 ${-115 + i * 6},360 ${95 + i * 2} S 515 ${145 - i * 4},650 ${48 + i * 2}`}
        />
      ))}
    </svg>
  );
}
export function Desk() {
  const [w, set] = useState<Workspace>(),
    [tab, T] = useState(0),
    [open, O] = useState(false),
    [busy, B] = useState(false),
    [error, E] = useState(""),
    [text, F] = useState(""),
    [pics, P] = useState<string[]>([]),
    [history, H] = useState<Turn[]>([]),
    [filter, S] = useState(""),
    [review, R] = useState<Ticket>(),
    [note, N] = useState<Note>(),
    [form, M] = useState(""),
    [original, setOriginal] = useState<Turn>({ q: "", a: "" }),
    [body, D] = useState(""),
    [title, A] = useState(""),
    [copied, C] = useState(-1);
  const [draftImages, setDraftImages] = useState<string[]>([]);
  const [savedImages, setSavedImages] = useState<{
    images: string[];
    replies: string[];
  }>({ images: [], replies: [] });
  const input = useRef<HTMLTextAreaElement>(null);
  const founder = w?.user.role === "founder";
  async function request(payload: object) {
    const res = await fetch("/api/workspace", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });
    if (res.status === 401) window.location.reload();
    const data = await res.json();
    if (!res.ok) throw Error(data.error);
    return data;
  }
  async function run(action: () => Promise<void>) {
    if (busy) return;
    B(true);
    E("");
    try {
      await action();
    } catch (e) {
      E(e instanceof Error ? e.message : "Please retry.");
    } finally {
      B(false);
    }
  }
  function load() {
    run(async () => set(await request({ op: "load" })));
  }
  useEffect(() => {
    load();
    function preventNavigation(e: DragEvent) {
      if (e.dataTransfer?.types.includes("Files")) e.preventDefault();
    }
    window.addEventListener("dragover", preventNavigation);
    window.addEventListener("drop", preventNavigation);
    return () => {
      window.removeEventListener("dragover", preventNavigation);
      window.removeEventListener("drop", preventNavigation);
    };
  }, []);
  function nav(i: number, prefill = "") {
    if (busy) return;
    T(i);
    O(false);
    E("");
    F(prefill);
    S("");
    P([]);
    H([]);
    C(-1);
    window.scrollTo(0, 0);
    setTimeout(() => input.current?.focus(), 50);
  }
  function modal(name: string, value = "", item?: Ticket, n?: Note) {
    if (busy) return;
    setDraftImages(name === "Edit guide" ? savedImages.images : []);
    if (name === "Guide" || name === "Review") {
      run(async () => {
        const files = await request({
          op: "attachments",
          kind: item ? "request" : "guide",
          id: item?.id || n?.id,
        });
        setSavedImages(files);
        M(name);
      });
    } else M(name);
    D(value);
    R(item);
    N(n);
    A(n?.title || "");
    E("");
  }
  function save(status = "Reviewed") {
    run(async () => {
      const message =
        body.trim() ||
        (draftImages.length
          ? "See attached screenshot" + (draftImages.length > 1 ? "s." : ".")
          : "");
      const change = review
        ? { op: "resolve", id: review.id, status, response: message }
        : form === "Delete guide"
          ? { op: "remove", id: note?.id }
          : form === "Edit guide" || form === "New guide"
            ? { op: "save", id: note?.id || undefined, title, body }
            : {
                op: "submit",
                kind: form,
                body:
                  form === "Correction"
                    ? [
                        "Question",
                        original.q || "[removed]",
                        "",
                        "Original AI answer",
                        original.a || "[removed]",
                        "",
                        "Suggested correction",
                        message,
                      ].join("\n")
                    : message,
              };
      // Do not re-encode saved images when only guide text changes.
      const unchanged =
        form === "Edit guide" && draftImages === savedImages.images;
      set(
        await request({
          ...change,
          images: unchanged ? undefined : draftImages,
        }),
      );
      setDraftImages([]);
      setSavedImages({ images: [], replies: [] });
      M("");
      if (change.op === "submit") T(4);
    });
  }
  function attach(files: File[]) {
    const current = form ? draftImages : pics;
    const update = form ? setDraftImages : P;
    if (!files.length) return;
    run(async () => {
      if (
        files.length + current.length > 3 ||
        files.some(
          (f) =>
            !["image/png", "image/jpeg", "image/webp"].includes(f.type) ||
            f.size > 3000000,
        )
      )
        throw Error("Choose up to three PNG, JPEG or WebP images, 3 MB each.");
      const src = await Promise.all(
        files.map(
          (f) =>
            new Promise<string>((resolve, reject) => {
              const r = new FileReader();
              r.onload = () => resolve(String(r.result));
              r.onerror = reject;
              r.readAsDataURL(f);
            }),
        ),
      );
      await Promise.all(
        src.map(async (url) => {
          const img = new Image();
          img.src = url;
          try {
            await img.decode();
          } catch {
            throw Error(
              "That image could not be read. Try another screenshot.",
            );
          }
          if (img.naturalWidth * img.naturalHeight > 20000000)
            throw Error("Resize this screenshot to under 20 megapixels.");
        }),
      );
      update([...current, ...src]);
    });
  }
  function ask() {
    const q =
      text.trim() ||
      (pics.length
        ? tab === 3
          ? "Draft a reply to the latest incoming message."
          : tab === 2
            ? starts[0]
            : "Read the screenshot. If it shows a conversation, draft a reply to the latest incoming message. Otherwise analyze the visible information."
        : "");
    if (!q) return;
    if (tab === 1 && !pics.length && !history.length) {
      E("Attach a screenshot to start.");
      return;
    }
    run(async () => {
      const result = await request({
        op: "ask",
        question: q,
        mode: tabs[tab],
        images: pics,
        history: history.slice(-4).map(({ q, a }) => ({ q, a })),
      });
      H([
        ...history,
        { q, a: result.answer, draft: result.draft, source: result.source },
      ]);
      F("");
      P([]);
      setTimeout(() => input.current?.scrollIntoView({ block: "end" }), 100);
    });
  }
  if (!w)
    return (
      <div className="gate">
        <strong>FounderOS</strong>
        {error || "Opening workspace…"}
        {error && (
          <>
            <button onClick={load}>Retry</button>
          </>
        )}
      </div>
    );
  const coverage = (
    <p className="text-sm my-2">
      {w.notes.length} guides · Campaign benchmarks{" "}
      {w.targets ? "configured" : "missing"}
      {founder &&
        !w.targets &&
        " — Set TEAM_CONFIG_JSON in Railway to enable campaign benchmarks."}
    </p>
  );
  const pending = w.tickets.filter((t) => t.status === "Pending").length;
  const list = w.notes.filter((n) =>
    (n.title + " " + n.body).toLowerCase().includes(filter.toLowerCase()),
  );
  return (
    <div className="shell">
      {open && (
        <button
          aria-label="Close menu"
          className="shade"
          onClick={() => O(false)}
        />
      )}
      <aside className={open ? "show" : ""}>
        <div className="brand">
          <Layers size={27} />
          FounderOS
        </div>
        <button className="new" onClick={() => nav(0)}>
          <Plus /> New conversation
        </button>
        {tabs.map((t, i) => {
          const Icon = icons[i];
          return (
            <div key={t}>
              {(i === 0 || i === 4) && (
                <small>{i ? "Manage" : "Workspace"}</small>
              )}
              <button
                className={"nav " + (tab === i ? "active" : "")}
                onClick={() => nav(i)}
              >
                <Icon />
                {t}
                {i === 4 && pending > 0 && <b>{pending}</b>}
              </button>
            </div>
          );
        })}
        {!w.demo && <AccountMenu founder={founder} />}
        <div className="account" style={{ marginTop: w.demo ? "auto" : 0 }}>
          <span className="avatar">{w.user.name[0]}</span>
          <div>
            {w.user.name}
            <p>{w.user.role}</p>
          </div>
        </div>
      </aside>
      <main>
        <header>
          <button className="mobile" aria-label="Menu" onClick={() => O(true)}>
            <Menu />
          </button>
          <b className="org">{w.user.org}</b>
          <ChevronRight />
          {tabs[tab]}
          <span className="status">
            <i className={w.ai ? "online" : ""} />
            {w.demo ? "Local demo" : w.ai ? "AI configured" : "AI offline"}
          </span>
          <button aria-label="Refresh" onClick={load}>
            <RefreshCw className={busy ? "animate-spin" : ""} />
          </button>
        </header>
        <section>
          {tab < 4 ? (
            <>
              {history.length === 0 ? (
                <div className="hero">
                  <Wave />
                  <div className="eyebrow">
                    <AudioLines /> {tab ? tabs[tab] : "Ask Mike AI"}
                  </div>
                  <h1>
                    {tab
                      ? cards[tab - 1]
                      : "What’s on your mind, " +
                        w.user.name.split(" ")[0] +
                        "?"}
                  </h1>
                  <p>
                    {
                      [
                        "Get a next step grounded in your team’s playbook.",
                        "Drop up to three redacted screenshots into the box below.",
                        "Compare outreach results with your team’s benchmarks.",
                        "Get a concise, conversational draft for human review.",
                      ][tab]
                    }
                  </p>
                </div>
              ) : (
                history.map((turn, i) => (
                  <article key={i}>
                    <p className="question">{turn.q}</p>
                    <div className="eyebrow">
                      <AudioLines /> Ask Mike AI
                    </div>
                    {turn.draft && <strong>Suggested reply</strong>}
                    <p className="prose">{turn.draft || turn.a}</p>
                    {turn.draft && turn.a.length > turn.draft.length && (
                      <p className="text-sm mb-3">
                        {turn.a.slice(turn.draft.length).trim()}
                      </p>
                    )}
                    {turn.source && (
                      <p className="text-sm mb-3">Source — {turn.source}</p>
                    )}
                    <div className="flex flex-wrap gap-4">
                      <button
                        onClick={async () => {
                          await navigator.clipboard.writeText(
                            turn.draft || turn.a,
                          );
                          C(i);
                        }}
                      >
                        <Copy />
                        {copied === i
                          ? "Copied"
                          : turn.draft
                            ? "Copy reply"
                            : "Copy"}
                      </button>
                      <button
                        onClick={() =>
                          modal("Approval", turn.q + "\n\n" + turn.a)
                        }
                      >
                        <Inbox />
                        Request approval
                      </button>
                      <button
                        onClick={() => {
                          setOriginal(turn);
                          modal("Correction");
                        }}
                      >
                        <PenLine />
                        Suggest correction
                      </button>
                    </div>
                  </article>
                ))
              )}
              <ScreenshotBox
                chat
                images={pics}
                update={P}
                attach={attach}
                error={E}
                busy={busy}
                action={
                  <button
                    className="send"
                    disabled={busy || (!text.trim() && !pics.length)}
                    onClick={ask}
                    aria-label="Send"
                  >
                    <ArrowUp />
                  </button>
                }
              >
                {" "}
                <textarea
                  ref={input}
                  maxLength={4000}
                  disabled={busy}
                  value={text}
                  placeholder={history.length ? "Ask a follow-up…" : hints[tab]}
                  onChange={(e) => F(e.target.value)}
                  onKeyDown={(e) => {
                    if (
                      e.key === "Enter" &&
                      !e.shiftKey &&
                      !e.nativeEvent.isComposing
                    ) {
                      e.preventDefault();
                      ask();
                    }
                  }}
                />
              </ScreenshotBox>
              <p className="notice">
                <ShieldCheck />
                {w.demo
                  ? "Local demo · No AI requests sent. Use Campaigns to check benchmarks."
                  : "Redact names and sensitive details. AI inputs go to OpenAI. Images apply to one turn."}
              </p>
              {tab === 2 && w.targets && <Check targets={w.targets} />}
              {!history.length && (
                <>
                  <h2>Quick actions</h2>
                  <div className="cards">
                    {cards.map((v, i) => {
                      const Icon = icons[i + 1];
                      return (
                        <button key={v} onClick={() => nav(i + 1, starts[i])}>
                          <span>
                            <Icon />
                          </span>
                          <ArrowUpRight />
                          {v}
                        </button>
                      );
                    })}
                  </div>
                  <div className="row">
                    <h2>Team playbook</h2>
                    <button onClick={() => nav(5)}>
                      View all <ArrowRight />
                    </button>
                  </div>
                  {coverage}
                  {w.notes.slice(0, 3).map((n) => (
                    <button
                      key={n.id}
                      className="line"
                      onClick={() => modal("Guide", n.body, undefined, n)}
                    >
                      <BookOpen />
                      {n.title}
                      <ChevronRight />
                    </button>
                  ))}
                </>
              )}
            </>
          ) : (
            <>
              <div className="row">
                <h1>{tabs[tab]}</h1>
                {tab === 4 ? (
                  <button className="primary" onClick={() => modal("Approval")}>
                    <MessageSquarePlus />
                    New request
                  </button>
                ) : (
                  founder && (
                    <button
                      className="primary"
                      onClick={() => modal("New guide")}
                    >
                      <Plus />
                      New guide
                    </button>
                  )
                )}
              </div>
              {tab === 4 ? (
                <>
                  <p>
                    {founder
                      ? "Review team decisions and corrections."
                      : "Your requests and responses."}{" "}
                    {pending} pending · Latest 200
                  </p>
                  {!w.tickets.length && (
                    <article>
                      <CheckCheck />
                      No requests yet.
                    </article>
                  )}
                  {w.tickets.map((t) => (
                    <button
                      className="ticket"
                      key={t.id}
                      onClick={() => modal("Review", "", t)}
                    >
                      <div className="row">
                        <strong>
                          {t.kind} · {t.author}
                        </strong>
                        <b>{t.status}</b>
                      </div>
                      <p>{t.body.slice(0, 160)}</p>
                    </button>
                  ))}
                </>
              ) : (
                <>
                  {coverage}
                  {founder && (
                    <GuideImport
                      workspace={w}
                      busy={busy}
                      save={async (pack) => {
                        const result = await request({
                          op: "importGuides",
                          pack,
                        });
                        set(result);
                        S("");
                        return result.imported;
                      }}
                    />
                  )}
                  <label className="search">
                    <Search />
                    <input
                      placeholder="Search guides"
                      value={filter}
                      onChange={(e) => S(e.target.value)}
                    />
                  </label>
                  {founder && !!w.personalGuides?.length && (
                    <details className="my-4 rounded-xl border border-slate-200 p-4">
                      <summary className="cursor-pointer font-semibold">
                        Only you · {w.personalGuides.length} private guides
                      </summary>
                      <p className="text-sm my-2">
                        Excluded from team access and Ask Mike.
                      </p>
                      {w.personalGuides
                        .filter((n) =>
                          (n.title + " " + n.body)
                            .toLowerCase()
                            .includes(filter.toLowerCase()),
                        )
                        .map((n) => (
                          <details className="my-3" key={n.id}>
                            <summary className="cursor-pointer">
                              {n.title}
                            </summary>
                            <p className="prose">{n.body}</p>
                          </details>
                        ))}
                    </details>
                  )}
                  {!list.length && <p>No matching team guides.</p>}
                  {list.map((n) => (
                    <button
                      className="line"
                      key={n.id}
                      onClick={() => modal("Guide", n.body, undefined, n)}
                    >
                      <BookOpen />
                      {n.title}
                      <ChevronRight />
                    </button>
                  ))}
                </>
              )}
            </>
          )}
          {error && !form && <p role="alert">{error}</p>}
        </section>
      </main>
      {form && (
        <div className="overlay">
          <div role="dialog" aria-modal="true" className="dialog">
            <div className="row">
              <h2>{form === "Guide" ? title : form}</h2>
              <button
                disabled={busy}
                aria-label="Close"
                onClick={() => modal("")}
              >
                <X />
              </button>
            </div>
            {review && (
              <>
                <strong>
                  {review.author} · {review.kind} · {review.status}
                </strong>
                <p className="prose">{review.body}</p>
                <Gallery images={savedImages.images} />
                {review.response && (
                  <p className="prose">Founder response — {review.response}</p>
                )}
                <Gallery images={savedImages.replies} />
                {founder &&
                  review.kind === "Correction" &&
                  review.status === "Reviewed" &&
                  review.response && (
                    <button
                      onClick={() => {
                        modal("New guide", review.response);
                        A("Approved example · ");
                      }}
                    >
                      <Plus />
                      Create team guide from response
                    </button>
                  )}
              </>
            )}
            {form === "Guide" ? (
              <>
                <p className="prose">{body}</p>
                <Gallery images={savedImages.images} />
                {founder && (
                  <button
                    onClick={() => modal("Edit guide", body, undefined, note)}
                  >
                    <PenLine />
                    Edit guide
                  </button>
                )}
              </>
            ) : form === "Delete guide" ? (
              <button className="primary" onClick={() => save()}>
                Permanently delete {title}
              </button>
            ) : (
              (!review || (founder && review.status === "Pending")) && (
                <>
                  {form === "New guide" && (
                    <label>
                      Load a guide for review (.txt or .md)
                      <input
                        type="file"
                        accept=".txt,.md"
                        disabled={busy}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = "";
                          if (!file) return;
                          run(async () => {
                            if (
                              file.size > 24000 ||
                              !/[.](txt|md)$/i.test(file.name)
                            )
                              throw Error(
                                "Choose a short text or Markdown guide.",
                              );
                            const content = (await file.text()).trim();
                            if (
                              !content ||
                              content.length > 6000 ||
                              content.includes("\0")
                            )
                              throw Error(
                                "Choose a guide with 1 to 6,000 characters.",
                              );
                            if (
                              body.trim() &&
                              !window.confirm(
                                "Replace the current draft with this file?",
                              )
                            )
                              return;
                            A(file.name.replace(/\.[^.]+$/, "").slice(0, 80));
                            D(content);
                          });
                        }}
                      />
                    </label>
                  )}
                  {form.includes("guide") && (
                    <input
                      maxLength={80}
                      placeholder="Guide title"
                      value={title}
                      onChange={(e) => A(e.target.value)}
                    />
                  )}
                  <p>
                    {form.includes("guide")
                      ? "Saving shares the title and text with your team and Ask Mike. Include the situation and preferred answer. Remove private details first."
                      : review
                        ? "The requester and founders can see your response. Reopen a reviewed correction to create a team guide."
                        : "Shared with the founder. Remove identifying details."}
                  </p>
                  <p className="text-xs mt-1">
                    Redact private details. Attached screenshots are saved with
                    this record.
                  </p>
                  {form === "Correction" && (
                    <>
                      <label>
                        Question
                        <textarea
                          maxLength={4000}
                          value={original.q}
                          onChange={(e) =>
                            setOriginal({ ...original, q: e.target.value })
                          }
                        />
                      </label>
                      <label>
                        Original AI answer
                        <textarea
                          maxLength={7000}
                          value={original.a}
                          onChange={(e) =>
                            setOriginal({ ...original, a: e.target.value })
                          }
                        />
                      </label>
                      <strong>Your correction</strong>
                    </>
                  )}
                  <ScreenshotBox
                    images={draftImages}
                    update={setDraftImages}
                    busy={busy}
                    attach={attach}
                    error={E}
                  >
                    <textarea
                      disabled={busy}
                      maxLength={6000}
                      value={body}
                      placeholder={
                        form === "Correction"
                          ? "What should the answer have been?"
                          : "Describe the decision or proposed change…"
                      }
                      onChange={(e) => D(e.target.value)}
                    />
                  </ScreenshotBox>
                  <div className="flex gap-3">
                    {form === "Edit guide" && (
                      <button
                        onClick={() =>
                          modal("Delete guide", body, undefined, note)
                        }
                      >
                        <Trash2 />
                        Delete
                      </button>
                    )}
                    {review?.kind === "Approval" ? (
                      ["Approved", "Declined"].map((s) => (
                        <button
                          className="primary"
                          key={s}
                          disabled={
                            busy ||
                            (!body.trim() &&
                              (!draftImages.length || form.includes("guide")))
                          }
                          onClick={() => save(s)}
                        >
                          {s === "Approved" ? "Approve" : "Decline"}
                        </button>
                      ))
                    ) : (
                      <button
                        disabled={
                          busy ||
                          (!body.trim() &&
                            (!draftImages.length || form.includes("guide")))
                        }
                        className="primary"
                        onClick={() => save()}
                      >
                        {review
                          ? "Mark reviewed"
                          : form.includes("guide")
                            ? "Save guide"
                            : "Submit"}
                      </button>
                    )}
                  </div>
                </>
              )
            )}
            {error && <p role="alert">{error}</p>}
          </div>
        </div>
      )}
    </div>
  );
}
