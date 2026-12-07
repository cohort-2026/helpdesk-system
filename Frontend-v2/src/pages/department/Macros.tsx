import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Plus, Search, Zap } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

/* ----------------------------- Config ----------------------------- */

// What a macro does to the ticket after the reply is sent
const STATUSES = {
  none: "Reply only",
  open: "Open",
  waiting_on_employee: "Waiting on employee",
  resolved: "Resolved",
};

// Values the reply can use. Keep in sync with whatever fills them in on send.
const PLACEHOLDERS = ["requester.first_name", "ticket.ref", "ticket.title", "agent.first_name"];

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const shortDate = (iso) => {
  const d = new Date(iso);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
};

const scopeOptions = (department) => ({
  me: "Only me",
  department: `${department} agents`,
  all: "All agents",
});

/* ---------------------------- Sample data ---------------------------- */
// Replace with your API.

const macro = (id, title, status, uses, body, extra = {}) => ({
  id,
  title,
  status,
  uses,
  body,
  scope: "department",
  active: true,
  lastEditedBy: "Thandi",
  lastEditedAt: new Date(2026, 10, 3).toISOString(),
  ...extra,
});

const initialMacros = [
  macro(
    "m1",
    "VPN: switch to TCP profile",
    "waiting_on_employee",
    41,
    "Hi {{requester.first_name}},\n\nThanks for reporting this. Home fibre routers sometimes drop VPN traffic. Please open FortiClient, choose the Johannesburg-TCP profile and reconnect. If it still drops, reply with a screenshot of the VPN check tool (attached) and I'll dig deeper.\n\nReference: {{ticket.ref}}\n{{agent.first_name}}, IT Support"
  ),
  macro("m2", "Sage: password re-sync steps", "waiting_on_employee", 18,
    "Hi {{requester.first_name}},\n\nPlease sign out of Sage, then sign back in with your network password. Let me know if you still can't get in.\n\n{{agent.first_name}}, IT Support"),
  macro("m3", "Password reset: self-service link", "none", 63,
    "Hi {{requester.first_name}},\n\nYou can reset your password yourself at the self-service portal. The link in your welcome email also works.\n\nReference: {{ticket.ref}}\n{{agent.first_name}}, IT Support"),
  macro("m4", "Laptop on order", "waiting_on_employee", 12,
    "Hi {{requester.first_name}},\n\nYour laptop for \"{{ticket.title}}\" is on order. I'll update you as soon as it arrives.\n\n{{agent.first_name}}, IT Support"),
  macro("m5", "Resolved: please confirm", "resolved", 88,
    "Hi {{requester.first_name}},\n\nI've marked {{ticket.ref}} as resolved. Please confirm it's fixed, or tell me if it's still broken.\n\n{{agent.first_name}}, IT Support"),
  macro("m6", "Printer: clear a paper jam", "waiting_on_employee", 9,
    "Hi {{requester.first_name}},\n\nOpen the rear tray, gently pull the jammed sheet toward you and close the tray. Tell me if the error comes back.\n\n{{agent.first_name}}, IT Support"),
];

/* ------------------------- Placeholder helpers ------------------------- */

const TOKEN = /(\{\{[^}]*\}\})/g;
const tokenName = (t) => t.slice(2, -2).trim();
const isToken = (s) => /^\{\{[^}]*\}\}$/.test(s);
const unknownPlaceholders = (body) =>
  [...new Set(body.split(TOKEN).filter(isToken).map(tokenName))].filter(
    (n) => !PLACEHOLDERS.includes(n)
  );

/* --------------------------- Reply editor --------------------------- */
// A plain textarea with a matching layer behind it that colours the
// {{placeholders}}. The layer only changes colour (no padding or weight), so
// the text lines up exactly with the caret.

