import React, { useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import { api } from '../lib/api.js';
import { CATEGORIES, PRIORITIES } from '../lib/constants.js';
import { Alert, Badge, Button, ModalDialog, SelectField } from './ui.jsx';

export function TicketFormModal({ onClose, onCreated, defaultPriority = 'Medium' }) {
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('General');
  const [priority, setPriority] = useState(defaultPriority);
  const [aiSuggestion, setAiSuggestion] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function handleSuggest() {
    if (subject.trim().length < 2 || description.trim().length < 5) {
      setError('Enter a subject and short description first so AI can suggest category & priority.');
      return;
    }
    setError('');
    setAiLoading(true);
    try {
      const { suggestion } = await api.classifyTicket({ subject, description });
      setAiSuggestion(suggestion);
      setCategory(suggestion.category);
      setPriority(suggestion.priority);
    } catch (err) {
      setError(err.message);
    } finally {
      setAiLoading(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const { ticket } = await api.createTicket({ subject, description, category, priority });
      onCreated(ticket);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ModalDialog open={true} onClose={onClose} ariaLabel="Create Support Ticket" className="max-w-lg">
      <div className="w-full rounded-xl border border-[#343434] bg-[#202020] p-6 text-[#e6e6e6] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#2f2f2f] pb-3">
          <h2 className="text-lg font-semibold text-white">Create Support Ticket</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-[#8a8a8a] hover:bg-[#2c2c2c] hover:text-white"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div className="mt-4">
            <Alert type="error" onDismiss={() => setError('')}>
              {error}
            </Alert>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label htmlFor="ticket-subject" className="block text-xs font-medium text-[#9b9b9b]">
              Subject
            </label>
            <input
              id="ticket-subject"
              type="text"
              required
              minLength={3}
              maxLength={160}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Brief summary of the issue"
              className="mt-1 w-full rounded-md border border-[#383838] bg-[#262626] px-3 py-2 text-sm text-white placeholder-[#7a7a7a] focus:border-[#2383e2] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="ticket-desc" className="block text-xs font-medium text-[#9b9b9b]">
              Description
            </label>
            <textarea
              id="ticket-desc"
              rows={4}
              required
              minLength={10}
              maxLength={4000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe what happened, steps to reproduce, or any error messages..."
              className="mt-1 w-full rounded-md border border-[#383838] bg-[#262626] px-3 py-2 text-sm text-white placeholder-[#7a7a7a] focus:border-[#2383e2] focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-between rounded-lg border border-[#3f2e54] bg-[#2c213a]/60 p-3">
            <div className="text-xs text-[#d6bcfa]">
              <span className="font-semibold">AI Triage Assistant:</span> Suggest category & priority
              (you can edit before submitting).
            </div>
            <Button
              type="button"
              variant="ai"
              size="sm"
              disabled={aiLoading}
              onClick={handleSuggest}
            >
              <Sparkles className="h-3.5 w-3.5" />
              {aiLoading ? 'Analyzing...' : 'Suggest'}
            </Button>
          </div>

          {aiSuggestion && (
            <div className="rounded-lg border border-[#3f2e54] bg-[#262626] p-3 text-xs text-[#d4d4d4]">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="purple">AI Suggestion — Review & Edit</Badge>
                <span className="text-[#8a8a8a]">{aiSuggestion.provider}</span>
              </div>
              <p className="mt-1.5">{aiSuggestion.reason}</p>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <SelectField
              id="ticket-category"
              label="Category"
              value={category}
              onChange={setCategory}
              options={CATEGORIES}
            />
            <SelectField
              id="ticket-priority"
              label="Priority"
              value={priority}
              onChange={setPriority}
              options={PRIORITIES}
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-[#2f2f2f] pt-4">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Submitting...' : 'Submit Ticket'}
            </Button>
          </div>
        </form>
      </div>
    </ModalDialog>
  );
}
