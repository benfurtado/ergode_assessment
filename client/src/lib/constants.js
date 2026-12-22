export const STATUSES = ['Open', 'In Progress', 'Resolved', 'Closed'];
export const PRIORITIES = ['Low', 'Medium', 'High', 'Urgent'];
export const CATEGORIES = ['Billing', 'Technical', 'Account', 'Feature Request', 'General'];

export const STATUS_TONE = {
  Open: 'blue',
  'In Progress': 'amber',
  Resolved: 'emerald',
  Closed: 'slate',
};

export const PRIORITY_TONE = {
  Low: 'slate',
  Medium: 'blue',
  High: 'amber',
  Urgent: 'rose',
};

export function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso.includes('T') ? iso : `${iso.replace(' ', 'T')}Z`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString();
}