function ReplyEditor({ id, value, onChange, invalid }) {
  const ref = useRef(null);

  // Grow with the content so the two layers never scroll out of sync
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);

  const insert = (name) => {
    const el = ref.current;
    const token = `{{${name}}}`;
    const start = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? start;
    onChange(value.slice(0, start) + token + value.slice(end));
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(start + token.length, start + token.length);
    });
  };

  const textStyles = "px-3 py-2.5 text-xs leading-relaxed whitespace-pre-wrap break-words";

  return (
    <div className="space-y-1.5">
      <div
        className={cn(
          "relative rounded-md border bg-white focus-within:border-indigo-600 focus-within:ring-2 focus-within:ring-indigo-600/20",
          invalid && "border-red-400"
        )}
      >
        <div aria-hidden="true" className={cn("pointer-events-none absolute inset-0 overflow-hidden text-slate-800", textStyles)}>
          {value.split(TOKEN).map((part, i) =>
            isToken(part) ? (
              <mark
                key={i}
                className={cn(
                  "rounded-sm",
                  PLACEHOLDERS.includes(tokenName(part)) ? "bg-indigo-100 text-indigo-700" : "bg-red-100 text-red-700"
                )}
              >
                {part}
              </mark>
            ) : (
              <span key={i}>{part}</span>
            )
          )}
          {"\n\u200B"}
        </div>
        <textarea
          ref={ref}
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={invalid}
          rows={6}
          className={cn(
            "relative block min-h-44 w-full resize-none bg-transparent text-transparent caret-slate-900 outline-none selection:bg-indigo-200/60",
            textStyles
          )}
        />
      </div>

      <p className="text-[11px] text-slate-500">
        Placeholders:{" "}
        {PLACEHOLDERS.map((name, i) => (
          <span key={name}>
            <button
              type="button"
              onClick={() => insert(name)}
              title={`Insert {{${name}}}`}
              className="hover:text-indigo-600 hover:underline"
            >
              {name}
            </button>
            {i < PLACEHOLDERS.length - 1 && ", "}
          </span>
        ))}
      </p>
    </div>
  );
}

/* ----------------------------- Edit panel ----------------------------- */

