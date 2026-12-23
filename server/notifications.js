import { config } from './config.js';
import { getDb } from './db.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

const EVENT_META = {
  ticket_created: { label: 'Ticket Created', accent: '#2383e2' },
  status_changed: { label: 'Status Updated', accent: '#c9a55c' },
  agent_reply: { label: 'New Support Reply', accent: '#52c78a' },
};

export function buildEmailHtml({ ticketId, event, subject, body }) {
  const meta = EVENT_META[event] || { label: 'Ticket Update', accent: '#c9a55c' };
  const timestamp = new Date().toLocaleString('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  return `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:24px;background:#0f1110;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#f2f0ea;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;margin:0 auto;background:#161917;border:1px solid #282d2a;border-radius:12px;overflow:hidden;">
      <tr>
        <td style="padding:20px 24px;border-bottom:1px solid #242926;">
          <span style="display:inline-block;padding:4px 10px;border-radius:6px;background:${meta.accent}22;color:${meta.accent};font-size:12px;font-weight:600;letter-spacing:0.02em;">
            ${escapeHtml(meta.label)}
          </span>
          <span style="float:right;color:#8f8c84;font-size:12px;">Ticket #${escapeHtml(ticketId)}</span>
        </td>
      </tr>
      <tr>
        <td style="padding:24px;">
          <h1 style="margin:0 0 12px;font-family:Georgia,serif;font-size:20px;font-weight:600;color:#ffffff;line-height:1.3;">
            ${escapeHtml(subject)}
          </h1>
          <p style="margin:0;font-size:15px;line-height:1.65;color:#d6d3cb;white-space:pre-line;">
            ${escapeHtml(body)}
          </p>
        </td>
      </tr>
      <tr>
        <td style="padding:16px 24px;border-top:1px solid #242926;background:#121513;font-size:12px;color:#8f8c84;">
          SupportDesk AI &bull; ${escapeHtml(timestamp)}
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export function sendResendEmail({ ticketId, recipientEmail, event, subject, body }) {
  if (!config.resendApiKey) return Promise.resolve({ skipped: true });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  return fetch('https://api.resend.com/emails', {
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
      html: buildEmailHtml({ ticketId, event, subject, body }),
    }),
  })
    .then(async (res) => {
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        console.warn('[Resend] Email delivery failed:', res.status, JSON.stringify(data));
      }
      return { ok: res.ok, status: res.status, data };
    })
    .catch((err) => {
      console.warn('[Resend] Email delivery error:', err.message);
      return { ok: false, error: err.message };
    })
    .finally(() => clearTimeout(timer));
}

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

  // Fire-and-forget via Resend HTTP API so email latency never blocks ticket mutations
  void sendResendEmail({ ticketId, recipientEmail, event, subject, body });
}
