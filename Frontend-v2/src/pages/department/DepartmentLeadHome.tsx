import { useEffect, useState, useCallback } from "react";
import { Link, useNavigate } from "react-router";
import { ShieldCheck } from "lucide-react";

import { Avatar, AvatarFallback } from "#components/ui/avatar";
import { Badge } from "#components/ui/badge";
import { Button } from "#components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "#components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "#components/ui/select";
import { Table, TableBody, TableCell, TableRow } from "#components/ui/table";
import { useAuth } from "../../context/AuthContext";
import { fetchDepartmentStats } from "../../services/ticketService";
import type { DepartmentLeadStats } from "#types/ticket.types";
import { avatarColor } from "../systemAdmin/Users";
import { cn } from "#lib/utils";

/* ---------- Small helpers ---------- */

const tileColours = {
  default: "",
  warning: "border-amber-300 bg-amber-50",
  danger: "border-red-200 bg-red-50",
};

const valueColours = {
  default: "",
  warning: "text-amber-900",
  danger: "text-red-700",
};

function priorityClass(priority: string) {
  if (priority === "High") return "bg-orange-100 text-orange-700";
  if (priority === "Low") return "bg-slate-100 text-slate-600";
  return "bg-blue-100 text-blue-700";
}

function formatDuration(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined || Number.isNaN(minutes))
    return "—";
  if (minutes < 60) return `${Math.max(1, Math.round(minutes))}m`;
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (h < 24) return m > 0 ? `${h}h ${m}m` : `${h}h`;
  const d = Math.floor(h / 24);
  const remH = h % 24;
  return remH > 0 ? `${d}d ${remH}h` : `${d}d`;
}

function formatRelativeAge(dateStr: string | null | undefined): string {
  if (!dateStr) return "—";
  const diffMins = Math.max(
    0,
    Math.floor((Date.now() - new Date(dateStr).getTime()) / 60_000),
  );
  return formatDuration(diffMins);
}

function getSlaBadge(ticket: DepartmentLeadStats["urgentTickets"][number]): {
  text: string;
  breached: boolean;
} {
  const dueStr =
    ticket.resolution_due_at ||
    new Date(
      new Date(ticket.created_at).getTime() + 24 * 3_600_000,
    ).toISOString();
  const diffMs = new Date(dueStr).getTime() - Date.now();
  const diffMins = Math.round(Math.abs(diffMs) / 60_000);
  if (diffMs < 0) {
    return { text: `Breached ${formatDuration(diffMins)}`, breached: true };
  }
  return { text: `Due in ${formatDuration(diffMins)}`, breached: false };
}

function initialsOf(name: string | null | undefined): string {
  if (!name) return "?";
  return name
    .split(" ")
    .filter(Boolean)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .slice(0, 2)
    .join("");
}

/* ---------- Page ---------- */

