import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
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
import { useAuth } from "../../context/AuthContext";
import {
  createMacro as createMacroApi,
  fetchMacros,
  updateMacro as updateMacroApi,
  type Macro as ApiMacro,
  type MacroScope,
  type MacroStatusAction,
} from "../../services/macroService";

/* ----------------------------- Config ----------------------------- */

const STATUSES: Record<MacroStatusAction, string> = {
  none: "Reply only",
  open: "Open",
  waiting_on_employee: "Waiting on employee",
  resolved: "Resolved",
};

const PLACEHOLDERS = ["requester.first_name", "ticket.ref", "ticket.title", "agent.first_name"];

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const shortDate = (iso?: string) => {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
};

const scopeOptions = (department: string): Record<MacroScope, string> => ({
  me: "Only me",
  department: `${department} agents`,
  all: "All agents",
});

type UiMacro = {
  id: string;
  macro_id?: number;
  title: string;
  body: string;
  status: MacroStatusAction;
  scope: MacroScope;
  uses: number;
  active: boolean;
  isNew?: boolean;
  lastEditedBy?: string;
  lastEditedAt?: string;
};

function toUiMacro(m: ApiMacro): UiMacro {
  return {
    id: String(m.macro_id),
    macro_id: m.macro_id,
    title: m.title,
    body: m.body,
    status: m.status,
    scope: m.scope,
    uses: m.uses ?? 0,
    active: m.active,
    isNew: false,
    lastEditedBy: m.last_edited_by_name || m.created_by_name || undefined,
    lastEditedAt: m.updated_at || m.created_at,
  };
}

/* ------------------------- Placeholder helpers ------------------------- */

const TOKEN = /(\{\{[^}]*\}\})/g;
const tokenName = (t: string) => t.slice(2, -2).trim();
const isToken = (s: string) => /^\{\{[^}]*\}\}$/.test(s);
const unknownPlaceholders = (body: string) =>
  [...new Set(body.split(TOKEN).filter(isToken).map(tokenName))].filter(
    (n) => !PLACEHOLDERS.includes(n)
  );

/* --------------------------- Reply editor --------------------------- */

