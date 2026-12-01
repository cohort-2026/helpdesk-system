import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { Star } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "#components/ui/button";
import { Card, CardContent } from "#components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "#components/ui/table";
import { AgentSidebar } from "#components/AgentHome/agentsidebar";
import { useAuth } from "#context/AuthContext";
import * as ticketService from "../../services/ticketService";
import type { Ticket, TicketFilters } from "../../types/ticket.types";
import DateRangePicker from "../../components/DateRangePicker";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const pad = (n) => String(n).padStart(2, "0");
const clock = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const endOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
const addDays = (d, n) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};
const sameDay = (a, b) => startOfDay(a).getTime() === startOfDay(b).getTime();
const sameRange = (a, b) => sameDay(a.from, b.from) && sameDay(a.to, b.to);

function formatRange({ from, to }) {
  const part = (d, withYear) => `${d.getDate()} ${MONTHS[d.getMonth()]}${withYear ? ` ${d.getFullYear()}` : ""}`;
  if (sameDay(from, to)) return part(to, true);
  const sameYear = from.getFullYear() === to.getFullYear();
  return `${part(from, !sameYear)} \u2013 ${part(to, true)}`;
}

function formatResolved(iso) {
  const d = new Date(iso);
  const diff = Math.round((startOfDay(new Date()).getTime() - startOfDay(d).getTime()) / 86_400_000);
  if (diff === 0) return `Today ${clock(d)}`;
  if (diff === 1) return `Yesterday ${clock(d)}`;
  return `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

function formatDuration(minutes) {
  const d = Math.floor(minutes / 1440);
  const h = Math.floor((minutes % 1440) / 60);
  const m = minutes % 60;
  if (d > 0) return h > 0 ? `${d}d ${h}h` : `${d}d`;
  if (h > 0) return m > 0 ? `${h}h ${m}m` : `${h}h`;
  return `${m}m`;
}

async function fetchTicketsByStatus(assigneeId: string, status: string): Promise<Ticket[]> {
  const filters: TicketFilters = { assignee_id: assigneeId, status, page: 1, limit: 100 };
  const firstPage = await ticketService.fetchTickets(filters);
  const tickets = [...firstPage.tickets];

  for (let page = 2; page <= firstPage.pagination.totalPages; page += 1) {
    const response = await ticketService.fetchTickets({ ...filters, page });
    tickets.push(...response.tickets);
  }

  return tickets;
}

const getPresets = () => {
  const t = startOfDay(new Date());
  return [
    { label: "Last 7 days", range: { from: addDays(t, -6), to: t } },
    { label: "Last 30 days", range: { from: addDays(t, -29), to: t } },
    { label: "This month", range: { from: new Date(t.getFullYear(), t.getMonth(), 1), to: t } },
    {
      label: "Last month",
      range: {
        from: new Date(t.getFullYear(), t.getMonth() - 1, 1),
        to: new Date(t.getFullYear(), t.getMonth(), 0),
      },
    },
  ];
};

const resolutionMinutes = (t) =>
  Math.max(0, Math.round((new Date(t.updated_at ?? t.created_at).getTime() - new Date(t.created_at).getTime()) / 60_000));


function ResolutionTime({ minutes }) {
  return (
    <Badge
      variant="outline"
      className="px-1.5 py-0.5 text-[10px] font-semibold"
    >
      {formatDuration(minutes)}
    </Badge>
  );
}

function FeedbackStars({ rating }: { rating?: number }) {
  if (!rating) return <span className="text-xs text-slate-400">Not rated</span>;
  return (
    <span className="flex gap-0.5" role="img" aria-label={`Rated ${rating} out of 5`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          className={star <= rating ? "size-3 fill-amber-400 text-amber-400" : "size-3 text-slate-300"}
        />
      ))}
    </span>
  );
}

export default function ResolvedByMe() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const userId = user?.id || user?.user_id;
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [range, setRange] = useState(() => getPresets()[1].range); // last 30 days

  useEffect(() => {
    let active = true;

    if (userId) {
      Promise.resolve()
        .then(() => {
          if (!active) return null;
          setLoading(true);
          setError(null);
          return Promise.all([
            fetchTicketsByStatus(userId, "Resolved"),
            fetchTicketsByStatus(userId, "Closed"),
          ]);
        })
        .then((results) => {
          if (active && results) setTickets(results.flat());
        })
        .catch((fetchError: unknown) => {
          if (active) {
            setError(fetchError instanceof Error ? fetchError.message : "Failed to fetch resolved tickets.");
            console.error("Failed to fetch resolved tickets:", fetchError);
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }

    return () => {
      active = false;
    };
  }, [userId, retry]);

  const rows = useMemo(() => {
    if (!userId) return [];
    const from = startOfDay(range.from).getTime();
    const to = endOfDay(range.to).getTime();
    return tickets
      .filter((t) => {
        const at = new Date(t.updated_at ?? t.created_at).getTime();
        return at >= from && at <= to;
      })
      .sort((a, b) => new Date(b.updated_at ?? b.created_at).getTime() - new Date(a.updated_at ?? a.created_at).getTime());
  }, [tickets, range, userId]);

  const rangeLabel = getPresets().find((p) => sameRange(p.range, range))?.label ?? formatRange(range);

  return (
    <div className="flex h-screen overflow-hidden bg-white text-slate-900">
      <AgentSidebar activePath="/agent/resolved-by-me" />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <main className="min-h-0 flex-1 overflow-y-auto bg-slate-50/50">
          <header className="flex items-start justify-between gap-4 border-b bg-white px-6 py-4">
            <div>
              <h1 className="text-lg font-semibold tracking-tight text-slate-900">Resolved by me</h1>
              <p className="mt-0.5 text-xs text-slate-500">
                {rangeLabel} · {rows.length} {rows.length === 1 ? "ticket" : "tickets"}
              </p>
            </div>
            <DateRangePicker value={range} onChange={setRange} />
          </header>

          <div className="p-4">
            <Card className="gap-0 overflow-hidden rounded-xl py-0 shadow-none">
              <CardContent className="overflow-x-auto p-0">
                <Table>
                  <TableHeader className="bg-slate-50">
                    <TableRow>
                      {["Ref", "Subject", "Resolved", "Resolution time", "Rating", "Message"].map((h) => (
                        <TableHead key={h} className="h-8 px-4 text-[10px] font-medium text-slate-500">
                          {h}
                        </TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {userId && loading ? (
                      <TableRow>
                        <TableCell colSpan={6} className="h-24 text-center text-xs text-slate-500">
                          Loading resolved tickets…
                        </TableCell>
                      </TableRow>
                    ) : userId && error ? (
                      <TableRow>
                        <TableCell colSpan={6} className="h-24 text-center text-xs text-red-600">
                          <p>Couldn't load resolved tickets: {error}</p>
                          <Button variant="outline" size="sm" className="mt-2" onClick={() => setRetry((value) => value + 1)}>
                            Try again
                          </Button>
                        </TableCell>
                      </TableRow>
                    ) : rows.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={6} className="h-24 text-center text-xs text-slate-500">
                          You didn't resolve any tickets in this period.
                        </TableCell>
                      </TableRow>
                    ) : rows.map((t) => (
                      <TableRow
                        key={t.ticket_id}
                        onClick={() => navigate(`/agent/tickets/${t.ticket_id}`)}
                        className="cursor-pointer"
                      >
                        <TableCell className="px-4 py-3 font-mono text-[11px] text-slate-400">
                          HD-{t.ticket_id}
                        </TableCell>
                        <TableCell className="px-4 py-3">
                          <p className="text-xs font-semibold">{t.title}</p>
                          <p className="mt-0.5 text-[11px] text-slate-500">{t.requester_name || "Unknown requester"}</p>
                        </TableCell>
                        <TableCell className="px-4 py-3 text-xs">{formatResolved(t.updated_at ?? t.created_at)}</TableCell>
                        <TableCell className="px-4 py-3">
                          <ResolutionTime minutes={resolutionMinutes(t)} />
                        </TableCell>
                        <TableCell className="px-4 py-3">
                          <FeedbackStars rating={t.feedback?.rating} />
                        </TableCell>
                        <TableCell className="max-w-xs whitespace-normal px-4 py-3 text-xs text-slate-600">
                          {t.feedback?.comment || "—"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>
        </main>
      </div>
    </div>
  );
}