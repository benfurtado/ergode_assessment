import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
process.env.DB_PATH = ':memory:';
process.env.GROQ_API_KEY = '';
process.env.GEMINI_API_KEY = '';
process.env.OPENAI_API_KEY = '';
process.env.RESEND_API_KEY = '';

const { getDb, closeDb } = await import('../db.js');
const { seedDatabase } = await import('../seed.js');
const { createApp } = await import('../app.js');

let server;
let baseUrl;

function extractCookie(res) {
  const raw = res.headers.get('set-cookie');
  return raw ? raw.split(';')[0] : '';
}

async function req(path, { method = 'GET', body, cookie, csrf = true } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (csrf) headers['X-Requested-With'] = 'fetch';
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data, cookie: extractCookie(res), headers: res.headers };
}

before(async () => {
  const db = getDb(':memory:');
  seedDatabase(db);
  const app = createApp();
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  closeDb();
});

describe('Security & Validation', () => {
  it('blocks mutating requests missing X-Requested-With header (CSRF guard)', async () => {
    const res = await req('/api/auth/login', {
      method: 'POST',
      csrf: false,
      body: { email: 'customer@example.com', password: 'Customer123!' },
    });
    assert.equal(res.status, 403);
  });

  it('blocks unauthenticated access to protected routes', async () => {
    const res = await req('/api/tickets');
    assert.equal(res.status, 401);
  });

  it('returns 400 with validation details on invalid ticket payload', async () => {
    const login = await req('/api/auth/login', {
      method: 'POST',
      body: { email: 'customer@example.com', password: 'Customer123!' },
    });
    const res = await req('/api/tickets', {
      method: 'POST',
      cookie: login.cookie,
      body: { subject: 'Hi', description: 'short', category: 'Invalid', priority: 'Extreme' },
    });
    assert.equal(res.status, 400);
    assert.ok(Array.isArray(res.data.details));
    assert.ok(res.data.details.length >= 3);
  });
});

