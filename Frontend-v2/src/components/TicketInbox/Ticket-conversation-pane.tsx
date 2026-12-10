import { useEffect, useRef, useState } from "react";
import {
  ArrowRightLeft,
  AtSign,
  Check,
  ChevronDown,
  Lock,
  MoreHorizontal,
  Paperclip,
  Search,
  X,
  Zap,
} from "lucide-react";
import { Avatar, AvatarFallback } from "#components/ui/avatar";
import { Badge } from "#components/ui/badge";
import { Button } from "#components/ui/button";
import {
  firstName,
  type Status,
  type Ticket,
  type TimelineItem,
} from "./ticket-data";
import { MoveTicketDialog } from "#components/MoveTicket";
import {
  fetchMacros,
  incrementMacroUses,
  type Macro,
  type MacroStatusAction,
} from "../../services/macroService";

export function TicketConversationPane({
  ticket,
  timeline,
  commentsLoading = false,
  timelineError,
  agentName,
  agentInitials,
  onSetStatus,
  onSend,
  onMove,
}: {
  ticket: Ticket;
  timeline: TimelineItem[];
  commentsLoading?: boolean;
  timelineError?: string | null;
  agentName: string;
  agentInitials: string;
  onSetStatus: (status: Status) => void;
  onSend: (text: string, internal: boolean, setWaiting: boolean) => void;
  onMove: (payload: import("../../services/ticketService").TicketMovePayload) => Promise<void>;
}) {
  const [tab, setTab] = useState<"public" | "internal">("public");
  const [text, setText] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  // Macros state
  const [macrosOpen, setMacrosOpen] = useState(false);
  const [macros, setMacros] = useState<Macro[]>([]);
  const [macrosLoading, setMacrosLoading] = useState(false);
  const [macroSearch, setMacroSearch] = useState("");
  const [appliedMacro, setAppliedMacro] = useState<Macro | null>(null);
  const macroBoxRef = useRef<HTMLDivElement>(null);

  // Load active macros for this agent/department
  useEffect(() => {
    let active = true;
    setMacrosLoading(true);
    fetchMacros({ active: true })
      .then((list) => {
        if (active) setMacros(list);
      })
      .catch(() => {
        if (active) setMacros([]);
      })
      .finally(() => {
        if (active) setMacrosLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Close macro picker when clicking outside
  useEffect(() => {
    if (!macrosOpen) return;
    const onDown = (e: MouseEvent) => {
      if (macroBoxRef.current && !macroBoxRef.current.contains(e.target as Node)) {
        setMacrosOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [macrosOpen]);

  const MACRO_STATUS_MAP: Record<MacroStatusAction, Status | null> = {
    none: null,
    open: "Open",
    waiting_on_employee: "Waiting on employee",
    resolved: "Resolved",
  };

  const applyMacro = (m: Macro) => {
    const filled = m.body
      .replace(/\{\{\s*requester\.first_name\s*\}\}/g, firstName(ticket.requester || "there"))
      .replace(/\{\{\s*ticket\.ref\s*\}\}/g, ticket.id)
      .replace(/\{\{\s*ticket\.title\s*\}\}/g, ticket.title)
      .replace(/\{\{\s*agent\.first_name\s*\}\}/g, firstName(agentName || "Support"));

    setText((prev) => (prev.trim() ? `${prev.trimEnd()}\n\n${filled}` : filled));
    setTab("public");
    setAppliedMacro(m);
    setMacrosOpen(false);
    setMacroSearch("");
  };

  const filteredMacros = macros.filter((m) => {
    const q = macroSearch.trim().toLowerCase();
    if (!q) return true;
    return m.title.toLowerCase().includes(q) || m.body.toLowerCase().includes(q);
  });

  // Scroll to the newest message when something is added
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [timeline.length, ticket.id]);

  const send = (setWaiting: boolean) => {
    if (!text.trim()) return;
    const macroStatus = appliedMacro ? MACRO_STATUS_MAP[appliedMacro.status] : null;
    const shouldSetWaiting = setWaiting || macroStatus === "Waiting on employee";

    onSend(text.trim(), tab === "internal", shouldSetWaiting);

    if (!setWaiting && macroStatus && macroStatus !== "Waiting on employee") {
      onSetStatus(macroStatus);
    }

    if (appliedMacro) {
      incrementMacroUses(appliedMacro.macro_id).catch(() => {});
    }

    setText("");
    setAppliedMacro(null);
    setMenuOpen(false);
  };

  const internal = tab === "internal";

  return (
    <section className="flex min-w-0 flex-1 flex-col bg-slate-50">
      {/* ---------- Title + action bar ---------- */}
      <div className="border-b bg-white px-5 py-3">
        <p className="text-[11px] text-slate-500">
          {ticket.department || "Department"} · <span className="font-mono">{ticket.id}</span>
        </p>
        <h1 className="mt-0.5 text-sm font-semibold">{ticket.title}</h1>

        <div className="mt-3 flex items-center gap-1.5 flex-wrap">
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5 text-xs"
            onClick={() => setOpen(true)}
          >
            <ArrowRightLeft className="size-3.5" />
            Move
          </Button>
          {/* <Button
            variant={ticket.status === "Open" ? "secondary" : "outline"}
            onClick={() => onSetStatus("Open")}
            className="h-7 rounded-md px-2.5 text-[11px]"
          >
            Open
          </Button>
          <Button
            variant={ticket.status === "Waiting on employee" ? "secondary" : "outline"}
            onClick={() => onSetStatus("Waiting on employee")}
            className="h-7 rounded-md px-2.5 text-[11px]"
          >
            Waiting on employee
          </Button>
          <Button
            variant={ticket.status === "Pending approval" ? "secondary" : "outline"}
            onClick={() => onSetStatus("Pending approval")}
            className="h-7 rounded-md px-2.5 text-[11px]"
          >
            Pending approval
          </Button>
          <Button
            variant={ticket.status === "Resolved" ? "secondary" : "default"}
            onClick={() => onSetStatus("Resolved")}
            className="h-7 gap-1 rounded-md bg-indigo-600 px-2.5 text-[11px] text-white hover:bg-indigo-700"
          >
            <Check className="size-3" /> Resolve
          </Button>
          <Button
            variant={ticket.status === "Closed" ? "secondary" : "outline"}
            onClick={() => onSetStatus("Closed")}
            className="h-7 rounded-md px-2.5 text-[11px]"
          >
            Close
          </Button> */}
        </div>
      </div>
      <MoveTicketDialog
        open={open}
        onOpenChange={setOpen}
        ticket={{
          id: ticket.id,
          subject: ticket.title,
          departmentId: ticket.departmentId ?? null,
          department: ticket.department ?? "",
          requesterName: ticket.requester,
        }}
        onMove={onMove}
      />


      {/* ---------- Messages ---------- */}
      <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
        {timelineError && (
          <p className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700" role="alert">
            {timelineError}
          </p>
        )}
        {commentsLoading ? (
          <div className="space-y-3 animate-pulse">
            {[1, 2, 3].map((i) => (
              <div key={i} className="rounded-lg border bg-white p-3 space-y-2">
                <div className="flex items-center gap-2">
                  <div className="size-5 rounded-full bg-slate-200" />
                  <div className="h-2.5 w-24 rounded bg-slate-200" />
                </div>
                <div className="h-2 w-full rounded bg-slate-200" />
                <div className="h-2 w-3/4 rounded bg-slate-200" />
              </div>
            ))}
          </div>
        ) : timeline.length === 0 ? (
          <p className="text-center text-xs text-slate-400 mt-8">
            No messages yet.
          </p>
        ) : (
          timeline.map((item) =>
            item.kind === "event" ? (
              // Grey line for things that happened (status changes, etc.)
              <div
                key={item.id}
                className="flex items-center gap-2 px-1 text-[11px] text-slate-500"
              >
                <span className="size-1.5 rounded-full bg-slate-300" />
                <span className="flex-1">{item.text}</span>
                <span>{item.time}</span>
              </div>
            ) : (
              // White box for replies, yellow box for internal notes
              <div
                key={item.id}
                className={`rounded-lg border p-3 ${
                  item.internal ? "border-amber-200 bg-amber-50" : "bg-white"
                }`}
              >
                <div className="flex items-center gap-2">
                  <Avatar className="size-5">
                    <AvatarFallback
                      className={`${item.colour} text-[8px] font-semibold text-white`}
                    >
                      {item.initials}
                    </AvatarFallback>
                  </Avatar>
                  <span className="text-xs font-semibold">{item.author}</span>
                  {item.role && (
                    <span className="text-[11px] text-slate-500">
                      {item.role}
                    </span>
                  )}
                  {item.internal && (
                    <Badge
                      variant="outline"
                      className="h-4 gap-0.5 rounded px-1.5 py-0 text-[10px] font-medium text-amber-800 border-amber-300 bg-amber-100"
                    >
                      <Lock className="size-2.5" /> Internal note
                    </Badge>
                  )}
                  <span className="flex-1" />
                  <span className="text-[11px] text-slate-500">
                    {item.time}
                  </span>
                </div>
                <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed">
                  {item.body}
                </p>
                {item.file && (
                  <span className="mt-2 inline-flex items-center gap-1 rounded-md border bg-white px-2 py-1 text-[11px] text-slate-600">
                    <Paperclip className="size-3" /> {item.file}
                  </span>
                )}
              </div>
            ),
          )
        )}
        <div ref={bottomRef} />
      </div>

      {/* ---------- Reply box ---------- */}
      <div className="border-t bg-white p-3">
        <div
          className={`rounded-lg border ${internal ? "border-amber-200 bg-amber-50" : "bg-white"}`}
        >
          <div className="flex items-center justify-between px-2 pt-2">
            <div className="inline-flex gap-0.5 rounded-md bg-slate-100 p-0.5">
              <button
                type="button"
                onClick={() => setTab("public")}
                className={`rounded px-2.5 py-1 text-[11px] ${!internal ? "bg-white font-medium shadow-sm" : "text-slate-500"}`}
              >
                Public reply
              </button>
              <button
                type="button"
                onClick={() => setTab("internal")}
                className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-[11px] ${internal ? "bg-white font-medium shadow-sm" : "text-slate-500"}`}
              >
                <Lock className="size-3" /> Internal note
              </button>
            </div>
            <span className="text-[10px] text-slate-500">
              {internal
                ? "Only agents can see this"
                : `Emailed to ${firstName(ticket.requester)}`}
            </span>
          </div>

          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={3}
            placeholder={
              internal
                ? "Write a note only agents can see…"
                : `Reply to ${firstName(ticket.requester)}…`
            }
            className="w-full resize-none bg-transparent px-3 py-2 text-xs outline-none placeholder:text-slate-400"
          />

          {appliedMacro && appliedMacro.status !== "none" && (
            <div className="mx-3 mb-1.5 inline-flex items-center gap-1.5 rounded-md border border-indigo-200 bg-indigo-50 px-2 py-1 text-[11px] text-indigo-700">
              <Zap className="size-3" />
              <span>
                On send: set status to{" "}
                <strong>{MACRO_STATUS_MAP[appliedMacro.status]}</strong>
              </span>
              <button
                type="button"
                aria-label="Clear macro status action"
                onClick={() => setAppliedMacro(null)}
                className="ml-0.5 rounded hover:bg-indigo-100 p-0.5"
              >
                <X className="size-3" />
              </button>
            </div>
          )}

          <div className="flex items-center gap-1.5 px-2 pb-2">
            <div ref={macroBoxRef} className="relative">
              <button
                type="button"
                onClick={() => setMacrosOpen((o) => !o)}
                className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2 py-1 text-[11px] font-medium text-indigo-700 hover:bg-indigo-100"
              >
                <Zap className="size-3" /> Macros
              </button>

              {macrosOpen && (
                <div className="absolute bottom-8 left-0 z-20 w-80 rounded-lg border bg-white shadow-lg">
                  <div className="border-b p-2">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        type="search"
                        value={macroSearch}
                        onChange={(e) => setMacroSearch(e.target.value)}
                        placeholder="Search macros…"
                        autoFocus
                        className="h-7 w-full rounded-md border bg-slate-50 pl-7 pr-2 text-xs outline-none focus:border-indigo-500"
                      />
                    </div>
                  </div>
                  <div className="max-h-60 overflow-y-auto p-1">
                    {macrosLoading ? (
                      <p className="p-3 text-center text-xs text-slate-400">
                        Loading macros…
                      </p>
                    ) : filteredMacros.length === 0 ? (
                      <p className="p-3 text-center text-xs text-slate-400">
                        {macroSearch.trim()
                          ? "No macros match your search."
                          : "No active macros available."}
                      </p>
                    ) : (
                      filteredMacros.map((m) => (
                        <button
                          key={m.macro_id}
                          type="button"
                          onClick={() => applyMacro(m)}
                          className="w-full rounded-md px-2.5 py-2 text-left hover:bg-indigo-50/70"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-xs font-medium text-slate-900">
                              {m.title}
                            </span>
                            {m.status !== "none" && (
                              <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
                                {MACRO_STATUS_MAP[m.status]}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 line-clamp-1 text-[11px] text-slate-500">
                            {m.body}
                          </p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
            <button
              type="button"
              aria-label="Attach a file"
              className="rounded p-1 text-slate-500 hover:bg-slate-100"
            >
              <Paperclip className="size-3.5" />
            </button>
            <button
              type="button"
              aria-label="Mention someone"
              className="rounded p-1 text-slate-500 hover:bg-slate-100"
            >
              <AtSign className="size-3.5" />
            </button>
            <span className="flex-1" />

            {/* Send button with a small menu next to it */}
            <div className="relative flex">
              <Button
                onClick={() => send(false)}
                disabled={!text.trim()}
                className={`h-7 bg-indigo-600 px-3 text-[11px] text-white hover:bg-indigo-700 ${internal ? "rounded-md" : "rounded-r-none"}`}
              >
                {internal ? "Add note" : "Send reply"}
              </Button>
              {!internal && (
                <>
                  <Button
                    onClick={() => setMenuOpen((open) => !open)}
                    aria-label="More send options"
                    className="h-7 rounded-l-none border-l border-indigo-400 bg-indigo-600 px-1.5 text-white hover:bg-indigo-700"
                  >
                    <ChevronDown className="size-3" />
                  </Button>
                  {menuOpen && (
                    <div className="absolute bottom-9 right-0 z-10 w-56 rounded-md border bg-white p-1 shadow-md">
                      <button
                        type="button"
                        onClick={() => send(true)}
                        disabled={!text.trim()}
                        className="w-full rounded px-2 py-1.5 text-left text-xs hover:bg-slate-100 disabled:opacity-50"
                      >
                        Send and set Waiting on employee
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
