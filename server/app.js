import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { CATEGORIES, PRIORITIES, STATUSES, config } from './config.js';
import { getDb } from './db.js';
import {
  AppError,
  clearSessionCookie,
  createSession,
  csrfGuard,
  deleteSession,
  errorHandler,
  hashPassword,
  requireAuth,
  requireRole,
  setSessionCookie,
  validate,
  verifyPassword,
} from './security.js';
import { suggestClassification, suggestReply, summarizeTicket } from './ai.js';
import { recordNotification } from './notifications.js';

const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(120).transform((v) => v.toLowerCase()),
  password: z.string().min(8).max(128),
});

const loginSchema = z.object({
  email: z.string().trim().email().transform((v) => v.toLowerCase()),
  password: z.string().min(1),
});

const createTicketSchema = z.object({
  subject: z.string().trim().min(3).max(160),
  description: z.string().trim().min(10).max(4000),
  category: z.enum(CATEGORIES),
  priority: z.enum(PRIORITIES),
  parent_id: z.number().int().positive().nullable().optional(),
});

const updateTicketSchema = z
  .object({
    status: z.enum(STATUSES).optional(),
    priority: z.enum(PRIORITIES).optional(),
    category: z.enum(CATEGORIES).optional(),
    assignee_id: z.number().int().positive().nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided to update',
  });

const createCommentSchema = z.object({
  body: z.string().trim().min(1).max(4000),
  is_internal: z.boolean().optional().default(false),
});

const classifySchema = z.object({
  subject: z.string().trim().min(2).max(160),
  description: z.string().trim().min(5).max(4000),
});

