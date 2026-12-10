import { useEffect, useState, useCallback } from "react";
import { Link } from "react-router";
import { Plus, Zap } from "lucide-react";
import axios from "axios";

import { Avatar, AvatarFallback } from "#components/ui/avatar";
import { Button } from "#components/ui/button";
import { Card, CardContent } from "#components/ui/card";
import { Dialog, DialogContent } from "#components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "#components/ui/table";
import { useAuth } from "#context/AuthContext";
import type { User } from "#context/UsersContext";
import { useDepartments, type Department } from "#hooks/useDepartments";
import ManageMembersModal from "../../components/ManageMembersModal";
import { fetchDepartmentStats } from "../../services/ticketService";
import type { DepartmentLeadStats } from "#types/ticket.types";

const BAR_FULL = 12;

const AVATAR_COLOURS = [
  "bg-indigo-600",
  "bg-violet-600",
  "bg-rose-500",
  "bg-green-700",
  "bg-blue-600",
  "bg-teal-600",
];

function barColour(load: number) {
  if (load >= 10) return "bg-rose-500";
  if (load >= 8) return "bg-amber-400";
  return "bg-indigo-600";
}

function firstName(name: string) {
  return name.split(" ")[0];
}

function initialsOf(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .slice(0, 2)
    .join("");
}

function formatDuration(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined || Number.isNaN(minutes)) return "—";
  if (minutes < 60) return `${Math.max(1, Math.round(minutes))}m`;
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

