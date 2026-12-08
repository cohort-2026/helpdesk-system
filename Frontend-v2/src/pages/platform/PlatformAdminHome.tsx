import * as React from "react";
import { useUsers } from "@/context/UsersContext";
import { ShieldHalf } from "lucide-react";

import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

/* -------------------------------------------------------------------------- */
/*  Types – everything on screen comes from these props, nothing is hardcoded  */
/* -------------------------------------------------------------------------- */

export type HealthStatus = "healthy" | "warning" | "error";

export interface HealthItem {
  id: string;
  label: string; // e.g. "API"
  detail: string; // e.g. "Healthy · 120 ms avg"
  status: HealthStatus;
}

export interface AuditEntry {
  id: string;
  timestamp: string; // already formatted, e.g. "14:02" or "Mon 16:10"
  actorName: string;
  description: string;
}

export interface PlatformStats {
  systemAdmins: number;
  systemAdminsNote?: string; // e.g. "1 locked out"
  totalUsers: number;
  totalUsersNote?: string; // e.g. "208 active"
  ticketsThisMonth: number;
  ticketsNote?: string; // e.g. "storage 1.4 GB"
  uptimePercent: number;
  uptimeNote?: string; // e.g. "one 18-min outage"
}

export interface PlatformAdminHomeProps {
  appName: string; // "Helpdesk"
  orgName: string; // "Mzansi Freight"
  version: string; // "1.4.0"
  currentUser: { name: string; role: string };
  stats: PlatformStats;
  health: HealthItem[];
  auditLog: AuditEntry[];
  notificationCount?: number;
  onViewAllAuditLog?: () => void;
}

/* -------------------------------------------------------------------------- */
/*  Helpers                                                                    */
/* -------------------------------------------------------------------------- */

const initials = (name: string) =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0]?.toUpperCase())
    .join("");

const statusDot: Record<HealthStatus, string> = {
  healthy: "bg-emerald-500",
  warning: "bg-amber-400",
  error: "bg-red-500",
};

/* -------------------------------------------------------------------------- */
/*  Stat card                                                                  */
/* -------------------------------------------------------------------------- */

function StatCard({
  label,
  value,
  note,
  highlight,
}: {
  label: string;
  value: React.ReactNode;
  note?: string;
  highlight?: boolean;
}) {
  return (
    <Card
      className={cn(
        "gap-1 py-4 shadow-none",
        highlight && "border-amber-200 bg-amber-50",
      )}
    >
      <CardContent className="space-y-1 px-4">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="text-3xl font-semibold tracking-tight">{value}</p>
        {note && <p className="text-xs text-muted-foreground">{note}</p>}
      </CardContent>
    </Card>
  );
}

/* -------------------------------------------------------------------------- */
/*  Page                                                                       */
/* -------------------------------------------------------------------------- */

const emptyStats: PlatformStats = {
  systemAdmins: 0,
  totalUsers: 0,
  ticketsThisMonth: 0,
  uptimePercent: 0,
};