function MacroEditor({ macro, department, currentUserName, onSave, onToggleActive }) {
  const [title, setTitle] = useState(macro.title);
  const [body, setBody] = useState(macro.body);
  const [status, setStatus] = useState(macro.status);
  const [scope, setScope] = useState(macro.scope);
  const [submitted, setSubmitted] = useState(false);

  const scopes = scopeOptions(department);
  const unknown = unknownPlaceholders(body);
  const errors = {
    title: !title.trim() && "Give the macro a title",
    body: !body.trim()
      ? "Write the reply"
      : unknown.length > 0 && `Unknown placeholder: ${unknown.map((n) => `{{${n}}}`).join(", ")}`,
  };
  const valid = !errors.title && !errors.body;
  const dirty =
    macro.isNew ||
    title !== macro.title ||
    body !== macro.body ||
    status !== macro.status ||
    scope !== macro.scope;

  const handleSubmit = (e) => {
    e.preventDefault();
    setSubmitted(true);
    if (valid) onSave({ title: title.trim(), body, status, scope });
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4 p-5">
      <div className="space-y-1.5">
        <Label htmlFor="macro-title" className="text-xs">Title</Label>
        <Input
          id="macro-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          aria-invalid={submitted && !!errors.title}
          className="h-9 text-xs"
        />
        {submitted && errors.title && <p className="text-[11px] text-red-600">{errors.title}</p>}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="macro-body" className="text-xs">Reply</Label>
        <ReplyEditor id="macro-body" value={body} onChange={setBody} invalid={!!errors.body && (submitted || unknown.length > 0)} />
        {(submitted || unknown.length > 0) && errors.body && (
          <p role="alert" className="text-[11px] text-red-600">{errors.body}</p>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="macro-status" className="text-xs">Then set status</Label>
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger id="macro-status" className="h-9 w-full text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(STATUSES).map(([value, label]) => (
                <SelectItem key={value} value={value} className="text-xs">{label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="macro-scope" className="text-xs">Available to</Label>
          <Select value={scope} onValueChange={setScope}>
            <SelectTrigger id="macro-scope" className="h-9 w-full text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(scopes).map(([value, label]) => (
                <SelectItem key={value} value={value} className="text-xs">{label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 border-t pt-4">
        <p className="text-[11px] text-slate-500">
        </p>
        <div className="flex gap-2">
          {!macro.isNew && (
            <Button type="button" variant="outline" size="sm" className="text-xs" onClick={onToggleActive}>
              {macro.active ? "Deactivate" : "Reactivate"}
            </Button>
          )}
          <Button
            type="submit"
            size="sm"
            disabled={!dirty}
            className="bg-indigo-600 text-xs font-semibold hover:bg-indigo-700"
          >
            Save macro
          </Button>
        </div>
      </div>
    </form>
  );
}

/* ------------------------------- Page ------------------------------- */
// Render this inside your agent / admin app shell.

export default function Macros({
  department = "IT Support",
  currentUserName = "Thandi",
  onSave, // (macro) => void, called after each save
}) {
  const [macros, setMacros] = useState(initialMacros);
  const [selectedId, setSelectedId] = useState(initialMacros[0].id);
  const [query, setQuery] = useState("");

  const selected = macros.find((m) => m.id === selectedId);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return macros.filter((m) => !q || m.title.toLowerCase().includes(q));
  }, [macros, query]);

  const select = (id) => {
    // An unsaved new macro is discarded when you move away from it
    setMacros((list) => list.filter((m) => !m.isNew || m.id === id));
    setSelectedId(id);
  };

  const createMacro = () => {
    const draft = {
      id: crypto.randomUUID(),
      title: "",
      body: "",
      status: "waiting_on_employee",
      scope: "department",
      uses: 0,
      active: true,
      isNew: true,
    };
    setQuery("");
    setMacros((list) => [draft, ...list.filter((m) => !m.isNew)]);
    setSelectedId(draft.id);
  };

  const save = (id, values) => {
    const updated = {
      ...values,
      isNew: false,
      lastEditedBy: currentUserName,
      lastEditedAt: new Date().toISOString(),
    };
    setMacros((list) => list.map((m) => (m.id === id ? { ...m, ...updated } : m)));
    onSave?.({ id, ...updated });
  };

  const toggleActive = (id) =>
    setMacros((list) => list.map((m) => (m.id === id ? { ...m, active: !m.active } : m)));

  return (
    <main className="flex min-h-screen min-w-0 flex-1 flex-col bg-white">
      <header className="flex items-start justify-between gap-4 border-b px-6 py-4">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-slate-900">Macros</h1>
          <p className="mt-0.5 text-xs text-slate-500">Saved replies for {department} agents</p>
        </div>
        <Button size="sm" onClick={createMacro} className="bg-indigo-600 text-xs font-semibold hover:bg-indigo-700">
          <Plus className="size-3.5" />
          New macro
        </Button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        {/* List */}
        <aside className="w-full shrink-0 border-b md:w-72 md:border-b-0 md:border-r">
          <div className="p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
              <Input
                type="search"
                placeholder="Search macros"
                aria-label="Search macros"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="h-8 bg-slate-50 pl-8 text-xs"
              />
            </div>
          </div>

          <ul>
            {visible.map((m) => {
              const active = m.id === selectedId;
              return (
                <li key={m.id}>
                  <button
                    type="button"
                    onClick={() => select(m.id)}
                    aria-current={active ? "true" : undefined}
                    className={cn(
                      "flex w-full items-start gap-2.5 border-b border-l-2 border-l-transparent px-3 py-3 text-left hover:bg-slate-50",
                      active && "border-l-indigo-600 bg-indigo-50/60 hover:bg-indigo-50/60",
                      !m.active && "opacity-60"
                    )}
                  >
                    <Zap className={cn("mt-0.5 size-3.5 shrink-0", active ? "text-indigo-600" : "text-slate-400")} />
                    <div className="min-w-0 flex-1 leading-tight">
                      <p className="truncate text-xs font-semibold">{m.title || "Untitled macro"}</p>
                      <p className="mt-1 text-[10px] text-slate-500">
                        {m.active ? `Then: ${STATUSES[m.status]}` : "Inactive"}
                      </p>
                    </div>
              
                  </button>
                </li>
              );
            })}
            {visible.length === 0 && (
              <li className="p-6 text-center text-xs text-slate-500">No macros match "{query}".</li>
            )}
          </ul>
        </aside>

        {/* Editor */}
        <section className="min-w-0 flex-1" aria-label="Edit macro">
          {selected ? (
            <MacroEditor
              key={selected.id}
              macro={selected}
              department={department}
              currentUserName={currentUserName}
              onSave={(values) => save(selected.id, values)}
              onToggleActive={() => toggleActive(selected.id)}
            />
          ) : (
            <div className="flex h-full min-h-48 items-center justify-center p-8 text-xs text-slate-500">
              Select a macro to edit it, or create a new one.
            </div>
          )}
        </section>
      </div>
    </main>
  );
}