function ReplyEditor({
  id,
  value,
  onChange,
  invalid,
}: {
  id: string;
  value: string;
  onChange: (val: string) => void;
  invalid: boolean;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);

  const insert = (name: string) => {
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
        <div
          aria-hidden="true"
          className={cn("pointer-events-none absolute inset-0 overflow-hidden text-slate-800", textStyles)}
        >
          {value.split(TOKEN).map((part, i) =>
            isToken(part) ? (
              <mark
                key={i}
                className={cn(
                  "rounded-sm",
                  PLACEHOLDERS.includes(tokenName(part))
                    ? "bg-indigo-100 text-indigo-700"
                    : "bg-red-100 text-red-700"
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

function MacroEditor({
  macro,
  department,
  saving,
  onSave,
  onToggleActive,
}: {
  macro: UiMacro;
  department: string;
  saving: boolean;
  onSave: (values: {
    title: string;
    body: string;
    status: MacroStatusAction;
    scope: MacroScope;
  }) => void;
  onToggleActive: () => void;
}) {
  const [title, setTitle] = useState(macro.title);
  const [body, setBody] = useState(macro.body);
  const [status, setStatus] = useState<MacroStatusAction>(macro.status);
  const [scope, setScope] = useState<MacroScope>(macro.scope);
  const [submitted, setSubmitted] = useState(false);

  const scopes = scopeOptions(department);
  const unknown = unknownPlaceholders(body);
  const errors = {
    title: !title.trim() ? "Give the macro a title" : false,
    body: !body.trim()
      ? "Write the reply"
      : unknown.length > 0
        ? `Unknown placeholder: ${unknown.map((n) => `{{${n}}}`).join(", ")}`
        : false,
  };
  const valid = !errors.title && !errors.body;
  const dirty =
    macro.isNew ||
    title !== macro.title ||
    body !== macro.body ||
    status !== macro.status ||
    scope !== macro.scope;

  const handleSubmit = (e: React.FormEvent) => {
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
        <ReplyEditor
          id="macro-body"
          value={body}
          onChange={setBody}
          invalid={!!errors.body && (submitted || unknown.length > 0)}
        />
        {(submitted || unknown.length > 0) && errors.body && (
          <p role="alert" className="text-[11px] text-red-600">{errors.body}</p>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="macro-status" className="text-xs">Then set status</Label>
          <Select value={status} onValueChange={(v) => setStatus((v as MacroStatusAction) || "none")}>
            <SelectTrigger id="macro-status" className="h-9 w-full text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(STATUSES).map(([value, label]) => (
                <SelectItem key={value} value={value} className="text-xs">
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="macro-scope" className="text-xs">Available to</Label>
          <Select value={scope} onValueChange={(v) => setScope((v as MacroScope) || "department")}>
            <SelectTrigger id="macro-scope" className="h-9 w-full text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(scopes).map(([value, label]) => (
                <SelectItem key={value} value={value} className="text-xs">
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 border-t pt-4">
        <p className="text-[11px] text-slate-500">
          {!macro.isNew && (
            <>
              {macro.uses} {macro.uses === 1 ? "use" : "uses"}
              {macro.lastEditedBy && ` · Edited by ${macro.lastEditedBy}`}
              {macro.lastEditedAt && ` on ${shortDate(macro.lastEditedAt)}`}
            </>
          )}
        </p>
        <div className="flex gap-2">
          {!macro.isNew && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={saving}
              className="text-xs"
              onClick={onToggleActive}
            >
              {macro.active ? "Deactivate" : "Reactivate"}
            </Button>
          )}
          <Button
            type="submit"
            size="sm"
            disabled={!dirty || saving}
            className="bg-indigo-600 text-xs font-semibold hover:bg-indigo-700"
          >
            {saving ? "Saving…" : "Save macro"}
          </Button>
        </div>
      </div>
    </form>
  );
}

/* ------------------------------- Page ------------------------------- */

export default function Macros({
  department: deptProp,
  onSave,
}: {
  department?: string;
  onSave?: (macro: UiMacro) => void;
}) {
  const { user } = useAuth();
  const department = deptProp || user?.department_name || "Department";

  const [macros, setMacros] = useState<UiMacro[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadMacros = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const list = await fetchMacros();
      const mapped = list.map(toUiMacro);
      setMacros(mapped);
      setSelectedId((prev) => {
        if (prev && mapped.some((m) => m.id === prev)) return prev;
        return mapped[0]?.id ?? null;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load macros.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMacros();
  }, [loadMacros]);

  const selected = macros.find((m) => m.id === selectedId);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return macros.filter((m) => !q || m.title.toLowerCase().includes(q));
  }, [macros, query]);

  const select = (id: string) => {
    setMacros((list) => list.filter((m) => !m.isNew || m.id === id));
    setSelectedId(id);
    setError(null);
  };

  const createMacro = () => {
    const draft: UiMacro = {
      id: `draft-${crypto.randomUUID()}`,
      title: "",
      body: "",
      status: "waiting_on_employee",
      scope: "department",
      uses: 0,
      active: true,
      isNew: true,
    };
    setQuery("");
    setError(null);
    setMacros((list) => [draft, ...list.filter((m) => !m.isNew)]);
    setSelectedId(draft.id);
  };

  const save = async (
    id: string,
    values: { title: string; body: string; status: MacroStatusAction; scope: MacroScope }
  ) => {
    const target = macros.find((m) => m.id === id);
    if (!target) return;

    try {
      setSaving(true);
      setError(null);
      let savedApi: ApiMacro;
      if (target.isNew || !target.macro_id) {
        savedApi = await createMacroApi({
          ...values,
          department_id: user?.department_id ?? null,
        });
      } else {
        savedApi = await updateMacroApi(target.macro_id, values);
      }

      const savedUi = toUiMacro(savedApi);
      setMacros((list) => list.map((m) => (m.id === id ? savedUi : m)));
      setSelectedId(savedUi.id);
      onSave?.(savedUi);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save macro.");
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (id: string) => {
    const target = macros.find((m) => m.id === id);
    if (!target || !target.macro_id) return;

    try {
      setSaving(true);
      setError(null);
      const updatedApi = await updateMacroApi(target.macro_id, { active: !target.active });
      const updatedUi = toUiMacro(updatedApi);
      setMacros((list) => list.map((m) => (m.id === id ? updatedUi : m)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update macro status.");
    } finally {
      setSaving(false);
    }
  };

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

      {error && (
        <div className="mx-6 mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
          {error}
        </div>
      )}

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
            {loading && macros.length === 0 ? (
              <li className="p-6 text-center text-xs text-slate-500">Loading macros…</li>
            ) : (
              <>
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
                  <li className="p-6 text-center text-xs text-slate-500">
                    {query.trim()
                      ? `No macros match "${query}".`
                      : "No macros yet. Click New macro to create one."}
                  </li>
                )}
              </>
            )}
          </ul>
        </aside>

        {/* Editor */}
        <section className="min-w-0 flex-1" aria-label="Edit macro">
          {selected ? (
            <MacroEditor
              key={`${selected.id}-${selected.lastEditedAt ?? ""}`}
              macro={selected}
              department={department}
              saving={saving}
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
