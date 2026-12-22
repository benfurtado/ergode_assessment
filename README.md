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
   - `GEMINI_API_KEY` or `OPENAI_API_KEY` (optional, server-side only): enables live LLM calls for ticket classification, summarization, and reply drafting.
   - If omitted, the backend automatically uses a clearly labelled **Local Fallback** so every AI workflow can be tested out-of-the-box without an API key.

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
   npm test
   ```

## Synthetic Demo Accounts

| Role | Email | Password |
| :--- | :--- | :--- |
| Customer | `customer@example.com` | `Customer123!` |
| Customer | `jordan@example.com` | `Customer123!` |
| Support Agent | `agent@example.com` | `Agent123!` |
| Support Agent | `marcus@example.com` | `Agent123!` |

*(All accounts and tickets use synthetic sample data only.)*

## Architecture Overview

- `server/db.js` — SQLite connection and schema initialization (`users`, `sessions`, `tickets`, `comments`, `ticket_history`, `notifications`).
- `server/security.js` — Password hashing (`scrypt`), session management, `requireAuth`, `requireRole`, `csrfGuard`, `validate` (Zod), and centralized `errorHandler`.
- `server/ai.js` — Server-side AI service (`suggestClassification`, `summarizeTicket`, `suggestReply`) with Gemini/OpenAI support, 15s timeout, and deterministic fallback.
- `server/app.js` — Express routes enforcing strict RBAC and server-side stripping of internal notes for customer requests.
- `client/src/components/ui.jsx` — Reusable functional UI primitives (`Badge`, `Button`, `Card`, `Alert`, `SelectField`, `EmptyState`, `ErrorBoundary`).
- `client/src/components/` — Feature views (`AuthView`, `TicketList`, `TicketDetail`, `TicketFormModal`, `DashboardView`).

## Security Measures

- **Server-side secrets:** LLM API keys are read only in `server/config.js` and never bundled or sent to the browser.
- **RBAC & Data Isolation:** Customers can only list, view, and reply to their own tickets. Internal agent notes (`is_internal = 1`) are filtered out in SQL before returning data to customers, and customer comment requests always force `is_internal = 0`.
- **Privilege Escalation Prevention:** Public registration (`/api/auth/register`) always creates `customer` accounts.
- **Session & CSRF Protection:** Cryptographically random 32-byte session tokens stored in SQLite and sent via `HttpOnly`, `SameSite=Lax` cookies; mutating API requests require `X-Requested-With: fetch`.
- **Rate Limiting & Headers:** `helmet()` headers and `express-rate-limit` on `/api` and `/api/auth/*`.

## Known Limitations & Assumptions

- **Email Notifications:** Important ticket events (`ticket_created`, `status_changed`, `agent_reply`) are always logged in the `notifications` table (visible in the Agent Dashboard) and automatically sent via **Resend** when `RESEND_API_KEY` is configured in `.env`.
- **AI Fallback:** Without `GEMINI_API_KEY` or `OPENAI_API_KEY` in `.env`, AI endpoints return deterministic heuristic suggestions clearly labelled as `Local Fallback`.
- **Single-Node SQLite:** Suitable for local/single-instance deployment; for multi-instance production, migrate `server/db.js` to PostgreSQL.

## AI Tools Used

- Built with AI-assisted coding (Antigravity) to design the schema, implement the Express/React codebase, enforce security controls, and write automated integration tests.
