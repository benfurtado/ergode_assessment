import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  GripVertical,
  LifeBuoy,
  ListTree,
  Lock,
  MousePointer2,
  Sparkles,
} from 'lucide-react';

function CursorHint({ label, mode = 'nudge' }) {
  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none inline-flex items-center gap-1 rounded-full border border-[#c9a55c]/70 bg-[#1a1812]/95 px-2 py-0.5 text-[10px] font-semibold text-[#e6c47a] shadow-lg ${
        mode === 'drag' ? 'guide-cursor-drag' : 'guide-cursor-nudge'
      }`}
    >
      <MousePointer2 className="h-3 w-3 fill-[#c9a55c] text-[#c9a55c]" />
      {label}
    </span>
  );
}

const DEMO_COLUMNS = [
  { id: 'Open', badge: 'bg-[#1c2b3a] text-[#6cb4ee] border-[#263d54]' },
  { id: 'In Progress', badge: 'bg-[#362b19] text-[#eab354] border-[#4d3c20]' },
  { id: 'Resolved', badge: 'bg-[#1a3126] text-[#52c78a] border-[#254736]' },
];

function InteractiveBoardDemo() {
  const [cards, setCards] = useState([
    { id: 1042, title: 'Duplicate charge on October invoice', category: 'Billing', status: 'Open' },
    { id: 1045, title: 'API webhook returning 502 error', category: 'Technical', status: 'In Progress' },
  ]);
  const [lastMove, setLastMove] = useState('Drag a ticket into another column to try it live.');
  const [hasInteracted, setHasInteracted] = useState(false);
  const [dragState, setDragState] = useState(null);
  const [overCol, setOverCol] = useState(null);
  const startRef = useRef(null);

  useEffect(() => {
    function colAt(x, y) {
      if (typeof document.elementsFromPoint !== 'function') return null;
      for (const el of document.elementsFromPoint(x, y)) {
        const hit = el.closest?.('[data-demo-col]');
        if (hit) return hit.getAttribute('data-demo-col');
      }
      return null;
    }

    function onMove(e) {
      const s = startRef.current;
      if (!s) return;
      if (!s.dragging && Math.hypot(e.clientX - s.x0, e.clientY - s.y0) < 5) return;
      s.dragging = true;
      setDragState({ card: s.card, x: e.clientX - s.ox, y: e.clientY - s.oy, w: s.w });
      setOverCol(colAt(e.clientX, e.clientY));
    }

    function onUp(e) {
      const s = startRef.current;
      if (!s) return;
      startRef.current = null;
      if (s.dragging) {
        const target = colAt(e.clientX, e.clientY);
        if (target && target !== s.card.status) {
          setCards((prev) =>
            prev.map((c) => (c.id === s.card.id ? { ...c, status: target } : c))
          );
          setHasInteracted(true);
          setLastMove(`Ticket #${s.card.id} moved from ${s.card.status} to ${target} — logged in history.`);
        }
      }
      setDragState(null);
      setOverCol(null);
    }

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, []);

  return (
    <div className="rounded-xl border border-[#282d2a] bg-[#0f1110] p-4 shadow-2xl">
      <div className="grid gap-3 sm:grid-cols-3">
        {DEMO_COLUMNS.map((col) => {
          const colCards = cards.filter((c) => c.status === col.id);
          return (
            <div
              key={col.id}
              data-demo-col={col.id}
              className={`min-h-[155px] rounded-lg border p-2.5 transition ${
                overCol === col.id
                  ? 'border-[#c9a55c] bg-[#1a1d1b] ring-1 ring-[#c9a55c]'
                  : 'border-[#252a27] bg-[#161917]'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className={`rounded border px-2 py-0.5 text-xs font-medium ${col.badge}`}>
                  {col.id}
                </span>
                <span className="text-xs text-[#7d7a72]">{colCards.length}</span>
              </div>

              <div className="mt-2.5 space-y-2">
                {colCards.length === 0 ? (
                  <div className="rounded border border-dashed border-[#2d332f] py-5 text-center text-xs text-[#6f6c65]">
                    Drop here
                  </div>
                ) : (
                  colCards.map((c) => (
                    <div
                      key={c.id}
                      draggable={false}
                      onDragStart={(e) => e.preventDefault()}
                      onPointerDown={(e) => {
                        if (e.button !== 0) return;
                        e.preventDefault();
                        const r = e.currentTarget.getBoundingClientRect();
                        startRef.current = {
                          card: c,
                          x0: e.clientX,
                          y0: e.clientY,
                          ox: e.clientX - r.left,
                          oy: e.clientY - r.top,
                          w: r.width,
                          dragging: false,
                        };
                      }}
                      className={`relative touch-none select-none cursor-grab rounded-md border border-[#303632] bg-[#1e2220] p-2.5 transition hover:border-[#4b544e] active:cursor-grabbing ${
                        dragState?.card.id === c.id ? 'opacity-30' : ''
                      }`}
                    >
                      {!hasInteracted && c.id === 1042 && (
                        <div className="absolute -bottom-2.5 right-2 z-10">
                          <CursorHint label="Drag me" mode="drag" />
                        </div>
                      )}
                      <div className="flex items-center justify-between text-[11px] text-[#8a877f]">
                        <span>#{c.id}</span>
                        <GripVertical className="h-3.5 w-3.5 text-[#6f6c65]" aria-hidden="true" />
                      </div>
                      <div className="mt-1 text-xs font-medium leading-snug text-[#f2f0ea]">
                        {c.title}
                      </div>
                      <div className="mt-2 text-[11px] text-[#a7a49c]">{c.category}</div>
                    </div>
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-3 flex items-center justify-between border-t border-[#222623] pt-2.5 text-xs text-[#c9a55c]">
        <span>{lastMove}</span>
      </div>

      {dragState && (
        <div
          style={{
            position: 'fixed',
            left: dragState.x,
            top: dragState.y,
            width: dragState.w,
            pointerEvents: 'none',
            zIndex: 60,
          }}
          className="rounded-md border border-[#c9a55c] bg-[#242926] p-2.5 shadow-2xl"
        >
          <div className="text-[11px] text-[#9c9990]">#{dragState.card.id}</div>
          <div className="mt-1 text-xs font-medium text-white">{dragState.card.title}</div>
        </div>
      )}
    </div>
  );
}

const DEMO_TREE = {
  1042: {
    id: 1042,
    subject: 'Duplicate charge on October invoice',
    status: 'In Progress',
    description: 'Customer reported two $49.00 charges within two minutes.',
    history: ['Samira Patel changed status from Open to In Progress · 10:02 AM'],
    children: [1043, 1044],
  },
  1043: {
    id: 1043,
    subject: 'Verify Stripe webhook retry logs',
    status: 'Resolved',
    description: 'Confirmed webhook retry created a second payment intent after a gateway timeout.',
    history: ['Samira Patel marked sub-task Resolved · 11:00 AM'],
    children: [1046],
  },
  1044: {
    id: 1044,
    subject: 'Issue $49.00 refund for #INV-1043',
    status: 'In Progress',
    description: 'Process full refund for duplicate invoice #INV-1043 and notify customer.',
    history: ['Samira Patel assigned to Billing Ops · 11:10 AM'],
    children: [],
  },
  1046: {
    id: 1046,
    subject: 'Add idempotency key check to billing webhook',
    status: 'Open',
    description: 'Prevent duplicate charges if a payment provider retries the same event.',
    history: ['Marcus Chen created follow-up sub-task · 11:15 AM'],
    children: [],
  },
};

function InteractiveSubtaskDemo() {
  const [stack, setStack] = useState([1042]);
  const [hasInteracted, setHasInteracted] = useState(false);
  const current = DEMO_TREE[stack[stack.length - 1]];

  function openChild(id) {
    setHasInteracted(true);
    setStack((prev) => [...prev, id]);
  }

  return (
    <div className="overflow-hidden rounded-xl border border-[#282d2a] bg-[#0f1110] shadow-2xl">
      {/* Breadcrumb bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto border-b border-[#222623] bg-[#161917] px-4 py-2.5 text-xs">
        {stack.length > 1 && (
          <button
            type="button"
            onClick={() => setStack((s) => s.slice(0, -1))}
            className="mr-1 inline-flex shrink-0 items-center gap-1 rounded border border-[#323834] bg-[#1e2220] px-2 py-0.5 font-medium text-[#f2f0ea] hover:border-[#c9a55c]"
          >
            <ArrowLeft className="h-3 w-3" aria-hidden="true" /> Back
          </button>
        )}
        {stack.map((id, idx) => {
          const item = DEMO_TREE[id];
          const isLast = idx === stack.length - 1;
          return (
            <React.Fragment key={`${id}-${idx}`}>
              {idx > 0 && <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#666]" />}
              <button
                type="button"
                onClick={() => setStack((s) => s.slice(0, idx + 1))}
                className={`max-w-[180px] truncate rounded px-1.5 py-0.5 ${
                  isLast ? 'font-semibold text-white' : 'text-[#9c9990] hover:text-white'
                }`}
              >
                #{item.id} {item.subject}
              </button>
            </React.Fragment>
          );
        })}
      </div>

      {/* Modal Body */}
      <div className="space-y-4 p-5">
        <div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-[#8a877f]">Ticket #{current.id}</span>
            <span className="rounded border border-[#4d3c20] bg-[#332716] px-2 py-0.5 text-[11px] font-medium text-[#eab354]">
              {current.status}
            </span>
          </div>
          <h3 className="mt-1.5 font-serif text-lg font-normal text-white">{current.subject}</h3>
          <p className="mt-1.5 text-xs leading-relaxed text-[#b8b4aa]">{current.description}</p>
        </div>

        <div className="border-t border-[#222623] pt-3.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#d6d3cb]">
            <ListTree className="h-3.5 w-3.5 text-[#c9a55c]" aria-hidden="true" />
            Sub-tasks ({current.children.length})
          </div>
          <div className="mt-2 space-y-2">
            {current.children.length === 0 ? (
              <p className="text-xs text-[#7d7a72]">No further sub-tasks — click Back above to return.</p>
            ) : (
              current.children.map((cid, idx) => {
                const child = DEMO_TREE[cid];
                return (
                  <button
                    key={cid}
                    type="button"
                    onClick={() => openChild(cid)}
                    className="relative flex w-full items-center justify-between gap-2 rounded-lg border border-[#2a302c] bg-[#161917] px-3 py-2 text-left text-xs transition hover:border-[#c9a55c]/70 hover:bg-[#1c201e]"
                  >
                    <span className="truncate font-medium text-[#f2f0ea]">
                      <span className="mr-1.5 text-[#7d7a72]">#{child.id}</span>
                      {child.subject}
                    </span>
                    <span className="flex shrink-0 items-center gap-1.5 text-[#9c9990]">
                      {!hasInteracted && idx === 0 && <CursorHint label="Click to open" />}
                      <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        <div className="border-t border-[#222623] pt-3 text-[11px] text-[#8f8c84]">
          {current.history[0]}
        </div>
      </div>
    </div>
  );
}

function InteractiveAiDemo() {
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [hasInteracted, setHasInteracted] = useState(false);
  const [draft, setDraft] = useState('');
  const [isAiDraft, setIsAiDraft] = useState(false);
  const [isInternal, setIsInternal] = useState(false);
  const [posted, setPosted] = useState([
    {
      id: 1,
      author: 'Samira Patel',
      internal: true,
      text: 'Internal check: Stripe webhook retried after timeout — duplicate confirmed.',
    },
  ]);

  function handleDraft() {
    setHasInteracted(true);
    setIsInternal(false);
    setDraft(
      'Hi Alex,\n\nWe confirmed the duplicate $49.00 charge on invoice #INV-1043 and initiated a full refund back to your card. It will appear within 3–5 business days.\n\nBest regards,\nSupport Team'
    );
    setIsAiDraft(true);
  }

  function handlePost(e) {
    e.preventDefault();
    if (!draft.trim()) return;
    setPosted((prev) => [
      ...prev,
      { id: Date.now(), author: 'Samira Patel', internal: isInternal, text: draft.trim() },
    ]);
    setDraft('');
    setIsAiDraft(false);
  }

  return (
    <div className="rounded-xl border border-[#282d2a] bg-[#0f1110] p-5 shadow-2xl">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#222623] pb-3.5">
        <span className="text-xs font-medium text-[#9c9990]">Ticket #1042 · Billing</span>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => { setHasInteracted(true); setSummaryOpen((v) => !v); }}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#7c3aed] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#6d28d9]"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            {summaryOpen ? 'Hide summary' : 'AI Summarize'}
          </button>
          <button
            type="button"
            onClick={handleDraft}
            className="relative inline-flex items-center gap-1.5 rounded-md border border-[#323834] bg-[#181b19] px-3 py-1.5 text-xs font-medium text-[#e6e3dc] transition hover:border-[#c9a55c]"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#c9a55c]" aria-hidden="true" />
            AI Suggest Reply
            {!hasInteracted && (
              <span className="absolute -bottom-5 right-0 z-10">
                <CursorHint label="Click to try AI" />
              </span>
            )}
          </button>
        </div>
      </div>

      {summaryOpen && (
        <div className="mt-3.5 rounded-lg border border-[#3f2e54] bg-[#241b30] p-3 text-xs leading-relaxed text-[#e6dff2]">
          <div className="font-semibold text-[#c9a55c]">AI Summary — Suggestion</div>
          <p className="mt-1">
            • Duplicate $49.00 Pro charge (#INV-1042 / #INV-1043).<br />
            • Cause verified via webhook retry logs; refund ready to issue.
          </p>
        </div>
      )}

      <div className="mt-3.5 space-y-2">
        {posted.map((m) => (
          <div
            key={m.id}
            className={`rounded-lg border p-3 text-xs leading-relaxed ${
              m.internal
                ? 'border-[#4d3c20] bg-[#2a2216] text-[#f0d8a8]'
                : 'border-[#263d54] bg-[#17222e] text-[#dce8f5]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-white">{m.author}</span>
              {m.internal ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#eab354]">
                  <Lock className="h-3 w-3" aria-hidden="true" /> Internal Note (Agents Only)
                </span>
              ) : (
                <span className="text-[11px] text-[#6cb4ee]">Customer-Visible Reply</span>
              )}
            </div>
            <p className="mt-1.5 whitespace-pre-wrap">{m.text}</p>
          </div>
        ))}
      </div>

      <form onSubmit={handlePost} className="mt-4 space-y-2.5 border-t border-[#222623] pt-3.5">
        <div className="flex items-center gap-4 text-xs">
          <label className="flex cursor-pointer items-center gap-1.5 text-[#d6d3cb]">
            <input
              type="radio"
              name="demo-vis"
              checked={!isInternal}
              onChange={() => setIsInternal(false)}
            />
            Customer-Visible Reply
          </label>
          <label className="flex cursor-pointer items-center gap-1.5 text-[#eab354]">
            <input
              type="radio"
              name="demo-vis"
              checked={isInternal}
              onChange={() => setIsInternal(true)}
            />
            Internal Note
          </label>
        </div>

        {isAiDraft && (
          <div className="rounded border border-[#3f2e54] bg-[#241b30] px-2.5 py-1 text-[11px] text-[#d6bcfa]">
            <strong>AI Suggested Draft</strong> — edit below before sending.
          </div>
        )}

        <textarea
          rows={3}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Click 'AI Suggest Reply' above or type a message to test..."
          className="w-full rounded-md border border-[#323834] bg-[#161917] px-3 py-2 text-xs text-white placeholder-[#7d7a72] focus:border-[#c9a55c] focus:outline-none"
        />
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={!draft.trim()}
            className="rounded-md bg-[#c9a55c] px-4 py-1.5 text-xs font-semibold text-[#0f1110] transition hover:bg-[#d8b66f] disabled:opacity-40"
          >
            {isInternal ? 'Add Internal Note' : 'Send Reply'}
          </button>
        </div>
      </form>
    </div>
  );
}

const CHAPTERS = [
  {
    step: '01',
    title: 'Visual triage with drag-and-drop',
    body: 'Switch seamlessly between Priority, Status, Assignee, and Table views. Agents drag tickets directly across columns while customers see only their own requests.',
    detail: 'Role-based access and internal-note isolation are enforced in SQL on the server.',
    image: '/previews/board-status.png',
    alt: 'SupportDesk AI Kanban status board showing Open, In Progress, Resolved, and Closed columns',
  },
  {
    step: '02',
    title: 'Nested sub-tasks & complete history',
    body: 'Open any ticket in a focused modal, drill into sub-tasks with a breadcrumb trail, and review every status, priority, and assignee change with exact timestamps.',
    detail: 'One click steps back up the hierarchy without ever losing your place on the board.',
    image: '/previews/subtask-modal.png',
    alt: 'Ticket modal drilled into a sub-task showing breadcrumb navigation and Back button',
  },
  {
    step: '03',
    title: 'Human-reviewed AI & private notes',
    body: 'AI summarizes long threads and drafts clear replies — always labelled as suggestions and editable before sending. Internal agent notes stay strictly private.',
    detail: 'Powered server-side with automatic fallback so support never stalls if an AI provider is offline.',
    image: '/previews/ai-review.png',
    alt: 'Ticket modal showing AI Summary, editable AI Suggested Draft, and Internal Note badge',
  },
];

export function LandingView({ onSignIn }) {
  return (
    <div className="min-h-screen bg-[#0f1110] text-[#f2f0ea]">
      {/* Compositor-driven brass scroll progress hairline */}
      <div
        aria-hidden="true"
        className="scroll-progress-bar fixed left-0 top-0 z-50 h-[2px] w-full bg-[#c9a55c]"
      />

      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-[#c9a55c] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[#0f1110]"
      >
        Skip to main content
      </a>

      {/* Minimalist Sticky Header */}
      <header className="sticky top-0 z-40 border-b border-[#222623] bg-[#0f1110]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[#c9a55c] text-[#0f1110]">
              <LifeBuoy className="h-5 w-5" aria-hidden="true" />
            </div>
            <span className="text-base font-semibold tracking-tight text-[#f2f0ea]">
              SupportDesk AI
            </span>
          </div>

          <button
            type="button"
            onClick={onSignIn}
            className="min-h-[2.75rem] rounded-md border border-[#323834] px-5 py-2 text-sm font-medium text-[#f2f0ea] transition hover:border-[#c9a55c] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c9a55c]"
          >
            Sign in
          </button>
        </div>
      </header>

      <main id="main-content">
        {/* Opening Hero — Quiet, Spacious, High-Contrast */}
        <section className="mx-auto max-w-6xl px-6 pb-24 pt-20 sm:pb-32 sm:pt-28">
          <div className="grid items-center gap-16 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <h1
                style={{ fontSize: 'clamp(2.35rem, 1.5rem + 2.6vw, 3.75rem)' }}
                className="font-serif font-normal leading-[1.12] tracking-tight text-white"
              >
                Customer support built for clarity, calm, and accountability.
              </h1>

              <p className="mt-7 max-w-[56ch] text-lg leading-[1.7] text-[#b8b4aa]">
                A quiet workspace where customers track their requests without friction, and
                support teams resolve issues with complete history and human-reviewed AI.
              </p>

              <div className="mt-10 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={onSignIn}
                  className="min-h-[3.25rem] rounded-md bg-[#c9a55c] px-7 py-3.5 text-base font-semibold text-[#0f1110] transition hover:bg-[#d8b66f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f2f0ea]"
                >
                  Sign in to your account
                </button>
                <button
                  type="button"
                  onClick={onSignIn}
                  className="min-h-[3.25rem] rounded-md border border-[#2f3531] bg-transparent px-6 py-3.5 text-base font-medium text-[#e6e3dc] transition hover:border-[#4b544e] hover:bg-[#171a18] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c9a55c]"
                >
                  Explore demo workspace
                </button>
              </div>
            </div>

            {/* Single Quiet Focal Artifact */}
            <aside
              aria-label="Ticket workspace preview"
              className="rounded-xl border border-[#252a27] bg-[#161917] p-7 lg:col-span-5"
            >
              <div className="flex items-center justify-between border-b border-[#242926] pb-4 text-sm text-[#9c9990]">
                <span>Ticket #1042</span>
                <span className="text-[#c9a55c]">In Progress</span>
              </div>

              <h2 className="mt-5 font-serif text-xl font-normal text-white">
                Duplicate charge on October invoice
              </h2>
              <p className="mt-2.5 text-base leading-[1.6] text-[#b3afa5]">
                Two identical charges appeared on my statement within two minutes. Requesting a
                refund for the duplicate invoice.
              </p>

              <div className="mt-6 border-t border-[#242926] pt-5">
                <div className="flex items-center gap-2 text-sm font-medium text-[#c9a55c]">
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  Suggested reply for review
                </div>
                <p className="mt-2 text-sm leading-[1.65] text-[#d6d3cb]">
                  “We confirmed the duplicate charge on invoice #1043 and initiated a full refund
                  back to your card.”
                </p>
              </div>

              <div className="mt-5 flex items-center gap-2 text-xs text-[#9c9990]">
                <Lock className="h-3.5 w-3.5 text-[#c9a55c]" aria-hidden="true" />
                Internal agent notes remain strictly private on the server
              </div>
            </aside>
          </div>
        </section>

        {/* Minimalist Scroll-Driven Chapters */}
        <section
          aria-label="How SupportDesk AI works"
          className="border-t border-[#222623] bg-[#121513]"
        >
          <div className="mx-auto max-w-6xl divide-y divide-[#222623] px-6">
            {CHAPTERS.map((chapter) => (
              <article
                key={chapter.step}
                className="scroll-reveal grid items-center gap-10 py-16 sm:py-24 lg:grid-cols-12"
              >
                <div className="lg:col-span-5">
                  <span className="text-sm font-medium text-[#c9a55c]">{chapter.step}</span>
                  <h2
                    style={{ fontSize: 'clamp(1.5rem, 1.2rem + 1vw, 2rem)' }}
                    className="mt-2 font-serif font-normal leading-snug text-white"
                  >
                    {chapter.title}
                  </h2>
                  <p className="mt-4 max-w-[52ch] text-base leading-[1.7] text-[#d6d3cb]">
                    {chapter.body}
                  </p>
                  <p className="mt-3 max-w-[52ch] text-sm leading-[1.6] text-[#9c9990]">
                    {chapter.detail}
                  </p>
                </div>
                <div className="lg:col-span-7">
                  {chapter.step === '01' ? (
                    <InteractiveBoardDemo />
                  ) : chapter.step === '02' ? (
                    <InteractiveSubtaskDemo />
                  ) : (
                    <InteractiveAiDemo />
                  )}
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* Quiet Closing Call to Action */}
        <section className="border-t border-[#222623] py-20 sm:py-28">
          <div className="mx-auto max-w-6xl px-6">
            <div className="scroll-reveal flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-end">
              <div>
                <h2
                  style={{ fontSize: 'clamp(1.75rem, 1.3rem + 1.5vw, 2.5rem)' }}
                  className="font-serif font-normal leading-tight text-white"
                >
                  Ready to see both portals in action?
                </h2>
                <p className="mt-3 max-w-[54ch] text-base leading-[1.65] text-[#a7a49c]">
                  Sign in with one click using the built-in Customer Demo or Support Agent Demo
                  accounts.
                </p>
              </div>
              <button
                type="button"
                onClick={onSignIn}
                className="min-h-[3.25rem] shrink-0 rounded-md bg-[#c9a55c] px-7 py-3.5 text-base font-semibold text-[#0f1110] transition hover:bg-[#d8b66f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f2f0ea]"
              >
                Open SupportDesk
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#222623] py-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 text-sm text-[#8f8c84]">
          <span>SupportDesk AI</span>
          <span>Customer Support Ticketing Platform</span>
        </div>
      </footer>
    </div>
  );
}
