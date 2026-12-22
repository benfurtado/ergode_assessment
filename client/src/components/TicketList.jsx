import React, { useEffect, useRef, useState } from 'react';
import { Columns3, Flame, Plus, Search, Table2, Users, X } from 'lucide-react';
import {
  CATEGORIES,
  PRIORITIES,
  PRIORITY_TONE,
  STATUSES,
  STATUS_TONE,
  formatDateTime,
} from '../lib/constants.js';
import { Badge, Card, EmptyState, SelectField } from './ui.jsx';

const COLUMN_TINTS = {
  Urgent: 'bg-[#2a1c1e] border-[#42272b]',
  High: 'bg-[#2a2319] border-[#423420]',
  Medium: 'bg-[#1a2430] border-[#26384d]',
  Low: 'bg-[#222222] border-[#333333]',
  Open: 'bg-[#1a2430] border-[#26384d]',
  'In Progress': 'bg-[#2a2319] border-[#423420]',
  Resolved: 'bg-[#192820] border-[#243d30]',
  Closed: 'bg-[#222222] border-[#333333]',
};

export function TicketList({
  tickets,
  filters,
  onFilterChange,
  agents,
  isAgent,
  onSelectTicket,
  onMoveTicket,
  onQuickCreate,
  onNewTicket,
}) {
  const [view, setView] = useState('priority'); // 'priority' | 'status' | 'assignee' | 'table'
  const [dragState, setDragState] = useState(null); // { ticket, x, y, offsetX, offsetY, width }
  const [dragOverCol, setDragOverCol] = useState(null);
  const pointerStartRef = useRef(null);
  const justDraggedRef = useRef(false);

  const hasActiveFilters = Boolean(
    filters.q || filters.status || filters.priority || filters.category || filters.assignee
  );

  const boardColumns =
    view === 'priority'
      ? ['Urgent', 'High', 'Medium', 'Low']
      : view === 'assignee'
      ? ['Unassigned', ...agents.map((a) => a.name)]
      : STATUSES;
  const groupField =
    view === 'priority' ? 'priority' : view === 'assignee' ? 'assignee' : 'status';
  const toneMap = view === 'priority' ? PRIORITY_TONE : view === 'status' ? STATUS_TONE : {};

  function getInitials(name) {
    return name
      .split(' ')
      .map((p) => p[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();
  }

  function commitMove(ticketId, targetCol) {
    if (!isAgent || !onMoveTicket || !targetCol) return;
    const ticket = tickets.find((t) => t.id === ticketId);
    if (!ticket) return;
    if (groupField === 'assignee') {
      const targetAgent = targetCol === 'Unassigned' ? null : agents.find((a) => a.name === targetCol);
      const nextId = targetAgent ? targetAgent.id : null;
      if ((ticket.assignee_id || null) === nextId) return;
      onMoveTicket(ticketId, { assignee_id: nextId });
      return;
    }
    if (ticket[groupField] === targetCol) return;
    onMoveTicket(ticketId, { [groupField]: targetCol });
  }

  useEffect(() => {
    if (!isAgent) return;

    function findColumnAt(clientX, clientY) {
      if (typeof document.elementsFromPoint !== 'function') return null;
      const els = document.elementsFromPoint(clientX, clientY);
      for (const el of els) {
        const colEl = el.closest?.('[data-column]');
        if (colEl) return colEl.getAttribute('data-column');
      }
      return null;
    }

    function onPointerMove(e) {
      const start = pointerStartRef.current;
      if (!start) return;
      const dx = e.clientX - start.startX;
      const dy = e.clientY - start.startY;
      if (!start.dragging && Math.hypot(dx, dy) < 6) return;

      start.dragging = true;
      setDragState({
        ticket: start.ticket,
        x: e.clientX - start.offsetX,
        y: e.clientY - start.offsetY,
        width: start.width,
      });
      setDragOverCol(findColumnAt(e.clientX, e.clientY));
    }

    function onPointerUp(e) {
      const start = pointerStartRef.current;
      if (!start) return;
      pointerStartRef.current = null;
      if (start.dragging) {
        justDraggedRef.current = true;
        setTimeout(() => {
          justDraggedRef.current = false;
        }, 0);
        const targetCol = findColumnAt(e.clientX, e.clientY);
        commitMove(start.ticket.id, targetCol);
      }
      setDragState(null);
      setDragOverCol(null);
    }

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };
  }, [isAgent, tickets, groupField, onMoveTicket]);

  return (
    <div className="space-y-4">
      {/* Notion-style View Switcher + Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2f2f2f] pb-3">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setView('table')}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
              view === 'table'
                ? 'bg-[#2c2c2c] text-[#ffffff]'
                : 'text-[#9b9b9b] hover:bg-[#252525] hover:text-[#e6e6e6]'
            }`}
          >
            <Table2 className="h-3.5 w-3.5" /> Table view
          </button>
          <button
            type="button"
            onClick={() => setView('priority')}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
              view === 'priority'
                ? 'bg-[#2c2c2c] text-[#ffffff]'
                : 'text-[#9b9b9b] hover:bg-[#252525] hover:text-[#e6e6e6]'
            }`}
          >
            <Flame className="h-3.5 w-3.5" /> By priority
          </button>
          <button
            type="button"
            onClick={() => setView('status')}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
              view === 'status'
                ? 'bg-[#2c2c2c] text-[#ffffff]'
                : 'text-[#9b9b9b] hover:bg-[#252525] hover:text-[#e6e6e6]'
            }`}
          >
            <Columns3 className="h-3.5 w-3.5" /> Status board
          </button>
          {isAgent && (
            <button
              type="button"
              onClick={() => setView('assignee')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
                view === 'assignee'
                  ? 'bg-[#2c2c2c] text-[#ffffff]'
                  : 'text-[#9b9b9b] hover:bg-[#252525] hover:text-[#e6e6e6]'
              }`}
            >
              <Users className="h-3.5 w-3.5" /> By assignee
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Jira-style quick assignee avatar filter pills */}
          {isAgent && agents.length > 0 && (
            <div className="flex items-center gap-1" aria-label="Quick assignee filter">
              <button
                type="button"
                title="Unassigned"
                onClick={() =>
                  onFilterChange({
                    ...filters,
                    assignee: filters.assignee === 'unassigned' ? '' : 'unassigned',
                  })
                }
                className={`flex h-7 w-7 items-center justify-center rounded-full border text-[10px] font-semibold transition ${
                  filters.assignee === 'unassigned'
                    ? 'border-[#2383e2] bg-[#2383e2] text-white'
                    : 'border-[#383838] bg-[#262626] text-[#9b9b9b] hover:border-[#555]'
                }`}
              >
                ?
              </button>
              {agents.map((a) => {
                const active = filters.assignee === String(a.id);
                return (
                  <button
                    key={a.id}
                    type="button"
                    title={a.name}
                    onClick={() =>
                      onFilterChange({ ...filters, assignee: active ? '' : String(a.id) })
                    }
                    className={`flex h-7 w-7 items-center justify-center rounded-full border text-[10px] font-semibold transition ${
                      active
                        ? 'border-[#2383e2] bg-[#2383e2] text-white'
                        : 'border-[#383838] bg-[#262626] text-[#e6e6e6] hover:border-[#555]'
                    }`}
                  >
                    {getInitials(a.name)}
                  </button>
                );
              })}
            </div>
          )}

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#7a7a7a]" />
            <input
              id="ticket-search"
              type="search"
              value={filters.q}
              onChange={(e) => onFilterChange({ ...filters, q: e.target.value })}
              placeholder="Search tickets..."
              className="w-48 rounded-md border border-[#383838] bg-[#262626] py-1.5 pl-8 pr-2.5 text-xs text-[#e6e6e6] placeholder-[#7a7a7a] focus:border-[#2383e2] focus:outline-none"
            />
          </div>

          <SelectField
            id="filter-status"
            value={filters.status}
            onChange={(v) => onFilterChange({ ...filters, status: v })}
            options={STATUSES}
            placeholder="All Statuses"
          />

          <SelectField
            id="filter-priority"
            value={filters.priority}
            onChange={(v) => onFilterChange({ ...filters, priority: v })}
            options={PRIORITIES}
            placeholder="All Priorities"
          />

          {isAgent ? (
            <SelectField
              id="filter-assignee"
              value={filters.assignee}
              onChange={(v) => onFilterChange({ ...filters, assignee: v })}
              options={[
                { value: 'unassigned', label: 'Unassigned' },
                ...agents.map((a) => ({ value: String(a.id), label: a.name })),
              ]}
              placeholder="All Assignees"
            />
          ) : (
            <SelectField
              id="filter-category"
              value={filters.category}
              onChange={(v) => onFilterChange({ ...filters, category: v })}
              options={CATEGORIES}
              placeholder="All Categories"
            />
          )}
          {hasActiveFilters && (
            <button
              type="button"
              onClick={() =>
                onFilterChange({ q: '', status: '', priority: '', category: '', assignee: '' })
              }
              className="inline-flex items-center gap-1 rounded-md border border-[#383838] bg-[#262626] px-2.5 py-1.5 text-xs text-[#b4b4b4] hover:bg-[#303030] hover:text-white"
            >
              <X className="h-3 w-3" /> Clear filters
            </button>
          )}
        </div>
      </div>

      {tickets.length === 0 ? (
        <EmptyState
          title="No tickets found"
          description={
            isAgent
              ? 'Try adjusting your filters or wait for customers to submit new tickets.'
              : 'You have not created any tickets matching these filters yet.'
          }
          action={onNewTicket}
        />
      ) : view === 'table' ? (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#2f2f2f] bg-[#252525] text-xs font-medium text-[#9b9b9b]">
                <tr>
                  <th className="px-4 py-2.5">Ticket</th>
                  <th className="px-4 py-2.5">Category</th>
                  <th className="px-4 py-2.5">Priority</th>
                  <th className="px-4 py-2.5">Status</th>
                  {isAgent && <th className="px-4 py-2.5">Customer</th>}
                  <th className="px-4 py-2.5">Assignee</th>
                  <th className="px-4 py-2.5">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2b2b2b]">
                {tickets.map((t) => (
                  <tr
                    key={t.id}
                    onClick={() => onSelectTicket(t)}
                    className="cursor-pointer transition hover:bg-[#2a2a2a]"
                  >
                    <td className="px-4 py-3 font-medium text-[#efefef]">
                      <span className="mr-1.5 text-[#7a7a7a]">#{t.id}</span>
                      {t.subject}
                    </td>
                    <td className="px-4 py-3 text-[#b4b4b4]">{t.category}</td>
                    <td className="px-4 py-3">
                      <Badge tone={PRIORITY_TONE[t.priority]}>{t.priority}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={STATUS_TONE[t.status]}>{t.status}</Badge>
                    </td>
                    {isAgent && <td className="px-4 py-3 text-[#b4b4b4]">{t.customer_name}</td>}
                    <td className="px-4 py-3 text-[#b4b4b4]">{t.assignee_name || 'Unassigned'}</td>
                    <td className="px-4 py-3 text-xs text-[#7a7a7a]">
                      {formatDateTime(t.updated_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        /* Notion-style Kanban Board with smooth Pointer-Event Drag & Drop */
        <>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {boardColumns.map((col) => {
              const colTickets = tickets.filter((t) =>
                groupField === 'assignee'
                  ? (t.assignee_name || 'Unassigned') === col
                  : t[groupField] === col
              );
              const isOver = dragOverCol === col;
              return (
                <div
                  key={col}
                  data-column={col}
                  onDragOver={(e) => {
                    if (!isAgent) return;
                    e.preventDefault();
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const id = Number(e.dataTransfer.getData('text/plain'));
                    if (Number.isInteger(id) && id > 0) commitMove(id, col);
                  }}
                  className={`flex min-h-[220px] flex-col gap-2.5 rounded-xl border p-3 transition ${
                    COLUMN_TINTS[col] || 'border-[#2f2f2f] bg-[#202020]'
                  } ${isOver ? 'ring-2 ring-[#2383e2]' : ''}`}
                >
                  <div className="flex items-center justify-between px-1">
                    <Badge tone={toneMap[col]}>{col}</Badge>
                    <span className="text-xs font-medium text-[#8a8a8a]">{colTickets.length}</span>
                  </div>

                  <div className="space-y-2.5">
                    {colTickets.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-[#363636] py-6 text-center text-xs text-[#6f6f6f]">
                        {isAgent ? 'Drop ticket here' : 'No tickets'}
                      </div>
                    ) : (
                      colTickets.map((t) => {
                        const isDragging = dragState?.ticket.id === t.id;
                        return (
                          <div
                            key={t.id}
                            role="button"
                            tabIndex={0}
                            data-ticket-id={t.id}
                            draggable={false}
                            onDragStart={(e) => e.preventDefault()}
                            onPointerDown={(e) => {
                              if (!isAgent || e.button !== 0) return;
                              e.preventDefault();
                              const rect = e.currentTarget.getBoundingClientRect();
                              pointerStartRef.current = {
                                ticket: t,
                                startX: e.clientX,
                                startY: e.clientY,
                                offsetX: e.clientX - rect.left,
                                offsetY: e.clientY - rect.top,
                                width: rect.width,
                                dragging: false,
                              };
                            }}
                            onClick={() => {
                              if (justDraggedRef.current) return;
                              onSelectTicket(t);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                onSelectTicket(t);
                              }
                            }}
                            className={`w-full rounded-lg border border-[#343434] bg-[#242424] p-3 text-left transition hover:border-[#4b4b4b] hover:bg-[#2a2a2a] ${
                              isAgent
                                ? 'touch-none select-none cursor-grab active:cursor-grabbing'
                                : 'cursor-pointer'
                            } ${isDragging ? 'opacity-30' : ''}`}
                          >
                            <div className="text-xs text-[#7a7a7a]">#{t.id}</div>
                            <div className="mt-1 text-sm font-medium leading-snug text-[#f0f0f0]">
                              {t.subject}
                            </div>
                            <div className="mt-2.5 flex flex-wrap gap-1.5">
                              <Badge tone="slate">{t.category}</Badge>
                              {view === 'priority' ? (
                                <Badge tone={STATUS_TONE[t.status]}>{t.status}</Badge>
                              ) : (
                                <Badge tone={PRIORITY_TONE[t.priority]}>{t.priority}</Badge>
                              )}
                            </div>
                            <div className="mt-2.5 flex items-center justify-between text-[11px] text-[#8a8a8a]">
                              <span>{t.assignee_name || 'Unassigned'}</span>
                              <span>
                                {t.subtask_count > 0
                                  ? `${t.subtask_count} sub-task${t.subtask_count === 1 ? '' : 's'}`
                                  : isAgent
                                  ? t.customer_name
                                  : ''}
                              </span>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {onQuickCreate && (
                    <button
                      type="button"
                      onClick={() => onQuickCreate(view === 'priority' ? col : 'Medium')}
                      className="mt-auto flex w-full items-center justify-center gap-1 rounded-md border border-transparent py-1.5 text-xs text-[#8a8a8a] transition hover:border-[#383838] hover:bg-[#282828] hover:text-white"
                    >
                      <Plus className="h-3.5 w-3.5" /> Create
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Floating card that follows the cursor while dragging */}
          {dragState && (
            <div
              style={{
                position: 'fixed',
                left: dragState.x,
                top: dragState.y,
                width: dragState.width,
                pointerEvents: 'none',
                zIndex: 60,
              }}
              className="rounded-lg border border-[#2383e2] bg-[#2a2a2a] p-3 text-left shadow-2xl"
            >
              <div className="text-xs text-[#7a7a7a]">#{dragState.ticket.id}</div>
              <div className="mt-1 text-sm font-medium leading-snug text-white">
                {dragState.ticket.subject}
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <Badge tone="slate">{dragState.ticket.category}</Badge>
                <Badge tone={PRIORITY_TONE[dragState.ticket.priority]}>
                  {dragState.ticket.priority}
                </Badge>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
