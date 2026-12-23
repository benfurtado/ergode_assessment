# SupportDesk AI — Customer Support Ticketing System

An end-to-end, AI-powered customer support ticketing platform with role-based access control (Customer vs. Support Agent), ticket lifecycle & audit history, internal agent notes, analytics dashboard, and server-side AI assistance.

## Tech Stack & Rationale

- **Runtime & Backend:** Node.js 24 + Express 5 — lightweight, fast, and supports Node's built-in `node:sqlite`, `node:crypto`, `node:test`, and native `fetch` with zero native-addon compilation issues.
- **Database:** SQLite (`node:sqlite` `DatabaseSync`, WAL mode, foreign keys enabled) — persistent, zero-config local database ideal for assessment review and easy migration to PostgreSQL.
- **Frontend:** React 19 + Vite + Tailwind CSS v4 + Lucide icons — modular, reusable functional components with fast HMR and production bundling.
- **Security & Validation:** `zod` (strict request validation), `helmet` (security headers), `express-rate-limit` (API & auth rate limiting), `scrypt` + `timingSafeEqual` password hashing, `HttpOnly` + `SameSite=Lax` server-side session cookies, and `X-Requested-With` CSRF guard.

## Prerequisites

- **Node.js 24+** (uses built-in `node:sqlite`)
- **npm 10+**

## Setup & Run Instructions

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables (optional):**
   ```bash
   cp .env.example .env
   ```
   - `GROQ_API_KEY`, `GEMINI_API_KEY`, or `OPENAI_API_KEY` (optional, server-side only): enables live LLM calls for ticket classification, summarization, and reply drafting.
   - `RESEND_API_KEY` (optional, server-side only): enables live email delivery via Resend for ticket creation, status changes, and public agent replies.
   - If omitted, the backend automatically uses a clearly labelled **Local Fallback** for AI and logs email notifications in the Agent Dashboard outbox so every workflow can be tested out-of-the-box.

3. **Database setup & seed (automatic on first start, or run manually):**
   ```bash
   npm run seed
   ```
   Creates `data/support.db` with synthetic demo users, tickets, comments, internal notes, and history.

4. **Run in development (API on `:3001`, UI on `:5173`):**
   ```bash
   npm run dev
   ```

5. **Run in production (single server serving built UI + API):**
   ```bash
   npm run build
   npm start
   ```

6. **Run automated tests:**
   ```bash
   npm test          # 11 API/security integration tests + 6 UI component tests
   npm run test:e2e  # 9 live Chrome E2E tests (requires `npm run dev` running)
   ```

## Synthetic Demo Accounts

| Role | Email | Password |
| :--- | :--- | :--- |
| Customer | `customer@example.com` | `Customer123!` |
| Customer | `jordan@example.com` | `Customer123!` |
| Support Agent | `agent@example.com` | `Agent123!` |
| Support Agent | `marcus@example.com` | `Agent123!` |

*(All accounts and tickets use synthetic sample data only.)*

## Customer Demo vs. Support Agent Demo

