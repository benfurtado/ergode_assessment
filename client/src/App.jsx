import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, BarChart3, ChevronRight, LifeBuoy, LogOut, Plus, Ticket, X } from 'lucide-react';
import { api } from './lib/api.js';
import { LandingView } from './components/LandingView.jsx';
import { AuthView } from './components/AuthView.jsx';
import { DashboardView } from './components/DashboardView.jsx';
import { TicketList } from './components/TicketList.jsx';
import { TicketDetail } from './components/TicketDetail.jsx';
import { TicketFormModal } from './components/TicketFormModal.jsx';
import { Alert, Badge, Button, ModalDialog } from './components/ui.jsx';

const INITIAL_FILTERS = { q: '', status: '', priority: '', category: '', assignee: '' };

export default function App() {
  const [user, setUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [showAuth, setShowAuth] = useState(false);

  const [tab, setTab] = useState('tickets');
  const [ticketStack, setTicketStack] = useState([]);
  const [createModalPriority, setCreateModalPriority] = useState(null); // null = closed, string = open with default priority

  const [tickets, setTickets] = useState([]);
  const [agents, setAgents] = useState([]);
  const [dashboard, setDashboard] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .me()
      .then((res) => setUser(res.user))
      .catch(() => setUser(null))
      .finally(() => setAuthChecked(true));
  }, []);

  const loadData = useCallback(async () => {
    if (!user) return;
    setError('');
    try {
      const promises = [api.listTickets(filters)];
      if (user.role === 'agent') {
        promises.push(api.listAgents(), api.getDashboard(), api.listNotifications());
      }
      const [ticketRes, agentRes, dashRes, notifRes] = await Promise.all(promises);
      setTickets(ticketRes.tickets);
      if (agentRes) setAgents(agentRes.agents);
      if (dashRes) setDashboard(dashRes);
      if (notifRes) setNotifications(notifRes.notifications);
    } catch (err) {
      setError(err.message);
    }
  }, [user, filters]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleQuickUpdate(ticketId, patch) {
    setError('');
    const prevTickets = tickets;
    setTickets((curr) =>
      curr.map((t) => (t.id === ticketId ? { ...t, ...patch } : t))
    );
    try {
      await api.updateTicket(ticketId, patch);
      loadData();
    } catch (err) {
      setTickets(prevTickets);
      setError(err.message);
    }
  }

  const activeTicket = ticketStack[ticketStack.length - 1] || null;

  function openRootTicket(ticket) {
    const item = typeof ticket === 'object' ? { id: ticket.id, subject: ticket.subject } : { id: ticket, subject: `Ticket #${ticket}` };
    setTicketStack([item]);
  }

  function pushSubtask(subtask) {
    setTicketStack((prev) => [...prev, { id: subtask.id, subject: subtask.subject }]);
  }

  function popTicket() {
    setTicketStack((prev) => prev.slice(0, -1));
  }

  async function handleLogout() {
    try {
      await api.logout();
    } finally {
      setUser(null);
      setTicketStack([]);
      setTab('tickets');
      setFilters(INITIAL_FILTERS);
    }
  }

  if (!authChecked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#191919] text-sm text-[#9b9b9b]">
        Loading...
      </div>
    );
  }

  if (!user) {
    return showAuth ? (
      <AuthView onAuth={(u) => setUser(u)} onBack={() => setShowAuth(false)} />
    ) : (
      <LandingView onSignIn={() => setShowAuth(true)} />
    );
  }

  const isAgent = user.role === 'agent';

  return (
    <div className="flex min-h-screen bg-[#191919] text-[#e6e6e6]">
      {/* Notion-style Left Sidebar */}
      <aside className="hidden w-60 shrink-0 flex-col border-r border-[#2b2b2b] bg-[#202020] p-3 md:flex">
        <div className="flex items-center gap-2 px-2 py-1.5">
          <div className="flex h-6 w-6 items-center justify-center rounded-md bg-[#2383e2] text-white">
            <LifeBuoy className="h-3.5 w-3.5" />
          </div>
          <span className="text-sm font-semibold text-[#f0f0f0]">SupportDesk AI</span>
        </div>

        <div className="mt-4 px-2 text-[11px] font-semibold uppercase tracking-wider text-[#7a7a7a]">
          Workspace
        </div>
        <nav className="mt-1.5 space-y-1">
          <button
            type="button"
            onClick={() => {
              setTicketStack([]);
              setTab('tickets');
            }}
            className={`flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-sm font-medium transition ${
              tab === 'tickets'
                ? 'bg-[#2c2c2c] text-white'
                : 'text-[#a3a3a3] hover:bg-[#272727] hover:text-[#e6e6e6]'
            }`}
          >
            <Ticket className="h-4 w-4" />
            {isAgent ? 'Support Board' : 'My Tickets'}
          </button>

          {isAgent && (
            <button
              type="button"
              onClick={() => {
                setTicketStack([]);
                setTab('dashboard');
              }}
              className={`flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-sm font-medium transition ${
                tab === 'dashboard'
                  ? 'bg-[#2c2c2c] text-white'
                  : 'text-[#a3a3a3] hover:bg-[#272727] hover:text-[#e6e6e6]'
              }`}
            >
              <BarChart3 className="h-4 w-4" />
              Dashboard
            </button>
          )}
        </nav>

        <div className="mt-auto space-y-3 border-t border-[#2b2b2b] pt-3">
          <Button variant="secondary" className="w-full" onClick={() => setCreateModalPriority('Medium')}>
            <Plus className="h-4 w-4" /> New Ticket
          </Button>
          <div className="flex items-center justify-between px-1">
            <div className="min-w-0">
              <div className="truncate text-xs font-medium text-[#e6e6e6]">{user.name}</div>
              <Badge tone={isAgent ? 'emerald' : 'blue'} className="mt-0.5">
                {isAgent ? 'Agent' : 'Customer'}
              </Badge>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              title="Sign Out"
              className="rounded-md p-1.5 text-[#9b9b9b] hover:bg-[#2c2c2c] hover:text-white"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar (mobile nav + breadcrumb) */}
        <header className="flex items-center justify-between border-b border-[#2b2b2b] bg-[#191919] px-6 py-3">
          <div className="flex items-center gap-3 text-xs text-[#9b9b9b]">
            <span className="font-medium text-[#e6e6e6]">
              {tab === 'dashboard'
                ? 'Dashboard'
                : isAgent
                ? 'Support Board'
                : 'My Tickets'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" onClick={() => setCreateModalPriority('Medium')}>
              <Plus className="h-3.5 w-3.5" /> New
            </Button>
            <Button variant="secondary" size="sm" className="md:hidden" onClick={handleLogout}>
              <LogOut className="h-3.5 w-3.5" />
            </Button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-6 py-6">
          {error && (
            <div className="mb-4">
              <Alert type="error" onDismiss={() => setError('')}>
                {error}
              </Alert>
            </div>
          )}

          {tab === 'dashboard' && isAgent ? (
            <DashboardView stats={dashboard} notifications={notifications} />
          ) : (
            <div className="space-y-5">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-white">
                  {isAgent ? 'Support Board' : 'My Support Tickets'}
                </h1>
                <p className="mt-1 text-xs text-[#8a8a8a]">
                  {isAgent
                    ? 'Triage, assign, and resolve customer requests across board and table views.'
                    : 'Create and track your support requests.'}
                </p>
              </div>

              <TicketList
                tickets={tickets}
                filters={filters}
                onFilterChange={setFilters}
                agents={agents}
                isAgent={isAgent}
                onSelectTicket={(ticket) => openRootTicket(ticket)}
                onMoveTicket={handleQuickUpdate}
                onQuickCreate={(priority) => setCreateModalPriority(priority || 'Medium')}
                onNewTicket={
                  <Button size="sm" onClick={() => setCreateModalPriority('Medium')}>
                    <Plus className="h-4 w-4" /> Create Ticket
                  </Button>
                }
              />
            </div>
          )}
        </main>
      </div>

      {/* Native <dialog> Notion-style Ticket Modal with Breadcrumb History & Sub-task Stack */}
      <ModalDialog
        open={Boolean(activeTicket)}
        onClose={() => setTicketStack([])}
        ariaLabel={activeTicket ? `Ticket #${activeTicket.id} ${activeTicket.subject}` : 'Ticket details'}
        className="max-w-5xl"
      >
        {activeTicket && (
          <div className="flex max-h-[90vh] w-full flex-col overflow-hidden rounded-xl border border-[#343434] bg-[#1e1e1e] shadow-2xl">
            {/* Modal Top Bar: Back + Breadcrumb History + Close */}
            <div className="flex items-center justify-between gap-3 border-b border-[#2f2f2f] bg-[#242424] px-4 py-2.5">
              <div className="flex min-w-0 items-center gap-1.5 overflow-x-auto text-xs">
                {ticketStack.length > 1 && (
                  <button
                    type="button"
                    onClick={popTicket}
                    aria-label="Go back"
                    className="mr-1 inline-flex shrink-0 items-center gap-1 rounded-md border border-[#383838] bg-[#2c2c2c] px-2 py-1 text-xs font-medium text-[#e6e6e6] hover:bg-[#363636]"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" /> Back
                  </button>
                )}
                <nav aria-label="Ticket hierarchy" className="flex items-center gap-1 text-[#9b9b9b]">
                  {ticketStack.map((item, idx) => {
                    const isLast = idx === ticketStack.length - 1;
                    return (
                      <React.Fragment key={`${item.id}-${idx}`}>
                        {idx > 0 && <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#666]" />}
                        <button
                          type="button"
                          onClick={() => setTicketStack((s) => s.slice(0, idx + 1))}
                          className={`max-w-[200px] truncate rounded px-1.5 py-0.5 transition ${
                            isLast
                              ? 'font-semibold text-white'
                              : 'hover:bg-[#323232] hover:text-[#e6e6e6]'
                          }`}
                          title={`#${item.id} ${item.subject}`}
                        >
                          #{item.id} {item.subject}
                        </button>
                      </React.Fragment>
                    );
                  })}
                </nav>
              </div>
              <button
                type="button"
                onClick={() => setTicketStack([])}
                aria-label="Close modal"
                className="shrink-0 rounded-md p-1 text-[#8a8a8a] hover:bg-[#323232] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              <TicketDetail
                ticketId={activeTicket.id}
                user={user}
                agents={agents}
                onOpenSubtask={pushSubtask}
                onUpdated={loadData}
              />
            </div>
          </div>
        )}
      </ModalDialog>

      {createModalPriority && (
        <TicketFormModal
          defaultPriority={createModalPriority}
          onClose={() => setCreateModalPriority(null)}
          onCreated={(ticket) => {
            setCreateModalPriority(null);
            loadData();
            openRootTicket(ticket);
          }}
        />
      )}
    </div>
  );
}
