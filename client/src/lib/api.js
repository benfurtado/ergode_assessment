export class ApiError extends Error {
  constructor(status, message, details = null) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

async function request(path, options = {}) {
  const res = await fetch(path, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'fetch',
      ...(options.headers || {}),
    },
    ...options,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detailMsg = Array.isArray(data.details)
      ? data.details.map((d) => `${d.field}: ${d.message}`).join('; ')
      : null;
    throw new ApiError(res.status, detailMsg || data.error || `Request failed (${res.status})`, data.details);
  }
  return data;
}

export const api = {
  // Auth
  me: () => request('/api/auth/me'),
  login: (body) => request('/api/auth/login', { method: 'POST', body }),
  register: (body) => request('/api/auth/register', { method: 'POST', body }),
  logout: () => request('/api/auth/logout', { method: 'POST' }),

  // Tickets
  listTickets: (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== '')
    ).toString();
    return request(`/api/tickets${qs ? `?${qs}` : ''}`);
  },
  getTicket: (id) => request(`/api/tickets/${id}`),
  createTicket: (body) => request('/api/tickets', { method: 'POST', body }),
  updateTicket: (id, body) => request(`/api/tickets/${id}`, { method: 'PATCH', body }),
  addComment: (id, body) => request(`/api/tickets/${id}/comments`, { method: 'POST', body }),

  // Agent views
  listAgents: () => request('/api/agents'),
  getDashboard: () => request('/api/dashboard'),
  listNotifications: () => request('/api/notifications'),

  // AI
  classifyTicket: (body) => request('/api/ai/classify', { method: 'POST', body }),
  summarizeTicket: (id) => request(`/api/ai/tickets/${id}/summarize`, { method: 'POST' }),
  suggestReply: (id) => request(`/api/ai/tickets/${id}/suggest-reply`, { method: 'POST' }),
};