| Capability | Customer Demo (`customer@example.com`) | Support Agent Demo (`agent@example.com`) | Implementation |
| :--- | :--- | :--- | :--- |
| **Ticket Visibility** | Sees **only their own tickets** (`403` on others) | Sees **all tickets** across all customers | SQL `WHERE customer_id = ?` in `GET /api/tickets` & `GET /api/tickets/:id` |
| **Create Tickets & AI Triage** | Yes — with editable AI Category/Priority suggestion | Yes — including `+ Create` inside board columns | `POST /api/tickets`, `POST /api/ai/classify` (Groq / fallback) |
| **Board & Table Views** | **By Priority**, **Status Board**, **Table View** (read-only) | **By Priority**, **Status Board**, **By Assignee**, **Table View** + **Pointer Events Drag & Drop** + quick assignee avatar pills | `TicketList.jsx`, `PATCH /api/tickets/:id` (`requireRole('agent')`) |
| **Manage Status / Priority / Assignee** | Blocked (`403 Forbidden`) | Full control (via drag-and-drop or modal Properties panel); every change logged in `ticket_history` | `PATCH /api/tickets/:id` (`requireRole('agent')`) |
| **Nested Sub-tasks** | View & add sub-tasks on own tickets; navigate with modal breadcrumbs & `Back` | View, add, & manage sub-tasks on any ticket | `tickets.parent_id`, native `<dialog>` `ModalDialog` |
| **Replies vs. Internal Notes** | Can post & view **customer-visible replies only** (internal notes stripped in SQL) | Can post both **Customer-Visible Replies** and **Internal Agent Notes** (amber lock badge) | `comments.is_internal`, server-side SQL filter `AND is_internal = 0` |
| **AI Summarize & Suggest Reply** | Blocked (`403 Forbidden`) | One-click **AI Summarize** and editable **AI Suggest Reply** | `POST /api/ai/tickets/:id/summarize`, `suggest-reply` (`requireRole('agent')`) |
| **Dashboard & Notifications** | Hidden in UI & blocked (`403 Forbidden`) | **Dashboard** (counts by Status, Priority, Assignee) + **Resend / Outbox Notification Log** | `GET /api/dashboard`, `GET /api/notifications` (`requireRole('agent')`) |

## Architecture Overview

- `server/db.js` — SQLite connection and schema initialization (`users`, `sessions`, `tickets`, `comments`, `ticket_history`, `notifications`).
- `server/security.js` — Password hashing (`scrypt`), session management, `requireAuth`, `requireRole`, `csrfGuard`, `validate` (Zod), and centralized `errorHandler`.
- `server/ai.js` — Server-side AI service (`suggestClassification`, `summarizeTicket`, `suggestReply`) with Groq/Gemini/OpenAI support, 15s timeout, and deterministic fallback.
- `server/notifications.js` — Persists ticket event notifications in SQLite and sends live emails via Resend when `RESEND_API_KEY` is configured.
- `server/app.js` — Express routes enforcing strict RBAC, nested sub-tasks (`parent_id`), and server-side stripping of internal notes for customer requests.
- `client/src/components/ui.jsx` — Reusable functional UI primitives (`Badge`, `Button`, `Card`, `Alert`, `SelectField`, `EmptyState`, native `<dialog>` `ModalDialog`, `ErrorBoundary`).
- `client/src/components/` — Notion/Jira-style workspace (`AuthView`, `TicketList` with Priority/Status/Assignee Kanban boards, Pointer Events drag-and-drop & avatar filter pills, `TicketDetail` with nested sub-task breadcrumb navigation, `TicketFormModal`, `DashboardView`).

## Security Measures

- **Server-side secrets:** LLM API keys are read only in `server/config.js` and never bundled or sent to the browser.
- **RBAC & Data Isolation:** Customers can only list, view, and reply to their own tickets. Internal agent notes (`is_internal = 1`) are filtered out in SQL before returning data to customers, and customer comment requests always force `is_internal = 0`.
- **Privilege Escalation Prevention:** Public registration (`/api/auth/register`) always creates `customer` accounts.
- **Session & CSRF Protection:** Cryptographically random 32-byte session tokens stored in SQLite and sent via `HttpOnly`, `SameSite=Lax` cookies; mutating API requests require `X-Requested-With: fetch`.
- **Rate Limiting & Headers:** `helmet()` headers and `express-rate-limit` on `/api` and `/api/auth/*`.

## Known Limitations & Assumptions

- **Email Notifications:** Important ticket events (`ticket_created`, `status_changed`, `agent_reply`) are always logged in the `notifications` table (visible in the Agent Dashboard) and automatically sent via **Resend** when `RESEND_API_KEY` is configured in `.env`.
- **AI Fallback:** Without `GROQ_API_KEY`, `GEMINI_API_KEY`, or `OPENAI_API_KEY` in `.env`, AI endpoints return deterministic heuristic suggestions clearly labelled as `Local Fallback`.
- **Single-Node SQLite:** Suitable for local/single-instance deployment; for multi-instance production, migrate `server/db.js` to PostgreSQL.

## AI Tools Used

- Built with AI-assisted coding (Antigravity) to design the schema, implement the Express/React codebase, enforce security controls, and write automated integration tests.
