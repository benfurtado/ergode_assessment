import React from 'react';
import { BarChart3, Mail } from 'lucide-react';
import { PRIORITY_TONE, STATUS_TONE, formatDateTime } from '../lib/constants.js';
import { Badge, Card } from './ui.jsx';

function MetricGroup({ title, items, toneMap }) {
  return (
    <Card className="p-4">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-[#8a8a8a]">{title}</h3>
      <div className="mt-3 space-y-2">
        {items.length === 0 ? (
          <p className="text-xs text-[#6f6f6f]">No tickets yet</p>
        ) : (
          items.map((item) => (
            <div key={item.label} className="flex items-center justify-between text-sm">
              {toneMap ? (
                <Badge tone={toneMap[item.label] || 'slate'}>{item.label}</Badge>
              ) : (
                <span className="font-medium text-[#d4d4d4]">{item.label}</span>
              )}
              <span className="font-semibold text-white">{item.count}</span>
            </div>
          ))
        )}
      </div>
    </Card>
  );
}

export function DashboardView({ stats, notifications }) {
  if (!stats) return null;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-5 w-5 text-[#6cb4ee]" />
          <h2 className="text-xl font-bold text-white">Support Overview</h2>
        </div>
        <Badge tone="blue">{stats.total} Total Tickets</Badge>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <MetricGroup title="By Status" items={stats.byStatus} toneMap={STATUS_TONE} />
        <MetricGroup title="By Priority" items={stats.byPriority} toneMap={PRIORITY_TONE} />
        <MetricGroup title="By Assignee" items={stats.byAssignee} />
      </div>

      <Card className="p-4">
        <div className="flex items-center gap-2">
          <Mail className="h-4 w-4 text-[#8a8a8a]" />
          <h3 className="text-sm font-semibold text-[#e6e6e6]">
            Recent Email Notifications (Resend / Outbox Log)
          </h3>
        </div>
        {notifications.length === 0 ? (
          <p className="mt-2 text-xs text-[#7a7a7a]">No notifications recorded yet.</p>
        ) : (
          <div className="mt-3 divide-y divide-[#2b2b2b]">
            {notifications.slice(0, 8).map((n) => (
              <div key={n.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs">
                <div>
                  <span className="font-medium text-[#e6e6e6]">{n.subject}</span>
                  <span className="ml-2 text-[#8a8a8a]">to {n.recipient_email}</span>
                </div>
                <span className="text-[#6f6f6f]">{formatDateTime(n.created_at)}</span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