export default function TeamWorkload() {
  const { user } = useAuth();
  const [stats, setStats] = useState<DepartmentLeadStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const { addMembers, removeMember } = useDepartments();

  const [manageOpen, setManageOpen] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");

  // People who can be added (loaded from the /available route)
  const [availableUsers, setAvailableUsers] = useState<User[]>([]);
  const [availableError, setAvailableError] = useState<string | null>(null);

  // People you just added (so they show in Assigned Members straight away)
  const [addedUsers, setAddedUsers] = useState<User[]>([]);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await fetchDepartmentStats(30);
      setStats(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load team workload.");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadAvailableUsers = useCallback(async () => {
    try {
      setAvailableError(null);
      const res = await axios.get(
        `${import.meta.env.VITE_API_URL}/api/users/available`,
        { withCredentials: true },
      );
      setAvailableUsers(res.data?.users ?? []);
    } catch (err: any) {
      setAvailableError(
        err.response?.data?.message || "Could not load available users.",
      );
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const deptName = stats?.department?.department_name || user?.department_name || "Department";
  const agents = stats?.agents ?? [];

  const withLoad = agents.map((a, i) => {
    const fullName = [a.name, a.surname].filter(Boolean).join(" ");
    return {
      ...a,
      fullName,
      initials: initialsOf(fullName),
      colour: AVATAR_COLOURS[i % AVATAR_COLOURS.length],
      load: a.open_count + a.waiting_count,
    };
  });

  const availableAgents = withLoad.filter((a) => a.active);
  const availableCount = availableAgents.length;
  const totalOpen = withLoad.reduce((sum, a) => sum + a.open_count, 0);
  const openPerAgent =
    withLoad.length > 0 ? Math.round((totalOpen / withLoad.length) * 10) / 10 : 0;
  const resolvedThisWeek = withLoad.reduce((sum, a) => sum + a.resolved_7d_count, 0);

  const busiest =
    withLoad.length > 0
      ? withLoad.reduce((a, b) => (b.load > a.load ? b : a))
      : null;
  const quietest =
    availableAgents.length > 0
      ? availableAgents.reduce((a, b) => (b.load < a.load ? b : a))
      : null;

  const showHint =
    busiest !== null &&
    quietest !== null &&
    busiest.user_id !== quietest.user_id &&
    busiest.load >= 10;

  const tiles = [
    {
      label: "Agents available",
      value: loading && !stats ? "…" : `${availableCount} of ${withLoad.length}`,
      note: availableCount === withLoad.length ? "all active" : `${withLoad.length - availableCount} inactive`,
    },
    {
      label: "Open per agent",
      value: loading && !stats ? "…" : String(openPerAgent),
      note: "team average",
    },
    {
      label: "Resolved this week",
      value: loading && !stats ? "…" : String(resolvedThisWeek),
      note: "last 7 days",
    },
    {
      label: "Team CSAT",
      value:
        loading && !stats
          ? "…"
          : stats?.kpis.csatPct !== null && stats?.kpis.csatPct !== undefined
            ? `${stats.kpis.csatPct}%`
            : "—",
      note: stats?.kpis.csatCount ? `${stats.kpis.csatCount} ratings` : "no ratings yet",
    },
  ];

  /* ---------- Everything the pop-up needs ---------- */

  const myDepartmentId = Number(user?.department_id ?? 0);

  // The lead's own department, in the shape the pop-up expects
  const departmentForModal = {
    department_id: myDepartmentId,
    department_name: deptName,
    lead_id: user?.user_id ?? user?.id,
  } as unknown as Department;

  // 1) CURRENT MEMBERS: the people in your table...
  const tableMembers: User[] = withLoad.map((a) => ({
    user_id: String(a.user_id),
    id: String(a.user_id),
    name: a.name,
    surname: a.surname ?? "",
    email: (a as unknown as { email?: string }).email ?? "",
    role: a.role,
    active: a.active,
    department_id: myDepartmentId,
  }));

  // ...plus people you just added who are not in the table data
  const tableIds = new Set(tableMembers.map((m) => String(m.user_id)));
  const extraMembers: User[] = addedUsers
    .filter((u) => !tableIds.has(String(u.user_id)))
    .map((u) => ({ ...u, department_id: myDepartmentId }));

  const membersForModal: User[] = [...tableMembers, ...extraMembers];

  // 2) PEOPLE YOU CAN ADD: they come from the /available route.
  const memberIds = new Set(membersForModal.map((m) => String(m.user_id)));
  const addableForModal = availableUsers
    .filter((u) => !memberIds.has(String(u.user_id)))
    .map((u) => ({ ...u, department_id: null })); // so they show in the "Add Members" tab

  const allUsersForModal = [...membersForModal, ...addableForModal];

  async function handleAddMembers(
    departmentId: string | number,
    userIds: (string | number)[],
  ) {
    const justAdded = availableUsers.filter((u) =>
      userIds.map(String).includes(String(u.user_id)),
    );
    await addMembers(departmentId, userIds);
    setAddedUsers((prev) => [...prev, ...justAdded]);
    setSuccessMessage(
      `${userIds.length} ${userIds.length === 1 ? "member was" : "members were"} added to ${deptName}.`,
    );
    await Promise.all([loadData(), loadAvailableUsers()]); // refresh the table and the list
  }

  async function handleRemoveMember(
    departmentId: string | number,
    userId: string | number,
  ) {
    await removeMember(departmentId, userId);
    setAddedUsers((prev) =>
      prev.filter((u) => String(u.user_id) !== String(userId)),
    );
    setSuccessMessage("");
    await Promise.all([loadData(), loadAvailableUsers()]);
  }

  return (
    <div className="space-y-4 p-6">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-xl font-semibold">Team &amp; workload</h1>
          <p className="text-sm text-muted-foreground">
            {deptName} · {withLoad.length} {withLoad.length === 1 ? "member" : "members"}
          </p>
        </div>

        {/* The Add member button */}
        <Button
          type="button"
          size="sm"
          className="bg-indigo-600 font-semibold text-white hover:bg-indigo-700"
          onClick={() => {
            setSuccessMessage("");
            void loadAvailableUsers(); // get the latest list of people you can add
            setManageOpen(true);
          }}
        >
          <Plus className="mr-1 size-4" />
          Add member
        </Button>
      </div>

      {/* Green message after members are added */}
      {successMessage && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
          {successMessage}
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Four number tiles */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {tiles.map((tile) => (
          <Card key={tile.label}>
            <CardContent className="space-y-1 p-4">
              <p className="text-xs text-muted-foreground">{tile.label}</p>
              <p className="text-3xl font-semibold">{tile.value}</p>
              <p className="text-xs text-muted-foreground">{tile.note}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* The table */}
      <div className="rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Agent</TableHead>
              <TableHead>Availability</TableHead>
              <TableHead>Open</TableHead>
              <TableHead>Waiting</TableHead>
              <TableHead>Breached</TableHead>
              <TableHead>Load</TableHead>
              <TableHead>Resolved 7d</TableHead>
              <TableHead>Avg 1st reply</TableHead>
              <TableHead>CSAT</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && withLoad.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} className="py-10 text-center text-sm text-muted-foreground">
                  Loading team members…
                </TableCell>
              </TableRow>
            ) : withLoad.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} className="py-10 text-center text-sm text-muted-foreground">
                  No agents or leads assigned to {deptName}.
                </TableCell>
              </TableRow>
            ) : (
              withLoad.map((a) => (
                <TableRow key={a.user_id}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <Avatar className="size-8">
                        <AvatarFallback className={`${a.colour} text-xs text-white`}>
                          {a.initials}
                        </AvatarFallback>
                      </Avatar>
                      <div>
                        <p className="text-sm font-medium">{a.fullName}</p>
                        <p className="text-xs text-muted-foreground">{a.role}</p>
                      </div>
                    </div>
                  </TableCell>

                  <TableCell className="text-sm">
                    <span className="flex items-center gap-2">
                      <span
                        className={`size-1.5 shrink-0 rounded-full ${
                          a.active ? "bg-emerald-500" : "bg-slate-300"
                        }`}
                      />
                      <span className={a.active ? "" : "text-muted-foreground"}>
                        {a.active ? "Available" : "Inactive"}
                      </span>
                    </span>
                  </TableCell>

                  <TableCell className="text-sm">{a.open_count}</TableCell>
                  <TableCell className="text-sm">{a.waiting_count}</TableCell>
                  <TableCell
                    className={`text-sm ${
                      a.breached_count > 0
                        ? "font-medium text-red-600"
                        : "text-muted-foreground"
                    }`}
                  >
                    {a.breached_count}
                  </TableCell>

                  {/* Load bar + the number */}
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 w-24 rounded-full bg-muted">
                        <div
                          className={`h-full rounded-full ${barColour(a.load)}`}
                          style={{
                            width: `${Math.min((a.load / BAR_FULL) * 100, 100)}%`,
                          }}
                        />
                      </div>
                      <span className="text-xs text-muted-foreground">
                        {a.load}
                      </span>
                    </div>
                  </TableCell>

                  <TableCell className="text-sm">{a.resolved_7d_count}</TableCell>
                  <TableCell className="text-sm">{formatDuration(a.avg_first_response_minutes)}</TableCell>
                  <TableCell className="text-sm">
                    {a.csat_pct !== null && a.csat_pct !== undefined ? `${a.csat_pct}%` : "—"}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* Rebalance hint: only shows when someone is far above the others */}
      {showHint && busiest && quietest && (
        <Card className="border-indigo-200 bg-indigo-50">
          <CardContent className="flex items-center gap-3 p-4">
            <Zap className="size-4 text-indigo-600" />
            <div className="flex-1">
              <p className="text-sm font-medium">
                {firstName(busiest.fullName)} has {busiest.load} tickets
                {busiest.breached_count > 0 &&
                  ` and ${busiest.breached_count} ${
                    busiest.breached_count === 1 ? "is" : "are"
                  } breached`}
                ; {firstName(quietest.fullName)} has {quietest.load}.
              </p>
              <p className="text-xs text-muted-foreground">
                Open All tickets and move a couple of {firstName(busiest.fullName)}
                &apos;s tickets to {firstName(quietest.fullName)}.
              </p>
            </div>
            <Button variant="outline" size="sm" asChild>
              <Link to="/department-lead/ticket-queue">Rebalance</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      <p className="text-xs text-muted-foreground">
        Only members of {deptName} are listed. Admins and other departments
        never appear here.
      </p>

      {/* The pop-up for adding/removing members */}
      <Dialog open={manageOpen} onOpenChange={setManageOpen}>
        <DialogContent className="sm:max-w-lg">
          {availableError && (
            <div className="rounded-md border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-800">
              The list of people you can add could not load: {availableError}
            </div>
          )}
          <ManageMembersModal
            department={departmentForModal}
            allUsers={allUsersForModal}
            onAddMembers={handleAddMembers}
            onRemoveMember={handleRemoveMember}
            onClose={() => setManageOpen(false)}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}