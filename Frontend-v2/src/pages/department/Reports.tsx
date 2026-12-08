import { useCallback, useEffect, useState } from "react";
import { Download } from "lucide-react";

import { Button } from "#components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "#components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "#components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "#components/ui/table";
import { useAuth } from "../../context/AuthContext";
import { fetchDepartmentStats } from "../../services/ticketService";
import type { DepartmentLeadStats } from "#types/ticket.types";

function formatDuration(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined || Number.isNaN(minutes)) return "—";
  if (minutes < 60) return `${Math.max(1, Math.round(minutes))}m`;
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

export default function DepartmentReports() {
  const { user } = useAuth();
  const [range, setRange] = useState("30");
  const [stats, setStats] = useState<DepartmentLeadStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadReports = useCallback(async (days: number) => {
    try {
      setLoading(true);
      setError(null);
      const data = await fetchDepartmentStats(days);
      setStats(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load reports.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReports(Number(range));
  }, [range, loadReports]);

  const deptName = stats?.department?.department_name || user?.department_name || "Department";
  const k = stats?.kpis;
  const reports = stats?.reports;
  const agents = stats?.agents ?? [];

  const totalCreated = k?.totalInRange ?? 0;

  function handleExportCsv() {
    if (!stats) return;
    const lines: string[] = [
      `Department Report - ${deptName} (Last ${range} days)`,
      "",
      "Summary KPIs",
      `Total Created,${k?.totalInRange ?? 0}`,
      `Total Resolved,${k?.resolvedInRange ?? 0}`,
      `Open Backlog,${k?.openBacklog ?? 0}`,
      `Avg First Response,${formatDuration(k?.avgFirstResponseMinutes)}`,
      `First Response SLA %,${k?.firstResponseSlaPct ?? "—"}`,
      `Avg Resolution,${formatDuration(k?.avgResolutionMinutes)}`,
      `Resolution SLA %,${k?.resolutionSlaPct ?? "—"}`,
      `CSAT %,${k?.csatPct ?? "—"}`,
      "",
      "By Status",
      "Status,Count",
      ...(reports?.byStatus.map((s) => `${s.status},${s.count}`) ?? []),
      "",
      "By Category",
      "Category,Count",
      ...(reports?.byCategory.map((c) => `"${c.category.replace(/"/g, '""')}",${c.count}`) ?? []),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `department-report-${range}d.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-4 p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Reports</h1>
          <p className="text-sm text-muted-foreground">
            {deptName} performance &amp; SLA summary
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Select value={range} onValueChange={(v) => setRange(v ?? "30")}>
            <SelectTrigger className="w-[150px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="7">Last 7 days</SelectItem>
              <SelectItem value="30">Last 30 days</SelectItem>
              <SelectItem value="90">Last 90 days</SelectItem>
            </SelectContent>
          </Select>
          <Button variant="outline" size="sm" onClick={handleExportCsv} disabled={!stats}>
            <Download className="mr-1.5 size-3.5" />
            Export CSV
          </Button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Card>
          <CardContent className="space-y-1 p-4">
            <p className="text-xs text-muted-foreground">Tickets created</p>
            <p className="text-3xl font-semibold">{loading && !stats ? "…" : totalCreated}</p>
            <p className="text-xs text-muted-foreground">in last {range} days</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="space-y-1 p-4">
            <p className="text-xs text-muted-foreground">Tickets resolved</p>
            <p className="text-3xl font-semibold">{loading && !stats ? "…" : k?.resolvedInRange ?? 0}</p>
            <p className="text-xs text-muted-foreground">
              {k?.resolutionSlaPct !== null && k?.resolutionSlaPct !== undefined
                ? `${k.resolutionSlaPct}% within SLA`
                : "no SLA data"}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="space-y-1 p-4">
            <p className="text-xs text-muted-foreground">Avg first response</p>
            <p className="text-3xl font-semibold">
              {loading && !stats ? "…" : formatDuration(k?.avgFirstResponseMinutes)}
            </p>
            <p className="text-xs text-muted-foreground">
              {k?.firstResponseSlaPct !== null && k?.firstResponseSlaPct !== undefined
                ? `${k.firstResponseSlaPct}% within target`
                : "no responses yet"}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="space-y-1 p-4">
            <p className="text-xs text-muted-foreground">Customer satisfaction</p>
            <p className="text-3xl font-semibold">
              {loading && !stats
                ? "…"
                : k?.csatPct !== null && k?.csatPct !== undefined
                  ? `${k.csatPct}%`
                  : "—"}
            </p>
            <p className="text-xs text-muted-foreground">
              {k?.csatCount ? `${k.csatCount} ratings · avg ${k.avgRating ?? "—"}/5` : "no ratings yet"}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Breakdowns */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">By status</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {!reports || reports.byStatus.length === 0 ? (
              <p className="text-xs text-muted-foreground">No tickets in this period.</p>
            ) : (
              reports.byStatus.map((row) => {
                const pct = totalCreated > 0 ? Math.round((row.count / totalCreated) * 100) : 0;
                return (
                  <div key={row.status} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium">{row.status}</span>
                      <span className="text-muted-foreground">
                        {row.count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100">
                      <div className="h-full rounded-full bg-indigo-600" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">By priority</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {!reports || reports.byPriority.length === 0 ? (
              <p className="text-xs text-muted-foreground">No tickets in this period.</p>
            ) : (
              reports.byPriority.map((row) => {
                const pct = totalCreated > 0 ? Math.round((row.count / totalCreated) * 100) : 0;
                const colour =
                  row.priority === "High"
                    ? "bg-orange-500"
                    : row.priority === "Low"
                      ? "bg-slate-400"
                      : "bg-blue-500";
                return (
                  <div key={row.priority} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium">{row.priority}</span>
                      <span className="text-muted-foreground">
                        {row.count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100">
                      <div className={`h-full rounded-full ${colour}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Top categories</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {!reports || reports.byCategory.length === 0 ? (
              <p className="text-xs text-muted-foreground">No tickets in this period.</p>
            ) : (
              reports.byCategory.slice(0, 6).map((row) => {
                const pct = totalCreated > 0 ? Math.round((row.count / totalCreated) * 100) : 0;
                return (
                  <div key={row.category} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium truncate pr-2">{row.category}</span>
                      <span className="text-muted-foreground shrink-0">
                        {row.count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100">
                      <div className="h-full rounded-full bg-emerald-600" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>

      {/* Agent Performance Table */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Agent performance</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Agent</TableHead>
                <TableHead>Open</TableHead>
                <TableHead>Waiting</TableHead>
                <TableHead>Resolved (7d)</TableHead>
                <TableHead>Avg 1st reply</TableHead>
                <TableHead>CSAT</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {agents.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-8 text-center text-xs text-muted-foreground">
                    No agents in {deptName}.
                  </TableCell>
                </TableRow>
              ) : (
                agents.map((a) => (
                  <TableRow key={a.user_id}>
                    <TableCell className="text-sm font-medium">
                      {[a.name, a.surname].filter(Boolean).join(" ")}
                    </TableCell>
                    <TableCell className="text-sm">{a.open_count}</TableCell>
                    <TableCell className="text-sm">{a.waiting_count}</TableCell>
                    <TableCell className="text-sm">{a.resolved_7d_count}</TableCell>
                    <TableCell className="text-sm">{formatDuration(a.avg_first_response_minutes)}</TableCell>
                    <TableCell className="text-sm">
                      {a.csat_pct !== null && a.csat_pct !== undefined
                        ? `${a.csat_pct}% (${a.csat_count})`
                        : "—"}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
