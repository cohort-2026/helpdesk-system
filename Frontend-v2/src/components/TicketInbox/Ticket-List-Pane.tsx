import { useState } from "react"
import { Link } from "react-router"
import { Avatar, AvatarFallback } from "#components/ui/avatar"
import { PriorityBadge } from "#components/AgentHome/prioritybadge"
import { SlaChip } from "#components/AgentHome/sla-chip"
import { compareResolutionSla, useSlaNow } from "@/lib/sla"
import { slaOf, type Ticket } from "./ticket-data"

const STATUS_FILTERS = [
  "Open",
  "Waiting on employee",
  "Pending approval",
  "Closed",
  "All",
] as const

type StatusFilter = (typeof STATUS_FILTERS)[number]

function parseStatusFilter(value: string): StatusFilter {
  return STATUS_FILTERS.find((status) => status === value) ?? "Open"
}

export function TicketListPane({
  tickets,
  selectedId,
  loading = false,
}: {
  tickets: Ticket[]
  selectedId?: string
  loading?: boolean
}) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("Open")
  const now = useSlaNow()
  const filteredTickets = tickets.filter(
    (ticket) => statusFilter === "All" || ticket.status === statusFilter,
  ).sort((a, b) => compareResolutionSla(
    {
      resolution_due_at: a.resolutionDueAt,
      resolved_at: a.resolvedAt,
      resolution_target_minutes: a.resolutionTargetMinutes,
      sla_due_soon_percent: a.dueSoonPercent,
    },
    {
      resolution_due_at: b.resolutionDueAt,
      resolved_at: b.resolvedAt,
      resolution_target_minutes: b.resolutionTargetMinutes,
      sla_due_soon_percent: b.dueSoonPercent,
    },
    now,
  ))
  const heading = statusFilter === "All"
    ? "All tickets"
    : statusFilter === "Open"
      ? "My open"
      : statusFilter

  return (
    <section className="flex w-64 shrink-0 flex-col border-r bg-white">
      <div className="border-b px-4 py-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold">
            {heading} <span className="font-normal text-slate-400">{filteredTickets.length}</span>
          </h2>
        </div>
        <label htmlFor="ticket-status-filter" className="sr-only">
          Filter tickets by status
        </label>
        <select
          id="ticket-status-filter"
          value={statusFilter}
          onChange={(event) => setStatusFilter(parseStatusFilter(event.currentTarget.value))}
          className="mt-2 h-8 w-full rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          {STATUS_FILTERS.map((status) => (
            <option key={status} value={status}>
              {status === "All" ? "All statuses" : status}
            </option>
          ))}
        </select>
      </div>

      <div className="flex-1 overflow-y-auto">
        {loading ? (
          <div className="space-y-3 p-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="space-y-1.5 animate-pulse">
                <div className="h-2 w-24 rounded bg-slate-200" />
                <div className="h-2.5 w-full rounded bg-slate-200" />
                <div className="h-2 w-32 rounded bg-slate-200" />
              </div>
            ))}
          </div>
        ) : filteredTickets.length === 0 ? (
          <p className="p-6 text-center text-xs text-slate-400">
            {statusFilter === "Open"
              ? "No open tickets assigned to you."
              : statusFilter === "All"
                ? "No tickets assigned to you."
                : `No ${statusFilter.toLowerCase()} tickets assigned to you.`}
          </p>
        ) : (
          filteredTickets.map((t) => {
          const sla = slaOf(t)
          const selected = t.id === selectedId
          return (
            <Link
              key={t.id}
              to={`/agent/tickets/${t.id}`}
              className={`block border-b border-l-2 px-4 py-3 ${
                selected
                  ? "border-l-indigo-600 bg-indigo-50"
                  : "border-l-transparent hover:bg-slate-50"
              }`}
            >
              <div className="flex items-center gap-2">
                <span className="font-mono text-[11px] text-slate-400">{t.id}</span>
                <PriorityBadge priority={t.priority} />
                <span className="flex-1" />
                <SlaChip state={sla.state}>{sla.text}</SlaChip>
              </div>
              <div className="mt-1.5 text-xs font-semibold leading-tight">{t.title}</div>
              <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-slate-500">
                <Avatar className="size-4">
                  <AvatarFallback className={`${t.colour} text-[7px] font-semibold text-white`}>
                    {t.initials}
                  </AvatarFallback>
                </Avatar>
                <span className="truncate">
                  {t.requester} · {t.category}
                </span>
              </div>
            </Link>
          )
        })
        )}
      </div>
    </section>
  )
}