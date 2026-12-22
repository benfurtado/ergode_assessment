import { getDb, closeDb } from './db.js';
import { hashPassword } from './security.js';

export function seedDatabase(db = getDb()) {
  const existing = db.prepare('SELECT COUNT(*) AS count FROM users').get();
  if (existing.count > 0) return { seeded: false };

  const insertUser = db.prepare(
    'INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)'
  );

  // Synthetic demo accounts (non-personal sample data)
  const customer1 = insertUser.run(
    'Alex Rivera',
    'customer@example.com',
    hashPassword('Customer123!'),
    'customer'
  ).lastInsertRowid;

  const customer2 = insertUser.run(
    'Jordan Taylor',
    'jordan@example.com',
    hashPassword('Customer123!'),
    'customer'
  ).lastInsertRowid;

  const agent1 = insertUser.run(
    'Samira Patel',
    'agent@example.com',
    hashPassword('Agent123!'),
    'agent'
  ).lastInsertRowid;

  const agent2 = insertUser.run(
    'Marcus Chen',
    'marcus@example.com',
    hashPassword('Agent123!'),
    'agent'
  ).lastInsertRowid;

  const insertTicket = db.prepare(
    `INSERT INTO tickets (subject, description, category, priority, status, customer_id, assignee_id, parent_id, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const insertComment = db.prepare(
    `INSERT INTO comments (ticket_id, author_id, body, is_internal, created_at)
     VALUES (?, ?, ?, ?, ?)`
  );
  const insertHistory = db.prepare(
    `INSERT INTO ticket_history (ticket_id, actor_id, field, old_value, new_value, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  );

  const t1 = insertTicket.run(
    'Double charge on monthly Pro subscription invoice',
    'I noticed two identical charges of $49.00 on my card statement for October. Invoice #INV-1042 and #INV-1043 both appeared within 2 minutes. Please refund the duplicate charge.',
    'Billing',
    'High',
    'In Progress',
    customer1,
    agent1,
    null,
    '2026-12-20 09:15:00',
    '2026-12-20 11:30:00'
  ).lastInsertRowid;

  // Sub-tasks under Ticket #1
  const st1 = insertTicket.run(
    'Verify Stripe webhook retry logs',
    'Check Stripe event logs for #INV-1042 and #INV-1043 to confirm whether the retry created a duplicate payment intent.',
    'Billing',
    'High',
    'Resolved',
    customer1,
    agent1,
    t1,
    '2026-12-20 10:15:00',
    '2026-12-20 11:00:00'
  ).lastInsertRowid;
  insertHistory.run(st1, agent1, 'status', null, 'Resolved', '2026-12-20 11:00:00');

  const st2 = insertTicket.run(
    'Issue $49.00 refund for #INV-1043',
    'Process full refund for the duplicate invoice #INV-1043 and send confirmation receipt to customer.',
    'Billing',
    'High',
    'In Progress',
    customer1,
    agent1,
    t1,
    '2026-12-20 11:10:00',
    '2026-12-20 11:25:00'
  ).lastInsertRowid;
  insertHistory.run(st2, agent1, 'status', null, 'In Progress', '2026-12-20 11:25:00');

  insertHistory.run(t1, customer1, 'status', null, 'Open', '2026-12-20 09:15:00');
  insertHistory.run(t1, agent1, 'assignee', 'Unassigned', 'Samira Patel', '2026-12-20 10:00:00');
  insertHistory.run(t1, agent1, 'status', 'Open', 'In Progress', '2026-12-20 10:02:00');
  insertComment.run(
    t1,
    agent1,
    'Thanks for flagging this, Alex. I am verifying both invoice IDs with our billing gateway now.',
    0,
    '2026-12-20 10:05:00'
  );
  insertComment.run(
    t1,
    agent1,
    'Internal check: Stripe webhook retried due to timeout. Duplicate charge confirmed — initiating refund.',
    1,
    '2026-12-20 11:20:00'
  );

  const t2 = insertTicket.run(
    'API webhook returning 502 Bad Gateway',
    'Our staging environment webhook endpoint started receiving 502 errors since 08:00 UTC whenever an order event fires. Payload size is ~12KB.',
    'Technical',
    'Urgent',
    'Open',
    customer1,
    null,
    null,
    '2026-12-21 08:40:00',
    '2026-12-21 08:40:00'
  ).lastInsertRowid;
  insertHistory.run(t2, customer1, 'status', null, 'Open', '2026-12-21 08:40:00');

  const t3 = insertTicket.run(
    'Unable to enable two-factor authentication',
    'When I scan the QR code in my authenticator app and enter the 6-digit code, it says "Invalid token". I already synced my phone clock.',
    'Account',
    'Medium',
    'Resolved',
    customer2,
    agent2,
    null,
    '2026-12-18 14:10:00',
    '2026-12-19 09:00:00'
  ).lastInsertRowid;
  insertHistory.run(t3, customer2, 'status', null, 'Open', '2026-12-18 14:10:00');
  insertHistory.run(t3, agent2, 'assignee', 'Unassigned', 'Marcus Chen', '2026-12-18 15:00:00');
  insertHistory.run(t3, agent2, 'status', 'Open', 'Resolved', '2026-12-19 09:00:00');
  insertComment.run(
    t3,
    agent2,
    'We reset your TOTP enrollment seed. Please refresh Security Settings and scan the new QR code.',
    0,
    '2026-12-19 08:55:00'
  );

  const t4 = insertTicket.run(
    'Export tickets to CSV from customer portal',
    'It would be helpful to download a monthly CSV summary of all our team support tickets for internal reporting.',
    'Feature Request',
    'Low',
    'Closed',
    customer2,
    agent1,
    null,
    '2026-12-15 16:20:00',
    '2026-12-17 12:00:00'
  ).lastInsertRowid;
  insertHistory.run(t4, customer2, 'status', null, 'Open', '2026-12-15 16:20:00');
  insertHistory.run(t4, agent1, 'status', 'Open', 'Closed', '2026-12-17 12:00:00');

  return { seeded: true };
}

// Allow running directly via `npm run seed`
const isDirectRun = process.argv[1]?.endsWith('seed.js');
if (isDirectRun) {
  const result = seedDatabase();
  console.log(result.seeded ? 'Database seeded with synthetic demo data.' : 'Database already seeded.');
  closeDb();
}