export default function PlatformAdminHome({
  appName = "Helpdesk",
  orgName = "Your organisation",
  version = "-",
  currentUser = { name: "Platform Admin", role: "Platform Admin" },
  stats = emptyStats,
  health = [],
  auditLog = [],
  notificationCount,
  onViewAllAuditLog,
}: Partial<PlatformAdminHomeProps>) {
  const { users } = useUsers();

  // LIVE COUNT - counts whatever is in the list right now
  // LIVE COUNT - only count active users
  const isActiveUser = (u: any) =>
    u.isActive !== false &&
    u.is_active !== false &&
    String(u.status || "active").toLowerCase() !== "deactivated" &&
    String(u.status || "active").toLowerCase() !== "inactive";

  const activeUsers = users.filter(isActiveUser);

  const liveSystemAdmins = activeUsers.filter((u: any) =>
    String(u.role || u.userType || u.type || "")
      .toLowerCase()
      .includes("system"),
  ).length;

  const liveStats = {
    ...stats,
    systemAdmins: liveSystemAdmins,
    totalUsers: activeUsers.length,
  };
  return (
    <div className="min-h-screen bg-background text-foreground">
      <main className="flex-1 overflow-y-auto px-8 py-7">
        {/* Header */}
        <header className="mb-5">
          <h1 className="text-xl font-semibold tracking-tight">
            Platform overview
          </h1>
          <p className="text-sm text-muted-foreground">
            {appName} for {orgName} · version {version}
          </p>
        </header>

        {/* Notice banner */}
        <div className="mb-5 flex items-center gap-2.5 rounded-lg bg-zinc-900 px-4 py-3 text-sm text-zinc-100">
          <ShieldHalf className="size-4 shrink-0 text-zinc-300" />
          <p>
            Platform Admins manage the system, not the data. Tickets, comments
            and notes are not visible from this account.
          </p>
        </div>

        {/* Stats */}
        <section className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            highlight
            label="System admins"
            value={liveStats.systemAdmins}
            note={stats.systemAdminsNote}
          />
          <StatCard
            label="Total users"
            value={liveStats.totalUsers}
            note={stats.totalUsersNote}
          />
          <StatCard
            label="Tickets this month"
            value={liveStats.ticketsThisMonth}
            note={stats.ticketsNote}
          />
          <StatCard
            label="Uptime (30 days)"
            value={`${liveStats.uptimePercent}%`}
            note={stats.uptimeNote}
          />
        </section>

        {/* Health + audit log */}
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          {/* System health */}
          <Card className="gap-0 py-0 shadow-none">
            <CardHeader className="px-4 pb-0 pt-4">
              <CardTitle className="text-sm font-semibold">
                System health
              </CardTitle>
            </CardHeader>
            <CardContent className="px-0 pb-2 pt-2">
              {health.length === 0 ? (
                <p className="px-4 py-6 text-sm text-muted-foreground">
                  No health checks reported yet.
                </p>
              ) : (
                <ul className="divide-y">
                  {health.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center gap-2.5 px-4 py-3 text-sm"
                    >
                      <span
                        className={cn(
                          "size-2 rounded-full",
                          statusDot[item.status],
                        )}
                      />
                      <span className="font-medium">{item.label}</span>
                      <span className="ml-auto text-xs text-muted-foreground">
                        {item.detail}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          {/* Admin audit log */}
          <Card className="gap-0 py-0 shadow-none">
            <CardHeader className="flex flex-row items-center justify-between px-4 pb-0 pt-4">
              <CardTitle className="text-sm font-semibold">
                Admin audit log
              </CardTitle>
              <Button
                variant="link"
                size="sm"
                className="h-auto p-0 text-xs text-indigo-600"
                onClick={onViewAllAuditLog}
              >
                View all →
              </Button>
            </CardHeader>
            <CardContent className="px-0 pb-2 pt-2">
              {auditLog.length === 0 ? (
                <p className="px-4 py-6 text-sm text-muted-foreground">
                  No admin activity recorded yet.
                </p>
              ) : (
                <ul className="divide-y">
                  {auditLog.map((entry) => (
                    <li
                      key={entry.id}
                      className="grid grid-cols-[64px_150px_1fr] items-center gap-3 px-4 py-3 text-sm"
                    >
                      <span className="text-xs leading-tight text-muted-foreground">
                        {entry.timestamp}
                      </span>
                      <span className="flex items-center gap-2">
                        <Avatar className="size-5">
                          <AvatarFallback className="bg-zinc-700 text-[9px] text-white">
                            {initials(entry.actorName)}
                          </AvatarFallback>
                        </Avatar>
                        <span className="truncate font-medium">
                          {entry.actorName}
                        </span>
                      </span>
                      <span className="text-muted-foreground">
                        {entry.description}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </section>
      </main>
    </div>
  );
}
