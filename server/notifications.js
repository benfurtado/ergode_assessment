import { config } from './config.js';
import { getDb } from './db.js';

export function recordNotification({ ticketId, recipientEmail, event, subject, body }) {
  try {
    getDb()
      .prepare(
        `INSERT INTO notifications (ticket_id, recipient_email, event, subject, body)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(ticketId, recipientEmail, event, subject, body);
  } catch (err) {
    console.error('[NotificationError]', err.message);
  }

  if (!config.resendApiKey) return;

  // Fire-and-forget via Resend HTTP API so email latency never blocks ticket mutations
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.resendApiKey}`,
      'Content-Type': 'application/json',
    },
    signal: controller.signal,
    body: JSON.stringify({
      from: config.resendFrom,
      to: [recipientEmail],
      subject,
      text: body,
    }),
  })
    .then(async (res) => {
      if (!res.ok) {
        console.warn('[Resend] Email delivery failed:', res.status, await res.text());
      }
    })
    .catch((err) => console.warn('[Resend] Email delivery error:', err.message))
    .finally(() => clearTimeout(timer));
}
