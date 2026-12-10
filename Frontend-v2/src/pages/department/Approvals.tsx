import { useCallback, useEffect, useState } from "react";

import { Avatar, AvatarFallback } from "#components/ui/avatar";
import { Badge } from "#components/ui/badge";
import { Button } from "#components/ui/button";
import { Label } from "#components/ui/label";
import { RadioGroup, RadioGroupItem } from "#components/ui/radio-group";
import {
  Sheet,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "#components/ui/sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "#components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "#components/ui/tabs";
import { Textarea } from "#components/ui/textarea";
import { useAuth } from "../../context/AuthContext";
import {
  approveTicket,
  fetchTickets,
  rejectTicket,
} from "../../services/ticketService";
import type { Ticket as ApiTicket } from "#types/ticket.types";
import { fetchCategories, type CategoryField } from "../../services/categoryService";
import { avatarColor } from "../systemAdmin/Users";
import { cn } from "#lib/utils";

type Choice = "approve" | "reject";
type TabName = "waiting" | "decided";

function initialsOf(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .slice(0, 2)
    .join("");
}

function formatWaiting(createdAt: string): string {
  const diffMins = Math.max(0, Math.floor((Date.now() - new Date(createdAt).getTime()) / 60_000));
  if (diffMins < 60) return `${Math.max(1, diffMins)}m`;
  const h = Math.floor(diffMins / 60);
  if (h < 24) return `${h}h`;
  return `${Math.floor(h / 24)}d`;
}

function getDateFromExtraFields(
  extra?: Record<string, unknown>,
  fields: CategoryField[] = [],
): string {
  if (!extra) return "—";
  const dateField = fields.find((field) => field.type === "date");
  if (!dateField) return "—";
  const value = extra[dateField.label];
  if (value === undefined || value === null || String(value).trim() === "") return "—";

  const dateText = String(value);
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(dateText) ? `${dateText}T00:00:00` : dateText);
  if (Number.isNaN(date.getTime())) return dateText;
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function getDetailEntries(t: ApiTicket): { label: string; value: string }[] {
  const entries: { label: string; value: string }[] = [];
  if (t.category_name) {
    entries.push({ label: "Category", value: t.category_name });
  }
  if (t.description) {
    entries.push({ label: "Description", value: t.description });
  }
  if (t.extra_fields && typeof t.extra_fields === "object") {
    for (const [k, v] of Object.entries(t.extra_fields)) {
      if (v !== undefined && v !== null && String(v).trim() !== "") {
        entries.push({ label: k, value: String(v) });
      }
    }
  }
  entries.push({
    label: "Submitted",
    value: new Date(t.created_at).toLocaleString("en-GB", {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }),
  });
  return entries;
}

export default function Approvals() {
  const { user } = useAuth();
  const [waitingList, setWaitingList] = useState<ApiTicket[]>([]);
  const [decidedList, setDecidedList] = useState<ApiTicket[]>([]);
  const [categoryFields, setCategoryFields] = useState<Record<number, CategoryField[]>>({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<TabName>("waiting");
  const [openId, setOpenId] = useState<number | null>(null);

  // What the lead fills in inside the panel
  const [choice, setChoice] = useState<Choice | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");

  const loadApprovals = useCallback(async () => {
    try {
      setLoading(true);
      setLoadError(null);
      const [waitingRes, decidedRes, categories] = await Promise.all([
        fetchTickets({ status: "Pending approval", limit: 100 }),
        fetchTickets({ approval_decision: "decided", limit: 100 }),
        fetchCategories(),
      ]);
      setWaitingList(waitingRes.tickets || []);
      setDecidedList(decidedRes.tickets || []);
      setCategoryFields(
        Object.fromEntries(categories.map((category) => [category.category_id, category.extra_fields])),
      );
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Failed to load approval requests.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadApprovals();
  }, [loadApprovals]);

  const visible = activeTab === "waiting" ? waitingList : decidedList;
  const current = [...waitingList, ...decidedList].find((r) => r.ticket_id === openId) || null;

  function openRequest(id: number) {
    setOpenId(id);
    setChoice(null);
    setReason("");
    setError("");
  }

  function closePanel() {
    setOpenId(null);
  }

  async function submitDecision() {
    if (!choice || !openId) return;

    // A reason is a must when rejecting
    if (choice === "reject" && reason.trim() === "") {
      setError("Please write a reason. The employee will see it.");
      return;
    }

    try {
      setSubmitting(true);
      setError("");
      if (choice === "approve") {
        await approveTicket(openId, reason.trim() || undefined);
      } else {
        await rejectTicket(openId, reason.trim());
      }
      closePanel();
      await loadApprovals();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit decision.");
    } finally {
      setSubmitting(false);
    }
  }

  const deptName = user?.department_name || waitingList[0]?.department_name || decidedList[0]?.department_name || "Department";

  return (
    <div className="space-y-4 p-6">
      {/* Header */}
      <div>
        <h1 className="text-xl font-semibold">Approvals</h1>
        <p className="text-sm text-muted-foreground">
          {deptName} requests that need your sign-off before work starts
        </p>
      </div>

      {loadError && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {loadError}
        </div>
      )}

      {/* Tabs */}
      <Tabs
        value={activeTab}
        onValueChange={(value) => setActiveTab(value as TabName)}
      >
        <TabsList>
          <TabsTrigger value="waiting">
            Waiting for me
            <span className="ml-1.5 text-xs text-muted-foreground">
              {waitingList.length}
            </span>
          </TabsTrigger>
          <TabsTrigger value="decided">
            Decided by me
            <span className="ml-1.5 text-xs text-muted-foreground">
              {decidedList.length}
            </span>
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {/* The table */}
      <div className="rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Ref</TableHead>
              <TableHead>Request</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Date needed</TableHead>
              <TableHead>{activeTab === "waiting" ? "Waiting" : "Decision"}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && visible.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="py-10 text-center text-sm text-muted-foreground">
                  Loading requests…
                </TableCell>
              </TableRow>
            ) : visible.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={5}
                  className="py-10 text-center text-sm text-muted-foreground"
                >
                  {activeTab === "waiting"
                    ? "Nothing is waiting for you."
                    : "You haven't decided on anything yet."}
                </TableCell>
              </TableRow>
            ) : (
              visible.map((r) => {
                const reqName = r.requester_name || "Unknown";
                const place = r.requester_department_name || r.requester_email || "Employee";
                return (
                  <TableRow
                    key={r.ticket_id}
                    className="cursor-pointer hover:bg-slate-50"
                    data-state={openId === r.ticket_id ? "selected" : undefined}
                    onClick={() => openRequest(r.ticket_id)}
                  >
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      HD-{r.ticket_id}
                    </TableCell>
                    <TableCell>
                      <p className="text-sm font-medium">{r.title}</p>
                      <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Avatar className="size-4">
                          <AvatarFallback    className={cn(
                              "text-[8px] font-semibold text-white",
                              avatarColor(user.user_id)
                            )}>
                            {initialsOf(reqName)}
                          </AvatarFallback>
                        </Avatar>
                        {reqName} · {place}
                      </p>
                    </TableCell>
                    <TableCell className="text-sm">{r.category_name || "—"}</TableCell>
                    <TableCell className="text-sm">
                      {getDateFromExtraFields(r.extra_fields, categoryFields[r.ticket_category_id ?? -1])}
                    </TableCell>
                    <TableCell className="text-sm">
                      {activeTab === "waiting" ? (
                        formatWaiting(r.created_at)
                      ) : (
                        <Badge
                          className={
                            r.approval_decision === "approved"
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-red-100 text-red-700"
                          }
                        >
                          {r.approval_decision === "approved" ? "Approved" : "Rejected"}
                        </Badge>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      <p className="text-xs text-muted-foreground">
        Only requests for {deptName} appear here. Approving starts the SLA clock.
      </p>

      {/* The panel that slides in from the right */}
      <Sheet
        open={openId !== null}
        onOpenChange={(open) => {
          if (!open) closePanel();
        }}
      >
        <SheetContent side="right" className="flex flex-col gap-0 p-0 sm:max-w-md">
          {current && (
            <>
              {/* Top part */}
              <SheetHeader className="border-b p-6">
                <p className="font-mono text-xs text-muted-foreground">
                  HD-{current.ticket_id}
                </p>
                <SheetTitle className="text-lg">{current.title}</SheetTitle>
                <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                  <Avatar className="size-5">
                    <AvatarFallback className="text-[9px]">
                      {initialsOf(current.requester_name || "Unknown")}
                    </AvatarFallback>
                  </Avatar>
                  {current.requester_name || "Unknown"} · {current.requester_department_name || current.requester_email || "Employee"}
                  {!current.approval_decision && (
                    <Badge className="bg-violet-100 text-violet-700">
                      Pending approval
                    </Badge>
                  )}
                </div>
              </SheetHeader>

              {/* Middle part: everything the employee filled in */}
              <div className="flex-1 space-y-5 overflow-y-auto p-6">
                <div className="space-y-3">
                  {getDetailEntries(current).map((d) => (
                    <div key={d.label}>
                      <p className="text-xs text-muted-foreground">{d.label}</p>
                      <p className="text-sm whitespace-pre-wrap">{d.value}</p>
                    </div>
                  ))}
                </div>

                {/* Not decided yet: show the choice and the reason box */}
                {!current.approval_decision && (
                  <>
                    <div className="space-y-2">
                      <p className="text-sm font-medium">Decision</p>
                      <RadioGroup
                        value={choice ?? ""}
                        onValueChange={(value) => {
                          setChoice(value as Choice);
                          setError("");
                        }}
                        className="grid grid-cols-2 gap-3"
                      >
                        <label
                          className={`flex cursor-pointer items-start gap-2 rounded-lg border p-3 ${
                            choice === "approve"
                              ? "border-emerald-500 bg-emerald-50"
                              : ""
                          }`}
                        >
                          <RadioGroupItem value="approve" className="mt-0.5" />
                          <div>
                            <p className="text-sm font-medium text-emerald-700">
                              Approve
                            </p>
                            <p className="text-xs text-muted-foreground">
                              Goes to the queue as Open
                            </p>
                          </div>
                        </label>

                        <label
                          className={`flex cursor-pointer items-start gap-2 rounded-lg border p-3 ${
                            choice === "reject"
                              ? "border-red-500 bg-red-50"
                              : ""
                          }`}
                        >
                          <RadioGroupItem value="reject" className="mt-0.5" />
                          <div>
                            <p className="text-sm font-medium text-red-700">
                              Reject
                            </p>
                            <p className="text-xs text-muted-foreground">
                              Request is cancelled
                            </p>
                          </div>
                        </label>
                      </RadioGroup>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="reason">
                        Reason · {(current.requester_name || "Employee").split(" ")[0]} will see this
                      </Label>
                      <Textarea
                        id="reason"
                        rows={4}
                        value={reason}
                        onChange={(e) => {
                          setReason(e.target.value);
                          setError("");
                        }}
                        aria-invalid={error !== ""}
                      />
                      {error ? (
                        <p className="text-xs text-red-600">{error}</p>
                      ) : (
                        <p className="text-xs text-muted-foreground">
                          Required when rejecting. Emailed and shown on the request.
                        </p>
                      )}
                    </div>
                  </>
                )}

                {/* Already decided: show what happened */}
                {current.approval_decision && (
                  <div
                    className={`rounded-lg border p-3 text-sm ${
                      current.approval_decision === "approved"
                        ? "border-emerald-200 bg-emerald-50"
                        : "border-red-200 bg-red-50"
                    }`}
                  >
                    <p className="font-medium">
                      You {current.approval_decision} this request.
                    </p>
                    {current.approval_reason && (
                      <p className="mt-1 text-muted-foreground">
                        Reason: {current.approval_reason}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Bottom buttons */}
              <SheetFooter className="flex-row justify-end gap-2 border-t p-4">
                <Button variant="outline" size="sm" onClick={closePanel}>
                  {current.approval_decision ? "Close" : "Cancel"}
                </Button>
                {!current.approval_decision && (
                  <Button
                    size="sm"
                    variant={choice === "reject" ? "destructive" : "default"}
                    disabled={!choice || submitting}
                    onClick={submitDecision}
                  >
                    {submitting
                      ? "Submitting…"
                      : choice === "reject"
                        ? "Reject request"
                        : choice === "approve"
                          ? "Approve request"
                          : "Submit decision"}
                  </Button>
                )}
              </SheetFooter>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