describe('Customer & Agent End-to-End Workflows + RBAC', () => {
  let customerCookie;
  let agentCookie;
  let createdTicketId;

  it('logs in seeded customer with HttpOnly session cookie', async () => {
    const res = await req('/api/auth/login', {
      method: 'POST',
      body: { email: 'customer@example.com', password: 'Customer123!' },
    });
    assert.equal(res.status, 200);
    assert.equal(res.data.user.role, 'customer');
    assert.match(res.headers.get('set-cookie') || '', /HttpOnly/i);
    customerCookie = res.cookie;
  });

  it('logs in seeded agent', async () => {
    const res = await req('/api/auth/login', {
      method: 'POST',
      body: { email: 'agent@example.com', password: 'Agent123!' },
    });
    assert.equal(res.status, 200);
    assert.equal(res.data.user.role, 'agent');
    agentCookie = res.cookie;
  });

  it('allows customer to create a ticket and restricts list to their own tickets', async () => {
    const created = await req('/api/tickets', {
      method: 'POST',
      cookie: customerCookie,
      body: {
        subject: 'Checkout payment timeout error',
        description: 'When clicking Pay Now, the page spins and returns a 502 gateway error.',
        category: 'Technical',
        priority: 'Urgent',
      },
    });
    assert.equal(created.status, 201);
    createdTicketId = created.data.ticket.id;

    const list = await req('/api/tickets', { cookie: customerCookie });
    assert.equal(list.status, 200);
    assert.ok(list.data.tickets.length >= 1);
    for (const t of list.data.tickets) {
      assert.equal(t.customer_email, 'customer@example.com');
    }

    // Seeded ticket #5 belongs to jordan@example.com — customer1 must get 403
    const jordanTicket = getDb()
      .prepare("SELECT t.id FROM tickets t JOIN users u ON u.id = t.customer_id WHERE u.email = 'jordan@example.com' LIMIT 1")
      .get();
    const forbidden = await req(`/api/tickets/${jordanTicket.id}`, { cookie: customerCookie });
    assert.equal(forbidden.status, 403);
  });

  it('prevents customers from accessing agent-only endpoints', async () => {
    const dash = await req('/api/dashboard', { cookie: customerCookie });
    assert.equal(dash.status, 403);

    const patch = await req(`/api/tickets/${createdTicketId}`, {
      method: 'PATCH',
      cookie: customerCookie,
      body: { status: 'Closed' },
    });
    assert.equal(patch.status, 403);

    const aiSum = await req(`/api/ai/tickets/${createdTicketId}/summarize`, {
      method: 'POST',
      cookie: customerCookie,
    });
    assert.equal(aiSum.status, 403);
  });

  it('allows agent to assign, update status, and persists ticket history', async () => {
    const agentsRes = await req('/api/agents', { cookie: agentCookie });
    assert.equal(agentsRes.status, 200);
    const agentId = agentsRes.data.agents[0].id;

    const updated = await req(`/api/tickets/${createdTicketId}`, {
      method: 'PATCH',
      cookie: agentCookie,
      body: { status: 'In Progress', assignee_id: agentId },
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.data.ticket.status, 'In Progress');
    assert.equal(updated.data.ticket.assignee_id, agentId);

    const detail = await req(`/api/tickets/${createdTicketId}`, { cookie: agentCookie });
    const fields = detail.data.history.map((h) => h.field);
    assert.ok(fields.includes('status'));
    assert.ok(fields.includes('assignee'));
  });

  it('separates internal agent notes from customer-visible replies', async () => {
    await req(`/api/tickets/${createdTicketId}/comments`, {
      method: 'POST',
      cookie: agentCookie,
      body: { body: 'Public reply: we are investigating your 502 error.', is_internal: false },
    });
    await req(`/api/tickets/${createdTicketId}/comments`, {
      method: 'POST',
      cookie: agentCookie,
      body: { body: 'SECRET INTERNAL NOTE: check payment proxy logs.', is_internal: true },
    });

    // Agent sees both
    const agentView = await req(`/api/tickets/${createdTicketId}`, { cookie: agentCookie });
    assert.equal(agentView.data.comments.length, 2);
    assert.equal(agentView.data.comments.filter((c) => c.is_internal).length, 1);

    // Customer sees ONLY the public reply
    const custView = await req(`/api/tickets/${createdTicketId}`, { cookie: customerCookie });
    assert.equal(custView.data.comments.length, 1);
    assert.equal(custView.data.comments[0].is_internal, false);
    assert.doesNotMatch(custView.data.comments[0].body, /SECRET INTERNAL NOTE/);

    // Customer attempting to post is_internal: true is forced to false
    const custReply = await req(`/api/tickets/${createdTicketId}/comments`, {
      method: 'POST',
      cookie: customerCookie,
      body: { body: 'Customer follow-up message', is_internal: true },
    });
    assert.equal(custReply.status, 201);
    assert.equal(custReply.data.comment.is_internal, false);
  });

  it('returns dashboard counts by status, priority, and assignee for agents', async () => {
    const dash = await req('/api/dashboard', { cookie: agentCookie });
    assert.equal(dash.status, 200);
    assert.ok(dash.data.total >= 5);
    assert.ok(dash.data.byStatus.length > 0);
    assert.ok(dash.data.byPriority.length > 0);
    assert.ok(dash.data.byAssignee.length > 0);
  });

  it('provides AI classification, summary, and suggested reply server-side', async () => {
    const cls = await req('/api/ai/classify', {
      method: 'POST',
      cookie: customerCookie,
      body: {
        subject: 'Double charge on my invoice',
        description: 'I was billed twice for my monthly subscription, please refund.',
      },
    });
    assert.equal(cls.status, 200);
    assert.equal(cls.data.suggestion.category, 'Billing');

    const sum = await req(`/api/ai/tickets/${createdTicketId}/summarize`, {
      method: 'POST',
      cookie: agentCookie,
    });
    assert.equal(sum.status, 200);
    assert.ok(sum.data.result.summary.length > 10);

    const draft = await req(`/api/ai/tickets/${createdTicketId}/suggest-reply`, {
      method: 'POST',
      cookie: agentCookie,
    });
    assert.equal(draft.status, 200);
    assert.ok(draft.data.result.draft.length > 10);
  });
});
