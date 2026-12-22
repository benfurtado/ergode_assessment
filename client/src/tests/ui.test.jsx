import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { AuthView } from '../components/AuthView.jsx';
import { TicketList } from '../components/TicketList.jsx';
import { TicketFormModal } from '../components/TicketFormModal.jsx';
import { TicketDetail } from '../components/TicketDetail.jsx';
import { api } from '../lib/api.js';

vi.mock('../lib/api.js', () => ({
  api: {
    login: vi.fn(),
    register: vi.fn(),
    classifyTicket: vi.fn(),
    createTicket: vi.fn(),
    getTicket: vi.fn(),
    updateTicket: vi.fn(),
    addComment: vi.fn(),
    summarizeTicket: vi.fn(),
    suggestReply: vi.fn(),
  },
}));

const SAMPLE_TICKETS = [
  {
    id: 1,
    subject: 'Double charge on invoice',
    category: 'Billing',
    priority: 'High',
    status: 'Open',
    customer_name: 'Alex Rivera',
    assignee_name: 'Samira Patel',
    updated_at: '2026-12-20 11:30:00',
  },
  {
    id: 2,
    subject: 'Webhook 502 error',
    category: 'Technical',
    priority: 'Urgent',
    status: 'In Progress',
    customer_name: 'Alex Rivera',
    assignee_name: null,
    updated_at: '2026-12-21 08:40:00',
  },
];

beforeEach(() => {
  vi.clearAllMocks();
});

describe('AuthView UI', () => {
  it('shows error alert when login fails and fills demo credentials', async () => {
    api.login.mockRejectedValueOnce(new Error('Invalid email or password'));
    render(<AuthView onAuth={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /Customer Demo/i }));
    expect(screen.getByLabelText(/Email/i)).toHaveValue('customer@example.com');

    const signInButtons = screen.getAllByRole('button', { name: /^Sign In$/i });
    fireEvent.click(signInButtons[signInButtons.length - 1]);
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
  });
});

