import React, { useEffect, useState } from 'react';
import { ChevronRight, Clock, ListTree, Lock, MessageSquare, Plus, Send, Sparkles } from 'lucide-react';
import { api } from '../lib/api.js';
import {
  CATEGORIES,
  PRIORITIES,
  PRIORITY_TONE,
  STATUSES,
  STATUS_TONE,
  formatDateTime,
} from '../lib/constants.js';
import { Alert, Badge, Button, Card, SelectField } from './ui.jsx';

export function TicketDetail({ ticketId, user, agents, onOpenSubtask, onUpdated }) {
  const isAgent = user.role === 'agent';
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [replyBody, setReplyBody] = useState('');
  const [isInternal, setIsInternal] = useState(false);
  const [sending, setSending] = useState(false);

  const [subtaskSubject, setSubtaskSubject] = useState('');
  const [addingSubtask, setAddingSubtask] = useState(false);

  const [aiSummary, setAiSummary] = useState(null);
  const [aiSummaryLoading, setAiSummaryLoading] = useState(false);
  const [aiReplyMeta, setAiReplyMeta] = useState(null);
  const [aiReplyLoading, setAiReplyLoading] = useState(false);

  async function loadTicket() {
    setError('');
    try {
      const res = await api.getTicket(ticketId);
      setData(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setLoading(true);
    setAiSummary(null);
    setAiReplyMeta(null);
    setReplyBody('');
    setIsInternal(false);
    loadTicket();
  }, [ticketId]);

  async function handleFieldUpdate(patch) {
    setError('');
    setNotice('');
    try {
      await api.updateTicket(ticketId, patch);
      await loadTicket();
      onUpdated();
      setNotice('Ticket updated and logged in history.');
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleAddComment(e) {
    e.preventDefault();
    if (!replyBody.trim()) return;
    setSending(true);
    setError('');
    try {
      await api.addComment(ticketId, {
        body: replyBody.trim(),
        is_internal: isAgent ? isInternal : false,
      });
      setReplyBody('');
      setAiReplyMeta(null);
      await loadTicket();
      onUpdated();
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  }

  async function handleSummarize() {
    setAiSummaryLoading(true);
    setError('');
    try {
      const { result } = await api.summarizeTicket(ticketId);
      setAiSummary(result);
    } catch (err) {
      setError(err.message);
    } finally {
      setAiSummaryLoading(false);
    }
  }

  async function handleSuggestReply() {
    setAiReplyLoading(true);
    setError('');
    try {
      const { result } = await api.suggestReply(ticketId);
      setIsInternal(false);
      setReplyBody(result.draft);
      setAiReplyMeta({ provider: result.provider, isFallback: result.isFallback });
    } catch (err) {
      setError(err.message);
    } finally {
      setAiReplyLoading(false);
    }
  }

  async function handleAddSubtask(e) {
    e.preventDefault();
    const title = subtaskSubject.trim();
    if (title.length < 3 || !data?.ticket) return;
    setAddingSubtask(true);
    setError('');
    try {
      await api.createTicket({
        subject: title,
        description: `Sub-task of #${data.ticket.id}: ${data.ticket.subject}`,
        category: data.ticket.category,
        priority: data.ticket.priority,
        parent_id: data.ticket.id,
      });
      setSubtaskSubject('');
      await loadTicket();
      onUpdated();
    } catch (err) {
      setError(err.message);
    } finally {
      setAddingSubtask(false);
    }
  }

  if (loading) {
    return <p className="py-12 text-center text-sm text-[#8a8a8a]">Loading ticket...</p>;
  }

  if (!data) {
    return <Alert type="error">{error || 'Ticket could not be loaded.'}</Alert>;
  }

  const { ticket, comments, history, subtasks = [] } = data;

  return (
    <div className="space-y-5">
      {isAgent && (
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            variant="ai"
            size="sm"
            disabled={aiSummaryLoading}
            onClick={handleSummarize}
          >
            <Sparkles className="h-3.5 w-3.5" />
            {aiSummaryLoading ? 'Summarizing...' : 'AI Summarize'}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={aiReplyLoading}
            onClick={handleSuggestReply}
          >
            <Sparkles className="h-3.5 w-3.5 text-[#b794f4]" />
            {aiReplyLoading ? 'Drafting...' : 'AI Suggest Reply'}
          </Button>
        </div>
      )}

      {error && (
        <Alert type="error" onDismiss={() => setError('')}>
          {error}
        </Alert>
      )}
      {notice && (
        <Alert type="success" onDismiss={() => setNotice('')}>
          {notice}
        </Alert>
      )}

      {aiSummary && (
        <Card className="border-[#3f2e54] bg-[#2c213a]/50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge tone="purple">AI Summary — Suggestion</Badge>
            <span className="text-xs text-[#9b9b9b]">{aiSummary.provider}</span>
          </div>
          <pre className="mt-2 whitespace-pre-wrap font-sans text-sm text-[#e6e6e6]">
            {aiSummary.summary}
          </pre>
        </Card>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Card className="p-5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-[#7a7a7a]">#{ticket.id}</span>
              <Badge tone={STATUS_TONE[ticket.status]}>{ticket.status}</Badge>
              <Badge tone={PRIORITY_TONE[ticket.priority]}>{ticket.priority}</Badge>
              <Badge tone="slate">{ticket.category}</Badge>
            </div>
            <h2 className="mt-2 text-xl font-bold text-white">{ticket.subject}</h2>
            <p className="mt-1 text-xs text-[#8a8a8a]">
              Opened by <span className="font-medium text-[#d4d4d4]">{ticket.customer_name}</span>{' '}
              on {formatDateTime(ticket.created_at)}
            </p>
            <p className="mt-4 whitespace-pre-wrap text-sm leading-relaxed text-[#d4d4d4]">
              {ticket.description}
            </p>
          </Card>

          {/* Sub-tasks Section */}
          <Card className="p-5">
            <div className="flex items-center justify-between border-b border-[#2f2f2f] pb-3">
              <div className="flex items-center gap-2">
                <ListTree className="h-4 w-4 text-[#6cb4ee]" />
                <h3 className="text-sm font-semibold text-white">
                  Sub-tasks ({subtasks.length})
                </h3>
              </div>
            </div>

            <div className="mt-3 space-y-2">
              {subtasks.length === 0 ? (
                <p className="text-xs text-[#7a7a7a]">No sub-tasks yet.</p>
              ) : (
                subtasks.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => onOpenSubtask?.(st)}
                    className="flex w-full items-center justify-between gap-3 rounded-lg border border-[#323232] bg-[#252525] px-3 py-2.5 text-left transition hover:border-[#4b4b4b] hover:bg-[#2c2c2c]"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-[#f0f0f0]">
                        <span className="mr-1.5 text-xs text-[#7a7a7a]">#{st.id}</span>
                        {st.subject}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Badge tone={STATUS_TONE[st.status]}>{st.status}</Badge>
                      <Badge tone={PRIORITY_TONE[st.priority]}>{st.priority}</Badge>
                      <ChevronRight className="h-4 w-4 text-[#7a7a7a]" />
                    </div>
                  </button>
                ))
              )}
            </div>

            <form onSubmit={handleAddSubtask} className="mt-3 flex gap-2">
              <input
                type="text"
                minLength={3}
                maxLength={160}
                value={subtaskSubject}
                onChange={(e) => setSubtaskSubject(e.target.value)}
                placeholder="Add a sub-task..."
                className="flex-1 rounded-md border border-[#383838] bg-[#262626] px-3 py-1.5 text-xs text-white placeholder-[#7a7a7a] focus:border-[#2383e2] focus:outline-none"
              />
              <Button type="submit" variant="secondary" size="sm" disabled={addingSubtask || subtaskSubject.trim().length < 3}>
                <Plus className="h-3.5 w-3.5" /> Add
              </Button>
            </form>
          </Card>

          <Card className="p-5">
            <div className="flex items-center gap-2 border-b border-[#2f2f2f] pb-3">
              <MessageSquare className="h-4 w-4 text-[#6cb4ee]" />
              <h3 className="text-sm font-semibold text-white">
                Conversation ({comments.length})
              </h3>
            </div>

            <div className="mt-4 space-y-3">
              {comments.length === 0 ? (
                <p className="text-xs text-[#7a7a7a]">No replies yet.</p>
              ) : (
                comments.map((c) => (
                  <div
                    key={c.id}
                    className={`rounded-lg border p-3.5 text-sm ${
                      c.is_internal
                        ? 'border-[#4d3c20] bg-[#362b19]/50'
                        : c.author_role === 'agent'
                        ? 'border-[#263d54] bg-[#1c2b3a]/40'
                        : 'border-[#333333] bg-[#252525]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-white">{c.author_name}</span>
                        <Badge tone={c.author_role === 'agent' ? 'blue' : 'slate'}>
                          {c.author_role === 'agent' ? 'Support Agent' : 'Customer'}
                        </Badge>
                        {c.is_internal && (
                          <Badge tone="amber">
                            <Lock className="h-3 w-3" /> Internal Note (Agents Only)
                          </Badge>
                        )}
                      </div>
                      <span className="text-xs text-[#7a7a7a]">{formatDateTime(c.created_at)}</span>
                    </div>
                    <p className="mt-2 whitespace-pre-wrap text-[#dcdcdc]">{c.body}</p>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleAddComment} className="mt-5 space-y-3 border-t border-[#2f2f2f] pt-4">
              {isAgent && (
                <div className="flex items-center gap-4 text-xs">
                  <label className="flex cursor-pointer items-center gap-1.5 font-medium text-[#d4d4d4]">
                    <input
                      type="radio"
                      name="visibility"
                      checked={!isInternal}
                      onChange={() => setIsInternal(false)}
                    />
                    Customer-Visible Reply
                  </label>
                  <label className="flex cursor-pointer items-center gap-1.5 font-medium text-[#eab354]">
                    <input
                      type="radio"
                      name="visibility"
                      checked={isInternal}
                      onChange={() => setIsInternal(true)}
                    />
                    <Lock className="h-3.5 w-3.5" /> Internal Agent Note
                  </label>
                </div>
              )}

              {aiReplyMeta && (
                <div className="flex items-center justify-between rounded-md border border-[#3f2e54] bg-[#2c213a]/60 px-3 py-1.5 text-xs text-[#d6bcfa]">
                  <span>
                    <strong>AI Suggested Draft</strong> — review and edit before sending.
                  </span>
                  <span className="text-[#a78bfa]">{aiReplyMeta.provider}</span>
                </div>
              )}

              <textarea
                rows={4}
                required
                value={replyBody}
                onChange={(e) => setReplyBody(e.target.value)}
                placeholder={
                  isInternal
                    ? 'Write an internal note visible only to support agents...'
                    : 'Write a reply...'
                }
                className={`w-full rounded-md border px-3 py-2 text-sm text-white placeholder-[#7a7a7a] focus:outline-none ${
                  isInternal
                    ? 'border-[#4d3c20] bg-[#2a2319] focus:border-[#eab354]'
                    : 'border-[#383838] bg-[#262626] focus:border-[#2383e2]'
                }`}
              />

              <div className="flex justify-end">
                <Button type="submit" disabled={sending || !replyBody.trim()}>
                  <Send className="h-3.5 w-3.5" />
                  {sending
                    ? 'Posting...'
                    : isInternal
                    ? 'Add Internal Note'
                    : 'Send Reply'}
                </Button>
              </div>
            </form>
          </Card>
        </div>

        <div className="space-y-5">
          {isAgent && (
            <Card className="space-y-3 p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[#8a8a8a]">
                Properties
              </h3>
              <SelectField
                id="manage-status"
                label="Status"
                value={ticket.status}
                onChange={(status) => handleFieldUpdate({ status })}
                options={STATUSES}
              />
              <SelectField
                id="manage-priority"
                label="Priority"
                value={ticket.priority}
                onChange={(priority) => handleFieldUpdate({ priority })}
                options={PRIORITIES}
              />
              <SelectField
                id="manage-category"
                label="Category"
                value={ticket.category}
                onChange={(category) => handleFieldUpdate({ category })}
                options={CATEGORIES}
              />
              <SelectField
                id="manage-assignee"
                label="Assignee"
                value={ticket.assignee_id ? String(ticket.assignee_id) : ''}
                onChange={(val) =>
                  handleFieldUpdate({ assignee_id: val ? Number(val) : null })
                }
                options={agents.map((a) => ({ value: String(a.id), label: a.name }))}
                placeholder="Unassigned"
              />
            </Card>
          )}

          <Card className="p-4">
            <div className="flex items-center gap-1.5">
              <Clock className="h-4 w-4 text-[#8a8a8a]" />
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[#8a8a8a]">
                Ticket History
              </h3>
            </div>
            <ol className="mt-3 space-y-2.5 text-xs">
              {history.map((h) => (
                <li key={h.id} className="border-l-2 border-[#363636] pl-3">
                  <div className="text-[#d4d4d4]">
                    <span className="font-medium text-white">{h.actor_name}</span>{' '}
                    {h.old_value ? (
                      <>
                        changed <span className="font-medium">{h.field}</span> from{' '}
                        <span className="text-[#8a8a8a]">{h.old_value}</span> to{' '}
                        <span className="font-semibold text-white">{h.new_value}</span>
                      </>
                    ) : (
                      <>
                        set <span className="font-medium">{h.field}</span> to{' '}
                        <span className="font-semibold text-white">{h.new_value}</span>
                      </>
                    )}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#6f6f6f]">
                    {formatDateTime(h.created_at)}
                  </div>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
    </div>
  );
}
