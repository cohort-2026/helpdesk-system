import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { ChevronDown, Star } from "lucide-react";

import { Avatar, AvatarFallback } from "#components/ui/avatar";
import { Badge } from "#components/ui/badge";
import { Button } from "#components/ui/button";
import { Checkbox } from "#components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "#components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "#components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "#components/ui/tabs";
import { useAuth } from "../../context/AuthContext";
import {
  assignTicket,
  fetchAgents,
  fetchTickets,
  rerouteTicket,
  updateTicket,
  type TicketMovePayload,
} from "../../services/ticketService";
import type {
  AgentUser,
  Ticket as ApiTicket,
  TicketPriority,
} from "#types/ticket.types";
import { MoveTicketDialog } from "#components/MoveTicket";
import { avatarColor } from "../systemAdmin/Users";
import { cn } from "#lib/utils";

type TabName = "unassigned" | "open" | "waiting" | "pending" | "resolved";

const tabs: { value: TabName; label: string }[] = [
  { value: "unassigned", label: "Unassigned" },
  { value: "open", label: "Open" },
  { value: "waiting", label: "Waiting on employee" },
  { value: "pending", label: "Pending approval" },
  { value: "resolved", label: "Resolved (7 days)" },
];

function priorityClass(priority: string) {
  if (priority === "High") return "bg-orange-100 text-orange-700";
  if (priority === "Low") return "bg-slate-100 text-slate-600";
  return "bg-blue-100 text-blue-700";
}

function formatDuration(minutes: number): string {
  if (minutes < 60) return `${Math.max(1, Math.round(minutes))}m`;
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (h < 24) return m > 0 ? `${h}h ${m}m` : `${h}h`;
  const d = Math.floor(h / 24);
  const remH = h % 24;
  return remH > 0 ? `${d}d ${remH}h` : `${d}d`;
}

function getAgeText(createdAt: string): string {
  const diffMins = Math.max(
    0,
    Math.floor((Date.now() - new Date(createdAt).getTime()) / 60_000),
  );
  return formatDuration(diffMins);
}

function getSlaInfo(t: ApiTicket): { label: string | null; className: string } {
  if (["Resolved", "Closed", "Cancelled"].includes(t.ticket_status)) {
    return { label: null, className: "" };
  }
  const dueStr =
    t.resolution_due_at ||
    new Date(new Date(t.created_at).getTime() + 24 * 3_600_000).toISOString();
  const diffMs = new Date(dueStr).getTime() - Date.now();
  const diffMins = Math.round(Math.abs(diffMs) / 60_000);
  if (diffMs < 0) {
    return {
      label: `Breached ${formatDuration(diffMins)}`,
      className: "bg-red-100 text-red-700",
    };
  }
  if (diffMins <= 240) {
    return {
      label: `Due in ${formatDuration(diffMins)}`,
      className: "bg-amber-100 text-amber-800",
    };
  }
  return {
    label: `Due in ${formatDuration(diffMins)}`,
    className: "bg-slate-100 text-slate-600",
  };
}

function initialsOf(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .slice(0, 2)
    .join("");
}

function FeedbackStars({ rating }: { rating?: number }) {
  if (!rating) return <span className="text-xs text-slate-400">Not rated</span>;
  return (
    <span
      className="flex gap-0.5"
      role="img"
      aria-label={`Rated ${rating} out of 5`}
    >
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          className={
            star <= rating
              ? "size-3 fill-amber-400 text-amber-400"
              : "size-3 text-slate-300"
          }
        />
      ))}
    </span>
  );
}

function getTabForTicket(t: ApiTicket): TabName | null {
  if (t.ticket_status === "Cancelled") return null;
  if (t.ticket_status === "Resolved" || t.ticket_status === "Closed") {
    const refTime = new Date(
      t.resolved_at || t.updated_at || t.created_at,
    ).getTime();
    if (Date.now() - refTime <= 7 * 86_400_000) return "resolved";
    return null;
  }
  if (t.ticket_status === "Pending approval") return "pending";
  if (t.ticket_status === "Waiting on employee") return "waiting";
  if (!t.assignee_id) return "unassigned";
  return "open";
}