describe('TicketList Kanban & Drag-and-Drop UI', () => {
  const defaultProps = {
    tickets: SAMPLE_TICKETS,
    filters: { q: '', status: '', priority: '', category: '', assignee: '' },
    onFilterChange: vi.fn(),
    agents: [{ id: 3, name: 'Samira Patel' }],
    onSelectTicket: vi.fn(),
  };

  it('switches between By priority, Status board, and Table view', () => {
    render(<TicketList {...defaultProps} isAgent={true} onMoveTicket={vi.fn()} />);

    // Default is By priority
    expect(screen.getByText('Double charge on invoice')).toBeInTheDocument();

    // Switch to Status board
    fireEvent.click(screen.getByRole('button', { name: /Status board/i }));
    expect(document.querySelector('[data-column="Resolved"]')).toBeInTheDocument();

    // Switch to Table view
    fireEvent.click(screen.getByRole('button', { name: /Table view/i }));
    expect(screen.getByRole('table')).toBeInTheDocument();
  });

  it('allows agents to drag-and-drop a ticket into another priority or status column', () => {
    const onMoveTicket = vi.fn();
    render(<TicketList {...defaultProps} isAgent={true} onMoveTicket={onMoveTicket} />);

    // Drag ticket #1 (High) into Urgent column via Pointer Events
    const card = screen.getByText('Double charge on invoice').closest('[data-ticket-id]');
    const urgentColumn = document.querySelector('[data-column="Urgent"]');
    document.elementsFromPoint = vi.fn(() => [urgentColumn]);

    fireEvent.pointerDown(card, { button: 0, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(window, { clientX: 100, clientY: 100 });
    fireEvent.pointerUp(window, { clientX: 100, clientY: 100 });

    expect(onMoveTicket).toHaveBeenCalledWith(1, { priority: 'Urgent' });

    // Switch to Status board and drag ticket #1 (Open) into Resolved column
    fireEvent.click(screen.getByRole('button', { name: /Status board/i }));
    const cardInStatus = screen.getByText('Double charge on invoice').closest('[data-ticket-id]');
    const resolvedColumn = document.querySelector('[data-column="Resolved"]');
    document.elementsFromPoint = vi.fn(() => [resolvedColumn]);

    fireEvent.pointerDown(cardInStatus, { button: 0, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(window, { clientX: 120, clientY: 120 });
    fireEvent.pointerUp(window, { clientX: 120, clientY: 120 });

    expect(onMoveTicket).toHaveBeenCalledWith(1, { status: 'Resolved' });
  });

  it('disables dragging for customers', () => {
    const onMoveTicket = vi.fn();
    render(<TicketList {...defaultProps} isAgent={false} onMoveTicket={onMoveTicket} />);
    const card = screen.getByText('Double charge on invoice').closest('[data-ticket-id]');
    const urgentColumn = document.querySelector('[data-column="Urgent"]');
    document.elementsFromPoint = vi.fn(() => [urgentColumn]);

    fireEvent.pointerDown(card, { button: 0, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(window, { clientX: 100, clientY: 100 });
    fireEvent.pointerUp(window, { clientX: 100, clientY: 100 });

    expect(onMoveTicket).not.toHaveBeenCalled();
  });
});

describe('TicketFormModal AI Triage UI', () => {
  it('shows AI suggestion badge and updates category/priority for human review', async () => {
    api.classifyTicket.mockResolvedValueOnce({
      suggestion: {
        category: 'Billing',
        priority: 'High',
        reason: 'Matched billing keywords.',
        provider: 'Local Fallback',
      },
    });

    render(<TicketFormModal onClose={vi.fn()} onCreated={vi.fn()} />);
    fireEvent.change(screen.getByLabelText(/Subject/i), {
      target: { value: 'Duplicate invoice charge' },
    });
    fireEvent.change(screen.getByLabelText(/Description/i), {
      target: { value: 'I was charged twice on my card today.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Suggest/i }));

    expect(await screen.findByText(/AI Suggestion — Review & Edit/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Category/i)).toHaveValue('Billing');
    expect(screen.getByLabelText(/Priority/i)).toHaveValue('High');
  });
});

describe('TicketDetail Agent AI & Internal Notes UI', () => {
  it('renders internal note badge and loads AI suggested reply into editable textarea', async () => {
    api.getTicket.mockResolvedValueOnce({
      ticket: {
        id: 1,
        subject: 'Double charge on invoice',
        description: 'Charged twice.',
        category: 'Billing',
        priority: 'High',
        status: 'Open',
        customer_name: 'Alex Rivera',
        assignee_id: null,
        created_at: '2026-12-20 09:15:00',
      },
      comments: [
        {
          id: 10,
          author_name: 'Samira Patel',
          author_role: 'agent',
          body: 'Internal check: refund initiated.',
          is_internal: true,
          created_at: '2026-12-20 10:00:00',
        },
      ],
      history: [],
    });
    api.suggestReply.mockResolvedValueOnce({
      result: {
        draft: 'Hi Alex, we are processing your refund now.',
        provider: 'Local Fallback',
        isFallback: true,
      },
    });

    render(
      <TicketDetail
        ticketId={1}
        user={{ id: 3, name: 'Samira Patel', role: 'agent' }}
        agents={[{ id: 3, name: 'Samira Patel' }]}
        onBack={vi.fn()}
        onUpdated={vi.fn()}
      />
    );

    expect(await screen.findByText(/Internal Note \(Agents Only\)/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /AI Suggest Reply/i }));
    await waitFor(() => {
      expect(screen.getByText(/AI Suggested Draft/i)).toBeInTheDocument();
    });
    expect(screen.getByPlaceholderText(/Write a reply/i)).toHaveValue(
      'Hi Alex, we are processing your refund now.'
    );
  });
});