function parseId(raw) {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) {
    throw new AppError(400, 'Invalid ID parameter');
  }
  return id;
}

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(cors({ origin: config.clientOrigin, credentials: true }));
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  // Rate limiting (relaxed in test mode to avoid flaky test runs)
  const isTest = process.env.NODE_ENV === 'test';
  app.use(
    '/api',
    rateLimit({
      windowMs: 15 * 60 * 1000,
      max: isTest ? 1000 : 300,
      standardHeaders: true,
      legacyHeaders: false,
      message: { error: 'Too many requests, please try again later.' },
    })
  );

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: isTest ? 200 : 25,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many authentication attempts. Please try again later.' },
  });

  app.use('/api', csrfGuard);

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  // --- Auth ---
  app.post('/api/auth/register', authLimiter, validate(registerSchema), (req, res, next) => {
    try {
      const db = getDb();
      const { name, email, password } = req.body;
      const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
      if (existing) throw new AppError(409, 'An account with this email already exists');

      // Public registration always creates a 'customer' account to prevent privilege escalation
      const result = db
        .prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)')
        .run(name, email, hashPassword(password), 'customer');

      const user = { id: Number(result.lastInsertRowid), name, email, role: 'customer' };
      const { token } = createSession(user.id);
      setSessionCookie(res, token);
      res.status(201).json({ user });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/auth/login', authLimiter, validate(loginSchema), (req, res, next) => {
    try {
      const db = getDb();
      const { email, password } = req.body;
      const row = db
        .prepare('SELECT id, name, email, role, password_hash FROM users WHERE email = ?')
        .get(email);

      if (!row || !verifyPassword(password, row.password_hash)) {
        throw new AppError(401, 'Invalid email or password');
      }

      const { token } = createSession(row.id);
      setSessionCookie(res, token);
      res.json({ user: { id: row.id, name: row.name, email: row.email, role: row.role } });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/auth/logout', requireAuth, (req, res) => {
    deleteSession(req.sessionToken);
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req, res) => {
    res.json({ user: req.user });
  });

  // --- Agents list (agent-only) ---
  app.get('/api/agents', requireAuth, requireRole('agent'), (_req, res) => {
    const agents = getDb()
      .prepare("SELECT id, name, email FROM users WHERE role = 'agent' ORDER BY name ASC")
      .all();
    res.json({ agents });
  });

  // --- Tickets ---
  app.get('/api/tickets', requireAuth, (req, res) => {
    const db = getDb();
    const conditions = ['t.parent_id IS NULL'];
    const params = [];

    if (req.user.role === 'customer') {
      conditions.push('t.customer_id = ?');
      params.push(req.user.id);
    }

    if (req.query.status && STATUSES.includes(String(req.query.status))) {
      conditions.push('t.status = ?');
      params.push(String(req.query.status));
    }
    if (req.query.priority && PRIORITIES.includes(String(req.query.priority))) {
      conditions.push('t.priority = ?');
      params.push(String(req.query.priority));
    }
    if (req.query.category && CATEGORIES.includes(String(req.query.category))) {
      conditions.push('t.category = ?');
      params.push(String(req.query.category));
    }
    if (req.user.role === 'agent' && req.query.assignee) {
      if (req.query.assignee === 'unassigned') {
        conditions.push('t.assignee_id IS NULL');
      } else {
        const assigneeId = Number(req.query.assignee);
        if (Number.isInteger(assigneeId) && assigneeId > 0) {
          conditions.push('t.assignee_id = ?');
          params.push(assigneeId);
        }
      }
    }
    if (req.query.q && String(req.query.q).trim()) {
      conditions.push('(t.subject LIKE ? OR t.description LIKE ?)');
      const term = `%${String(req.query.q).trim()}%`;
      params.push(term, term);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const tickets = db
      .prepare(
        `SELECT t.*,
                c.name AS customer_name, c.email AS customer_email,
                a.name AS assignee_name,
                (SELECT COUNT(*) FROM tickets st WHERE st.parent_id = t.id) AS subtask_count
         FROM tickets t
         JOIN users c ON c.id = t.customer_id
         LEFT JOIN users a ON a.id = t.assignee_id
         ${whereClause}
         ORDER BY t.updated_at DESC, t.id DESC`
      )
      .all(...params);

    res.json({ tickets });
  });

  app.post('/api/tickets', requireAuth, validate(createTicketSchema), (req, res, next) => {
    try {
      const db = getDb();
      const { subject, description, category, priority, parent_id = null } = req.body;
      let customerId = req.user.id;

      if (parent_id !== null) {
        const parent = db.prepare('SELECT id, customer_id FROM tickets WHERE id = ?').get(parent_id);
        if (!parent) throw new AppError(404, 'Parent ticket not found');
        if (req.user.role === 'customer' && parent.customer_id !== req.user.id) {
          throw new AppError(403, 'You can only add sub-tasks to your own tickets');
        }
        customerId = parent.customer_id;
      }

      const result = db
        .prepare(
          `INSERT INTO tickets (subject, description, category, priority, status, customer_id, parent_id)
           VALUES (?, ?, ?, ?, 'Open', ?, ?)`
        )
        .run(subject, description, category, priority, customerId, parent_id);

      const ticketId = Number(result.lastInsertRowid);
      db.prepare(
        `INSERT INTO ticket_history (ticket_id, actor_id, field, old_value, new_value)
         VALUES (?, ?, 'status', NULL, 'Open')`
      ).run(ticketId, req.user.id);

      recordNotification({
        ticketId,
        recipientEmail: req.user.email,
        event: 'ticket_created',
        subject: `[Ticket #${ticketId}] ${subject}`,
        body: `Your support ticket #${ticketId} has been created with priority ${priority}.`,
      });

      const ticket = db
        .prepare(
          `SELECT t.*, c.name AS customer_name, c.email AS customer_email, a.name AS assignee_name
           FROM tickets t
           JOIN users c ON c.id = t.customer_id
           LEFT JOIN users a ON a.id = t.assignee_id
           WHERE t.id = ?`
        )
        .get(ticketId);

      res.status(201).json({ ticket });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/tickets/:id', requireAuth, (req, res, next) => {
    try {
      const ticketId = parseId(req.params.id);
      const db = getDb();
      const ticket = db
        .prepare(
          `SELECT t.*, c.name AS customer_name, c.email AS customer_email, a.name AS assignee_name
           FROM tickets t
           JOIN users c ON c.id = t.customer_id
           LEFT JOIN users a ON a.id = t.assignee_id
           WHERE t.id = ?`
        )
        .get(ticketId);

      if (!ticket) throw new AppError(404, 'Ticket not found');
      if (req.user.role === 'customer' && ticket.customer_id !== req.user.id) {
        throw new AppError(403, 'You can only view your own tickets');
      }

      // Server-side enforcement: never return internal notes to customers
      const commentFilter = req.user.role === 'customer' ? 'AND cm.is_internal = 0' : '';
      const comments = db
        .prepare(
          `SELECT cm.id, cm.ticket_id, cm.author_id, cm.body, cm.is_internal, cm.created_at,
                  u.name AS author_name, u.role AS author_role
           FROM comments cm
           JOIN users u ON u.id = cm.author_id
           WHERE cm.ticket_id = ? ${commentFilter}
           ORDER BY cm.created_at ASC, cm.id ASC`
        )
        .all(ticketId)
        .map((c) => ({ ...c, is_internal: Boolean(c.is_internal) }));

      const history = db
        .prepare(
          `SELECT h.id, h.field, h.old_value, h.new_value, h.created_at,
                  u.name AS actor_name, u.role AS actor_role
           FROM ticket_history h
           JOIN users u ON u.id = h.actor_id
           WHERE h.ticket_id = ?
           ORDER BY h.created_at DESC, h.id DESC`
        )
        .all(ticketId);

      const subtasks = db
        .prepare(
          `SELECT t.id, t.subject, t.category, t.priority, t.status, t.parent_id,
                  a.name AS assignee_name,
                  (SELECT COUNT(*) FROM tickets st WHERE st.parent_id = t.id) AS subtask_count
           FROM tickets t
           LEFT JOIN users a ON a.id = t.assignee_id
           WHERE t.parent_id = ?
           ORDER BY t.created_at ASC, t.id ASC`
        )
        .all(ticketId);

      res.json({ ticket, comments, history, subtasks });
    } catch (err) {
      next(err);
    }
  });

  app.patch(
    '/api/tickets/:id',
    requireAuth,
    requireRole('agent'),
    validate(updateTicketSchema),
    (req, res, next) => {
      try {
        const ticketId = parseId(req.params.id);
        const db = getDb();
        const existing = db
          .prepare(
            `SELECT t.*, c.email AS customer_email, a.name AS assignee_name
             FROM tickets t
             JOIN users c ON c.id = t.customer_id
             LEFT JOIN users a ON a.id = t.assignee_id
             WHERE t.id = ?`
          )
          .get(ticketId);

        if (!existing) throw new AppError(404, 'Ticket not found');

        const updates = [];
        const params = [];
        const historyEntries = [];

        for (const field of ['status', 'priority', 'category']) {
          if (req.body[field] !== undefined && req.body[field] !== existing[field]) {
            updates.push(`${field} = ?`);
            params.push(req.body[field]);
            historyEntries.push({
              field,
              oldValue: existing[field],
              newValue: req.body[field],
            });
          }
        }

        if (req.body.assignee_id !== undefined && req.body.assignee_id !== existing.assignee_id) {
          let newAssigneeName = 'Unassigned';
          if (req.body.assignee_id !== null) {
            const agent = db
              .prepare("SELECT id, name FROM users WHERE id = ? AND role = 'agent'")
              .get(req.body.assignee_id);
            if (!agent) throw new AppError(400, 'Assignee must be a valid support agent');
            newAssigneeName = agent.name;
          }
          updates.push('assignee_id = ?');
          params.push(req.body.assignee_id);
          historyEntries.push({
            field: 'assignee',
            oldValue: existing.assignee_name || 'Unassigned',
            newValue: newAssigneeName,
          });
        }

        if (updates.length > 0) {
          updates.push("updated_at = datetime('now')");
          params.push(ticketId);
          db.prepare(`UPDATE tickets SET ${updates.join(', ')} WHERE id = ?`).run(...params);

          const insertHist = db.prepare(
            `INSERT INTO ticket_history (ticket_id, actor_id, field, old_value, new_value)
             VALUES (?, ?, ?, ?, ?)`
          );
          for (const entry of historyEntries) {
            insertHist.run(ticketId, req.user.id, entry.field, entry.oldValue, entry.newValue);
          }

          if (req.body.status && req.body.status !== existing.status) {
            recordNotification({
              ticketId,
              recipientEmail: existing.customer_email,
              event: 'status_changed',
              subject: `[Ticket #${ticketId}] Status updated to ${req.body.status}`,
              body: `Your ticket "${existing.subject}" changed from ${existing.status} to ${req.body.status}.`,
            });
          }
        }

        const ticket = db
          .prepare(
            `SELECT t.*, c.name AS customer_name, c.email AS customer_email, a.name AS assignee_name
             FROM tickets t
             JOIN users c ON c.id = t.customer_id
             LEFT JOIN users a ON a.id = t.assignee_id
             WHERE t.id = ?`
          )
          .get(ticketId);

        res.json({ ticket });
      } catch (err) {
        next(err);
      }
    }
  );

  app.post(
    '/api/tickets/:id/comments',
    requireAuth,
    validate(createCommentSchema),
    (req, res, next) => {
      try {
        const ticketId = parseId(req.params.id);
        const db = getDb();
        const ticket = db
          .prepare(
            `SELECT t.*, c.email AS customer_email
             FROM tickets t
             JOIN users c ON c.id = t.customer_id
             WHERE t.id = ?`
          )
          .get(ticketId);

        if (!ticket) throw new AppError(404, 'Ticket not found');
        if (req.user.role === 'customer' && ticket.customer_id !== req.user.id) {
          throw new AppError(403, 'You can only reply to your own tickets');
        }

        // Customers can never create internal notes
        const isInternal = req.user.role === 'agent' && req.body.is_internal ? 1 : 0;

        const result = db
          .prepare(
            `INSERT INTO comments (ticket_id, author_id, body, is_internal)
             VALUES (?, ?, ?, ?)`
          )
          .run(ticketId, req.user.id, req.body.body, isInternal);

        db.prepare("UPDATE tickets SET updated_at = datetime('now') WHERE id = ?").run(ticketId);

        if (!isInternal && req.user.role === 'agent') {
          recordNotification({
            ticketId,
            recipientEmail: ticket.customer_email,
            event: 'agent_reply',
            subject: `[Ticket #${ticketId}] New reply from support`,
            body: `${req.user.name} replied to "${ticket.subject}".`,
          });
        }

        const comment = db
          .prepare(
            `SELECT cm.id, cm.ticket_id, cm.author_id, cm.body, cm.is_internal, cm.created_at,
                    u.name AS author_name, u.role AS author_role
             FROM comments cm
             JOIN users u ON u.id = cm.author_id
             WHERE cm.id = ?`
          )
          .get(result.lastInsertRowid);

        res.status(201).json({ comment: { ...comment, is_internal: Boolean(comment.is_internal) } });
      } catch (err) {
        next(err);
      }
    }
  );

  // --- Dashboard (agent-only) ---
  app.get('/api/dashboard', requireAuth, requireRole('agent'), (_req, res) => {
    const db = getDb();
    const total = db.prepare('SELECT COUNT(*) AS count FROM tickets').get().count;
    const byStatus = db
      .prepare('SELECT status AS label, COUNT(*) AS count FROM tickets GROUP BY status')
      .all();
    const byPriority = db
      .prepare('SELECT priority AS label, COUNT(*) AS count FROM tickets GROUP BY priority')
      .all();
    const byAssignee = db
      .prepare(
        `SELECT COALESCE(u.name, 'Unassigned') AS label, COUNT(*) AS count
         FROM tickets t
         LEFT JOIN users u ON u.id = t.assignee_id
         GROUP BY t.assignee_id
         ORDER BY count DESC`
      )
      .all();

    res.json({ total, byStatus, byPriority, byAssignee });
  });

  // --- Notifications log (agent-only) ---
  app.get('/api/notifications', requireAuth, requireRole('agent'), (_req, res) => {
    const notifications = getDb()
      .prepare('SELECT * FROM notifications ORDER BY created_at DESC, id DESC LIMIT 20')
      .all();
    res.json({ notifications });
  });

  // --- AI Endpoints (server-side only) ---
  app.post('/api/ai/classify', requireAuth, validate(classifySchema), async (req, res, next) => {
    try {
      const suggestion = await suggestClassification(req.body.subject, req.body.description);
      res.json({ suggestion });
    } catch (err) {
      next(err);
    }
  });

  app.post(
    '/api/ai/tickets/:id/summarize',
    requireAuth,
    requireRole('agent'),
    async (req, res, next) => {
      try {
        const ticketId = parseId(req.params.id);
        const db = getDb();
        const ticket = db
          .prepare(
            `SELECT t.*, c.name AS customer_name, a.name AS assignee_name
             FROM tickets t
             JOIN users c ON c.id = t.customer_id
             LEFT JOIN users a ON a.id = t.assignee_id
             WHERE t.id = ?`
          )
          .get(ticketId);
        if (!ticket) throw new AppError(404, 'Ticket not found');

        const comments = db
          .prepare(
            `SELECT cm.body, cm.is_internal, u.name AS author_name, u.role AS author_role
             FROM comments cm
             JOIN users u ON u.id = cm.author_id
             WHERE cm.ticket_id = ?
             ORDER BY cm.created_at ASC`
          )
          .all(ticketId);

        const result = await summarizeTicket(ticket, comments);
        res.json({ result });
      } catch (err) {
        next(err);
      }
    }
  );

  app.post(
    '/api/ai/tickets/:id/suggest-reply',
    requireAuth,
    requireRole('agent'),
    async (req, res, next) => {
      try {
        const ticketId = parseId(req.params.id);
        const db = getDb();
        const ticket = db
          .prepare(
            `SELECT t.*, c.name AS customer_name, a.name AS assignee_name
             FROM tickets t
             JOIN users c ON c.id = t.customer_id
             LEFT JOIN users a ON a.id = t.assignee_id
             WHERE t.id = ?`
          )
          .get(ticketId);
        if (!ticket) throw new AppError(404, 'Ticket not found');

        const comments = db
          .prepare(
            `SELECT cm.body, cm.is_internal, u.name AS author_name, u.role AS author_role
             FROM comments cm
             JOIN users u ON u.id = cm.author_id
             WHERE cm.ticket_id = ?
             ORDER BY cm.created_at ASC`
          )
          .all(ticketId);

        const result = await suggestReply(ticket, comments);
        res.json({ result });
      } catch (err) {
        next(err);
      }
    }
  );

  // Serve built frontend in production
  const distDir = path.resolve('dist');
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get(/^(?!\/api).*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.use('/api', (_req, _res, next) => next(new AppError(404, 'API endpoint not found')));
  app.use(errorHandler);

  return app;
}