export default function DepartmentLeadDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [range, setRange] = useState("30");
  const [stats, setStats] = useState<DepartmentLeadStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadStats = useCallback(async (days: number) => {
    try {
      setLoading(true);
      setError(null);
      const data = await fetchDepartmentStats(days);
      setStats(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to load department dashboard.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStats(Number(range));
  }, [range, loadStats]);

  const now = new Date();
  const dateText =
    now.toLocaleDateString("en-GB", {
      weekday: "long",
      day: "numeric",
      month: "long",
    }) +
    ", " +
    now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

  const deptName =
    stats?.department?.department_name || user?.department_name || "Department";
  const k = stats?.kpis;
  const agents = stats?.agents ?? [];
  const urgentTickets = stats?.urgentTickets ?? [];
  const approvals = stats?.approvals;

  const kpis = [
    {
      label: "Open backlog",
      value: k ? String(k.openBacklog) : "—",
      note: k ? `${k.totalInRange} created in ${range}d` : "Active tickets",
      tone: "default" as const,
    },
    {
      label: "Unassigned",
      value: k ? String(k.unassignedCount) : "—",
      note: k?.oldestUnassignedAt
        ? `oldest ${formatRelativeAge(k.oldestUnassignedAt)}`
        : "all assigned",
      tone:
        (k?.unassignedCount ?? 0) > 0
          ? ("warning" as const)
          : ("default" as const),
    },
    {
      label: "Breached",
      value: k ? String(k.breachedCount) : "—",
      note: (k?.breachedCount ?? 0) > 0 ? "SLA exceeded" : "within SLA",
      tone:
        (k?.breachedCount ?? 0) > 0
          ? ("danger" as const)
          : ("default" as const),
    },
    {
      label: "Avg first response",
      value: formatDuration(k?.avgFirstResponseMinutes),
      note:
        k?.firstResponseSlaPct !== null && k?.firstResponseSlaPct !== undefined
          ? `${k.firstResponseSlaPct}% within target`
          : "no replies yet",
      tone: "default" as const,
    },
    {
      label: "Avg resolution",
      value: formatDuration(k?.avgResolutionMinutes),
      note:
        k?.resolutionSlaPct !== null && k?.resolutionSlaPct !== undefined
          ? `${k.resolutionSlaPct}% within SLA`
          : "no resolved yet",
      tone: "default" as const,
    },
    {
      label: "CSAT",
      value:
        k?.csatPct !== null && k?.csatPct !== undefined ? `${k.csatPct}%` : "—",
      note: k?.csatCount
        ? `${k.csatCount} ratings · avg ${k.avgRating ?? "—"}/5`
        : "no ratings yet",
      tone: "default" as const,
    },
  ];

  const busiest = Math.max(
    1,
    ...agents.map((a) => a.open_count + a.waiting_count),
  );

  return (
    <div className="space-y-4 p-6">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-xl font-semibold">Dashboard</h1>
          <p className="text-sm text-muted-foreground">
            {deptName} · {dateText}
          </p>
        </div>

        <Select
          value={range}
          onValueChange={(value) => setRange(value ?? "30")}
        >
          <SelectTrigger className="w-[150px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="7">Last 7 days</SelectItem>
            <SelectItem value="30">Last 30 days</SelectItem>
            <SelectItem value="90">Last 90 days</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Six number tiles */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {kpis.map((kpi) => (
          <Card key={kpi.label} className={tileColours[kpi.tone]}>
            <CardContent className="space-y-1 p-4">
              <p className="text-xs text-muted-foreground">{kpi.label}</p>
              <p className={`text-3xl font-semibold ${valueColours[kpi.tone]}`}>
                {loading && !stats ? "…" : kpi.value}
              </p>
              <p className="text-xs text-muted-foreground">{kpi.note}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Breached & due soon + Agent workload */}
      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-sm">Breached &amp; due soon</CardTitle>
            <Link
              to="/department-lead/ticket-queue"
              className="text-xs font-medium text-indigo-600 hover:underline"
            >
              View all →
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            {loading && !stats ? (
              <p className="p-6 text-center text-xs text-muted-foreground">
                Loading tickets…
              </p>
            ) : urgentTickets.length === 0 ? (
              <p className="p-6 text-center text-xs text-muted-foreground">
                No active tickets in queue.
              </p>
            ) : (
              <Table>
                <TableBody>
                  {urgentTickets.map((t) => {
                    const sla = getSlaBadge(t);
                    return (
                      <TableRow
                        key={t.ticket_id}
                        className="cursor-pointer hover:bg-slate-50"
                        onClick={() =>
                          navigate(`/department-lead/tickets/${t.ticket_id}`)
                        }
                      >
                        <TableCell className="w-20 font-mono text-xs text-muted-foreground">
                          HD-{t.ticket_id}
                        </TableCell>
                        <TableCell>
                          <span className="text-sm font-medium">{t.title}</span>
                        </TableCell>
                        <TableCell className="w-24 text-xs">
                          {t.assignee_name ? (
                            <Avatar className="size-6" title={t.assignee_name}>
                              <AvatarFallback className="bg-indigo-600 text-[10px] text-white">
                                {initialsOf(t.assignee_name)}
                              </AvatarFallback>
                            </Avatar>
                          ) : (
                            <span className="text-red-600 font-medium">
                              Unassigned
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="w-20">
                          <Badge className={priorityClass(t.ticket_priority)}>
                            {t.ticket_priority}
                          </Badge>
                        </TableCell>
                        <TableCell className="w-32">
                          <Badge
                            className={
                              sla.breached
                                ? "bg-red-100 text-red-700"
                                : "bg-amber-100 text-amber-800"
                            }
                          >
                            {sla.text}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-sm">Agent workload</CardTitle>
            <div className="flex gap-3 text-xs text-muted-foreground">
              <span className="flex items-center gap-1">
                <span className="size-2 rounded-sm bg-indigo-600" /> Open
              </span>
              <span className="flex items-center gap-1">
                <span className="size-2 rounded-sm bg-amber-400" /> Waiting
              </span>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {loading && !stats ? (
              <p className="text-xs text-muted-foreground">Loading workload…</p>
            ) : agents.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No agents assigned to this department.
              </p>
            ) : (
              agents.map((a) => {
                const fullName = [a.name, a.surname].filter(Boolean).join(" ");
                const totalLoad = a.open_count + a.waiting_count;
                return (
                  <div key={a.user_id} className="flex items-center gap-3">
                    <Avatar className="size-6">
                      <AvatarFallback
                        className={cn(
                          "text-[8px] font-semibold text-white",
                          avatarColor(user.user_id),
                        )}
                      >
                        {initialsOf(fullName)}
                      </AvatarFallback>
                    </Avatar>
                    <span className="w-32 truncate text-sm" title={fullName}>
                      {fullName}
                    </span>

                    {/* Stacked bar: open (indigo) then waiting (amber) */}
                    <div className="flex h-2 flex-1 rounded bg-slate-100 overflow-hidden">
                      {a.open_count > 0 && (
                        <div
                          className="bg-indigo-600"
                          style={{
                            width: `${(a.open_count / busiest) * 100}%`,
                          }}
                        />
                      )}
                      {a.waiting_count > 0 && (
                        <div
                          className="bg-amber-400"
                          style={{
                            width: `${(a.waiting_count / busiest) * 100}%`,
                          }}
                        />
                      )}
                    </div>

                    <span className="w-5 text-right text-sm font-medium">
                      {totalLoad}
                    </span>
                    <span className="w-16 text-xs text-red-600">
                      {a.breached_count > 0
                        ? `${a.breached_count} breached`
                        : ""}
                    </span>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>

      {/* Approvals */}
      <Card className="border-indigo-200 bg-indigo-50">
        <CardContent className="flex items-center gap-3 p-4">
          <div className="flex size-10 items-center justify-center rounded-lg bg-indigo-600 text-white">
            <ShieldCheck className="size-5" />
          </div>
          <div className="flex-1">
            <p className="text-sm font-medium">
              {approvals?.pendingCount ?? 0}{" "}
              {approvals?.pendingCount === 1 ? "request" : "requests"} waiting
              for your approval
            </p>
            <p className="text-xs text-muted-foreground">
              {approvals?.oldestPendingAt
                ? `Oldest waiting: ${formatRelativeAge(approvals.oldestPendingAt)}`
                : "All approval requests are up to date"}
            </p>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link to="/department-lead/approvals">Review</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