function AssignMenu({
  agents,
  openCounts,
  onPick,
  variant = "outline",
  className,
  children,
}: {
  agents: AgentUser[];
  openCounts: Record<string, number>;
  onPick: (agent: AgentUser) => void;
  variant?: "outline" | "ghost";
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant={variant} size="sm" className={className} />}
      >
        {children}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Assign to</DropdownMenuLabel>
          {agents.length === 0 ? (
            <DropdownMenuItem disabled>No agents available</DropdownMenuItem>
          ) : (
            agents.map((agent) => {
              const fullName = [agent.name, agent.surname]
                .filter(Boolean)
                .join(" ");
              return (
                <DropdownMenuItem
                  key={agent.user_id}
                  onClick={() => onPick(agent)}
                  className="justify-between"
                >
                  <span className="truncate">{fullName}</span>
                  <span className="text-xs text-muted-foreground">
                    {openCounts[String(agent.user_id)] ?? 0} open
                  </span>
                </DropdownMenuItem>
              );
            })
          )}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export default function TicketQueue() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [tickets, setTickets] = useState<ApiTicket[]>([]);
  const [agents, setAgents] = useState<AgentUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<TabName>("unassigned");
  const [selected, setSelected] = useState<number[]>([]);

  const [ticketToMove, setTicketToMove] = useState<ApiTicket | null>(null);

  const deptId = user?.department_id ?? undefined;

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const requestedDepartmentId = Number(deptId);
      const agentsPromise =
        Number.isSafeInteger(requestedDepartmentId) && requestedDepartmentId > 0
          ? fetchAgents(requestedDepartmentId)
          : Promise.resolve([]);
      const [ticketsRes, agentsList] = await Promise.all([
        fetchTickets({ limit: 100 }),
        agentsPromise,
      ]);
      setTickets(ticketsRes.tickets || []);
      setAgents(
        agentsList.filter(
          (agent) =>
            agent.role === "Agent" &&
            Number(agent.department_id) === requestedDepartmentId,
        ),
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load ticket queue.",
      );
    } finally {
      setLoading(false);
    }
  }, [deptId]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) return loadData();
    });
    return () => {
      active = false;
    };
  }, [loadData]);

  const openCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const t of tickets) {
      if (
        t.assignee_id &&
        !["Resolved", "Closed", "Cancelled"].includes(t.ticket_status)
      ) {
        const key = String(t.assignee_id);
        counts[key] = (counts[key] ?? 0) + 1;
      }
    }
    return counts;
  }, [tickets]);

  const visible = useMemo(
    () => tickets.filter((t) => getTabForTicket(t) === activeTab),
    [tickets, activeTab],
  );

  const activeCount = useMemo(
    () =>
      tickets.filter(
        (t) => !["Resolved", "Closed", "Cancelled"].includes(t.ticket_status),
      ).length,
    [tickets],
  );

  const allTicked =
    visible.length > 0 && visible.every((t) => selected.includes(t.ticket_id));

  function countFor(tab: TabName) {
    return tickets.filter((t) => getTabForTicket(t) === tab).length;
  }

  function changeTab(tab: TabName) {
    setActiveTab(tab);
    setSelected([]);
  }

  function toggleOne(id: number) {
    setSelected((now) =>
      now.includes(id) ? now.filter((x) => x !== id) : [...now, id],
    );
  }

  async function assign(ids: number[], agent: AgentUser) {
    try {
      setBusy(true);
      setError(null);
      await Promise.all(
        ids.map((id) => assignTicket(id, String(agent.user_id))),
      );
      setSelected([]);
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to assign ticket(s).",
      );
    } finally {
      setBusy(false);
    }
  }

  async function bulkSetPriority(priority: TicketPriority) {
    if (selected.length === 0) return;
    try {
      setBusy(true);
      setError(null);
      await Promise.all(selected.map((id) => updateTicket(id, { priority })));
      setSelected([]);
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update priority.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleMove(payload: TicketMovePayload) {
    try {
      setBusy(true);
      setError(null);
      await rerouteTicket(payload);
      setTicketToMove(null);
      const movedTicketId = Number(
        String(payload.ticketId).replace(/^HD-/i, ""),
      );
      setSelected((current) => current.filter((id) => id !== movedTicketId));
      await loadData();
    } catch (err) {
      if (err instanceof Error) throw err;
      throw new Error("Failed to move ticket.", { cause: err });
    } finally {
      setBusy(false);
    }
  }

  function handleExportCsv() {
    const rows = [
      [
        "Ref",
        "Title",
        "Requester",
        "Category",
        "Priority",
        "Status",
        "Assignee",
        "Created",
      ],
      ...visible.map((t) => [
        `HD-${t.ticket_id}`,
        `"${(t.title || "").replace(/"/g, '""')}"`,
        `"${(t.requester_name || "").replace(/"/g, '""')}"`,
        `"${(t.category_name || "—").replace(/"/g, '""')}"`,
        t.ticket_priority,
        t.ticket_status,
        `"${(t.assignee_name || "Unassigned").replace(/"/g, '""')}"`,
        t.created_at,
      ]),
    ];
    const csv = rows.map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `tickets-${activeTab}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const deptName =
    user?.department_name || tickets[0]?.department_name || "Department";

  return (
    <div className="space-y-4 p-6">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-xl font-semibold">All tickets</h1>
          <p className="text-sm text-muted-foreground">
            {deptName} · {activeCount} active{" "}
            {activeCount === 1 ? "ticket" : "tickets"}
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={handleExportCsv}
          disabled={visible.length === 0}
        >
          Export
        </Button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Tabs with counts */}
      <Tabs
        value={activeTab}
        onValueChange={(value) => changeTab(value as TabName)}
      >
        <TabsList>
          {tabs.map((tab) => (
            <TabsTrigger key={tab.value} value={tab.value}>
              {tab.label}
              <span className="ml-1.5 text-xs text-muted-foreground">
                {countFor(tab.value)}
              </span>
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {/* Black bar: only shows when something is ticked */}
      {selected.length > 0 && (
        <div className="flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm text-white">
          <span className="font-medium">{selected.length} selected</span>
          <span className="mx-2 h-4 w-px bg-white/30" />

          <AssignMenu
            agents={agents}
            openCounts={openCounts}
            onPick={(agent) => assign(selected, agent)}
            variant="ghost"
            className="text-white hover:bg-white/10 hover:text-white"
          >
            Assign <ChevronDown className="ml-1 size-3" />
          </AssignMenu>

          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  className="text-white hover:bg-white/10 hover:text-white"
                />
              }
            >
              Set priority <ChevronDown className="ml-1 size-3" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              <DropdownMenuGroup>
                <DropdownMenuLabel>Priority</DropdownMenuLabel>
                {(["Urgent", "High", "Medium", "Low"] as TicketPriority[]).map(
                  (p) => (
                    <DropdownMenuItem
                      key={p}
                      onClick={() => bulkSetPriority(p)}
                    >
                      {p}
                    </DropdownMenuItem>
                  ),
                )}
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}

      {/* The table */}
      <div className="rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10">
                <Checkbox
                  checked={allTicked}
                  onCheckedChange={(checked) =>
                    setSelected(checked ? visible.map((t) => t.ticket_id) : [])
                  }
                  aria-label="Select all tickets"
                />
              </TableHead>
              <TableHead>Ref</TableHead>
              <TableHead>Subject</TableHead>
              <TableHead>Category</TableHead>
              <TableHead>Priority</TableHead>
              <TableHead>SLA</TableHead>
              <TableHead>Age</TableHead>
              <TableHead>Assignee</TableHead>
              <TableHead>
                {activeTab === "resolved" ? "CSAT rating" : "Actions"}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && tickets.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={9}
                  className="py-10 text-center text-sm text-muted-foreground"
                >
                  Loading tickets…
                </TableCell>
              </TableRow>
            ) : visible.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={9}
                  className="py-10 text-center text-sm text-muted-foreground"
                >
                  No tickets in this tab.
                </TableCell>
              </TableRow>
            ) : (
              visible.map((t) => {
                const sla = getSlaInfo(t);
                return (
                  <TableRow
                    key={t.ticket_id}
                    data-state={
                      selected.includes(t.ticket_id) ? "selected" : undefined
                    }
                  >
                    <TableCell>
                      <Checkbox
                        checked={selected.includes(t.ticket_id)}
                        onCheckedChange={() => toggleOne(t.ticket_id)}
                        aria-label={`Select HD-${t.ticket_id}`}
                      />
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      HD-{t.ticket_id}
                    </TableCell>
                    <TableCell>
                      <button
                        type="button"
                        onClick={() =>
                          navigate(`/department-lead/tickets/${t.ticket_id}`)
                        }
                        className="text-left hover:underline"
                      >
                        <p className="text-sm font-medium">{t.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {t.requester_name || "Unknown"}
                        </p>
                      </button>
                    </TableCell>
                    <TableCell className="text-sm">
                      {t.category_name || "—"}
                    </TableCell>
                    <TableCell>
                      <Badge className={priorityClass(t.ticket_priority)}>
                        {t.ticket_priority}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {sla.label ? (
                        <Badge className={sla.className}>{sla.label}</Badge>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {getAgeText(t.created_at)}
                    </TableCell>
                    <TableCell>
                      <AssignMenu
                        agents={agents}
                        openCounts={openCounts}
                        onPick={(agent) => assign([t.ticket_id], agent)}
                        variant="outline"
                        className="h-8"
                      >
                        {t.assignee_name ? (
                          <>
                            <Avatar className="mr-1.5 size-5">
                              <AvatarFallback
                                className={cn(
                                  "text-[8px] font-semibold text-white",
                                  avatarColor(user.user_id),
                                )}
                              >
                                {initialsOf(t.assignee_name)}
                              </AvatarFallback>
                            </Avatar>
                            {t.assignee_name.split(" ")[0]}
                          </>
                        ) : (
                          "Unassigned"
                        )}
                        <ChevronDown className="ml-1 size-3" />
                      </AssignMenu>
                    </TableCell>
                    <TableCell>
                      {activeTab === "resolved" ? (
                        <FeedbackStars rating={t.feedback?.rating} />
                      ) : (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={busy || t.ticket_department_id == null}
                          onClick={() => setTicketToMove(t)}
                          aria-label={`Move HD-${t.ticket_id} to another department`}
                        >
                          Move
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      {ticketToMove && (
        <MoveTicketDialog
          open={ticketToMove !== null}
          onOpenChange={(open) => {
            if (!open && !busy) setTicketToMove(null);
          }}
          ticket={{
            id: `HD-${ticketToMove.ticket_id}`,
            subject: ticketToMove.title,
            departmentId: ticketToMove.ticket_department_id,
            department: ticketToMove.department_name || deptName,
            requesterName: ticketToMove.requester_name || "there",
          }}
          onMove={handleMove}
        />
      )}
    </div>
  );
}
