import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Check, Clock, Loader2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import {
  fetchSlaConfiguration,
  saveSlaConfiguration,
  type SlaConfiguration,
  type SlaPriority,
} from "@/services/slaService";

/* ----------------------------- Config ----------------------------- */

const PRIORITIES = {
  urgent: {
    label: "Urgent",
    level: 4,
    badge: "border-red-200 bg-red-50 text-red-700",
  },
  high: {
    label: "High",
    level: 3,
    badge: "border-orange-200 bg-orange-50 text-orange-700",
  },
  normal: {
    label: "Normal",
    level: 2,
    badge: "border-sky-200 bg-sky-50 text-sky-700",
  },
  low: {
    label: "Low",
    level: 1,
    badge: "border-slate-200 bg-slate-50 text-slate-600",
  },
};

const UNITS = ["min", "hour", "day"];

type UiPriority = keyof typeof PRIORITIES;
type Duration = { amount: number | string; unit: string };
type UiPolicy = {
  priority: UiPriority;
  firstResponse: Duration;
  resolve: Duration;
  useFor: string;
};
type UiForm = { policies: UiPolicy[]; dueSoonPercent: number | string };

const initialPolicies: UiPolicy[] = [
  {
    priority: "urgent",
    firstResponse: { amount: 30, unit: "min" },
    resolve: { amount: 4, unit: "hour" },
    useFor: "Business stopped or many people affected",
  },
  {
    priority: "high",
    firstResponse: { amount: 1, unit: "hour" },
    resolve: { amount: 8, unit: "hour" },
    useFor: "One person fully blocked",
  },
  {
    priority: "normal",
    firstResponse: { amount: 4, unit: "hour" },
    resolve: { amount: 24, unit: "hour" },
    useFor: "Default for new tickets",
  },
  {
    priority: "low",
    firstResponse: { amount: 8, unit: "hour" },
    resolve: { amount: 3, unit: "day" },
    useFor: "Questions, nice-to-haves",
  },
];

/* ----------------------------- Time helpers ----------------------------- */

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const pad = (n) => String(n).padStart(2, "0");
const clock = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const dayLabel = (d) =>
  `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
const dueLabel = (from, due) =>
  from.toDateString() === due.toDateString()
    ? clock(due)
    : `${dayLabel(due)} ${clock(due)}`;

const formatMinutes = (m) => {
  const h = Math.floor(m / 60);
  const min = m % 60;
  return h > 0 ? `${h}h ${pad(min)}m`.replace(" 0", " ") : `${min}m`;
};

/* ----------------------------- Durations ----------------------------- */

const unitMinutes = (unit) => (unit === "min" ? 1 : unit === "hour" ? 60 : 1440);

const toMinutes = ({ amount, unit }) =>
  Number(amount) * unitMinutes(unit);

const fromMinutes = (minutes) => {
  if (minutes % 1440 === 0) return { amount: minutes / 1440, unit: "day" };
  if (minutes % 60 === 0) return { amount: minutes / 60, unit: "hour" };
  return { amount: minutes, unit: "min" };
};

const uiPriority = (priority: SlaPriority): UiPriority => {
  switch (priority) {
    case "Urgent": return "urgent";
    case "High": return "high";
    case "Medium": return "normal";
    case "Low": return "low";
  }
};

const apiPriority = (priority: UiPriority): SlaPriority =>
  priority === "normal"
    ? "Medium"
    : priority === "urgent"
      ? "Urgent"
      : priority === "high"
        ? "High"
        : "Low";

const useFor: Record<UiPriority, string> = {
  urgent: "Business stopped or many people affected",
  high: "One person fully blocked",
  normal: "Default for new tickets",
  low: "Questions, nice-to-haves",
};

const fromConfiguration = (configuration: SlaConfiguration): UiForm => ({
  policies: configuration.policies.map((policy) => {
    const priority = uiPriority(policy.priority);
    return {
      priority,
      firstResponse: fromMinutes(policy.firstResponseMinutes),
      resolve: fromMinutes(policy.resolutionMinutes),
      useFor: useFor[priority],
    };
  }),
  dueSoonPercent: configuration.dueSoonPercent,
});

const unitLabel = (unit, amount) =>
  unit === "min" ? "min" : amount === 1 ? unit : `${unit}s`;

/* ---------------------------- Small parts ---------------------------- */

function PriorityBadge({ priority }) {
  const p = PRIORITIES[priority];
  return (
    <Badge
      variant="outline"
      className={cn("gap-1.5 px-1.5 py-0.5 text-[10px] font-semibold", p.badge)}
    >
      <span className="flex items-end gap-[1.5px]" aria-hidden="true">
        {[4, 6, 8, 10].map((h, i) => (
          <span
            key={h}
            style={{ height: h }}
            className={cn(
              "w-[2.5px] rounded-[1px] bg-current",
              i >= p.level && "opacity-25",
            )}
          />
        ))}
      </span>
      {p.label}
    </Badge>
  );
}

function DurationInput({ value, onChange, label, invalid }) {
  return (
    <div
      className={cn(
        "inline-flex h-9 items-center rounded-md border bg-white focus-within:ring-2 focus-within:ring-indigo-600/20",
        invalid && "border-red-400",
      )}
    >
      <Input
        type="number"
        min={1}
        inputMode="numeric"
        value={value.amount}
        aria-label={`${label} amount`}
        aria-invalid={invalid}
        onChange={(e) =>
          onChange({
            ...value,
            amount: e.target.value === "" ? "" : Number(e.target.value),
          })
        }
        className="h-full w-11 border-0 px-1.5 text-center text-xs shadow-none focus-visible:ring-0 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />
      <Select
        value={value.unit}
        onValueChange={(unit) => onChange({ ...value, unit })}
      >
        <SelectTrigger
          aria-label={`${label} unit`}
          className="h-full w-auto gap-1 border-0 px-2 text-xs shadow-none focus:ring-0"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {UNITS.map((u) => (
            <SelectItem key={u} value={u} className="text-xs">
              {unitLabel(u, Number(value.amount))}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

const isValidAmount = (d) =>
  typeof d.amount === "number" && Number.isInteger(d.amount) && d.amount > 0;

/* ------------------------------- Page ------------------------------- */
// Render this inside the same app shell (sidebar) as the other admin pages.

export default function Sla() {
  const [form, setForm] = useState<UiForm>({
    policies: initialPolicies,
    dueSoonPercent: 25,
  });
  const [saved, setSaved] = useState(form);
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    let active = true;
    fetchSlaConfiguration()
      .then((configuration) => {
        if (!active) return;
        const loaded = fromConfiguration(configuration);
        setForm(loaded);
        setSaved(loaded);
      })
      .catch((error: unknown) => {
        if (active) {
          setErrorMessage(
            error instanceof Error ? error.message : "Failed to load SLA policies.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const updateTarget = (priority, key, value) =>
    setForm((f) => ({
      ...f,
      policies: f.policies.map((p) =>
        p.priority === priority ? { ...p, [key]: value } : p,
      ),
    }));

  /* Validation */
  const rowErrors = Object.fromEntries(
    form.policies.map((p) => {
      let error = null;
      if (!isValidAmount(p.firstResponse) || !isValidAmount(p.resolve))
        error = "Enter a whole number above 0";
      else if (
        toMinutes(p.resolve) <=
        toMinutes(p.firstResponse)
      )
        error = "Resolve time must be longer than first response";
      return [p.priority, error];
    }),
  );
  const percent = Number(form.dueSoonPercent);
  const percentValid =
    Number.isInteger(percent) && percent >= 1 && percent <= 99;
  const valid = percentValid && Object.values(rowErrors).every((e) => !e);
  const dirty = JSON.stringify(form) !== JSON.stringify(saved);

  const handleSave = async () => {
    setSaving(true);
    setErrorMessage("");
    try {
      await saveSlaConfiguration({
        policies: form.policies.map((p) => ({
          priority: apiPriority(p.priority),
          firstResponseMinutes: toMinutes(p.firstResponse),
          resolutionMinutes: toMinutes(p.resolve),
        })),
        dueSoonPercent: Number(form.dueSoonPercent),
      });
      setSaved(form);
      setJustSaved(true);
      setTimeout(() => setJustSaved(false), 2500);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Failed to save SLA policies.",
      );
    } finally {
      setSaving(false);
    }
  };

  /* The preview uses elapsed minutes, matching the API's deadline calculation. */
  const example = useMemo(() => {
    const high = form.policies.find((p) => p.priority === "high");
    const created = new Date(2026, 10, 10, 8, 14); // fixed Tuesday so the example is stable
    if (!rowErrors.high && high) {
      const first = new Date(
        created.getTime() + toMinutes(high.firstResponse) * 60_000,
      );
      const resolve = new Date(created.getTime() + toMinutes(high.resolve) * 60_000);
      const resolveMinutes = toMinutes(high.resolve);
      return { created, first, resolve, resolveMinutes };
    }
    return null;
  }, [form.policies, rowErrors.high]);

  const dueSoonMinutes =
    example && percentValid
      ? Math.max(1, Math.round((example.resolveMinutes * percent) / 100))
      : null;

  if (loading) {
    return (
      <main className="min-w-0 flex-1 bg-white p-6 text-sm text-slate-500" role="status">
        Loading SLA policies...
      </main>
    );
  }

  return (
    <main className="min-w-0 flex-1 bg-white">
      <header className="flex items-start justify-between gap-4 border-b px-6 py-4">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-slate-900">
            SLA policies
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            How quickly departments promise to respond and
            resolve
          </p>
          {errorMessage && (
            <p className="mt-2 text-xs text-red-600" role="alert">
              {errorMessage}
            </p>
          )}
        </div>
        <div className="flex items-center gap-3">
          {justSaved && (
            <span
              className="flex items-center gap-1 text-xs text-emerald-700"
              role="status"
            >
              <Check className="size-3.5" />
              Saved
            </span>
          )}
          <Button
            size="sm"
            disabled={!dirty || !valid || saving || loading}
            onClick={handleSave}
            className="bg-indigo-600 text-xs font-semibold hover:bg-indigo-700"
          >
            {saving && <Loader2 className="size-3.5 animate-spin" />}
            Save changes
          </Button>
        </div>
      </header>

      <div className="grid gap-4 p-4 lg:grid-cols-[1fr_22rem]">
        {/* Left column */}
        <div className="min-w-0 space-y-4">
          <Card className="gap-0 overflow-hidden rounded-xl py-0 shadow-none">
            <CardContent className="overflow-x-auto p-0">
              <Table>
                <TableHeader className="bg-slate-50">
                  <TableRow>
                    {[
                      "Priority",
                      "First response within",
                      "Resolve within",
                      "Use for",
                    ].map((h) => (
                      <TableHead
                        key={h}
                        className="h-10 px-4 text-[10px] font-medium text-slate-500"
                      >
                        {h}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {form.policies.map((p) => {
                    const error = rowErrors[p.priority];
                    return (
                      <TableRow key={p.priority}>
                        <TableCell className="px-4 py-3">
                          <PriorityBadge priority={p.priority} />
                        </TableCell>
                        <TableCell className="px-4 py-3 align-top">
                          <DurationInput
                            label={`${PRIORITIES[p.priority].label} first response`}
                            value={p.firstResponse}
                            invalid={!!error}
                            onChange={(v) =>
                              updateTarget(p.priority, "firstResponse", v)
                            }
                          />
                        </TableCell>
                        <TableCell className="px-4 py-3 align-top">
                          <DurationInput
                            label={`${PRIORITIES[p.priority].label} resolve`}
                            value={p.resolve}
                            invalid={!!error}
                            onChange={(v) =>
                              updateTarget(p.priority, "resolve", v)
                            }
                          />
                          {error && (
                            <p
                              role="alert"
                              className="mt-1 max-w-40 text-[10px] leading-tight text-red-600"
                            >
                              {error}
                            </p>
                          )}
                        </TableCell>
                        <TableCell className="max-w-48 whitespace-normal px-4 py-3 text-xs text-slate-600">
                          {p.useFor}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
                    {/* Warnings */}
          <Card className="gap-0 rounded-xl py-0 shadow-none">
            <CardContent className="space-y-3 p-4">
              <h2 className="text-xs font-semibold">Warnings</h2>

              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-700">
                <span>
                  Show <strong className="font-semibold">due soon</strong> when
                  less than
                </span>
                <div className="relative">
                  <Input
                    type="number"
                    min={1}
                    max={99}
                    inputMode="numeric"
                    aria-label="Due soon threshold, percent of target left"
                    aria-invalid={!percentValid}
                    value={form.dueSoonPercent}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        dueSoonPercent:
                          e.target.value === "" ? "" : Number(e.target.value),
                      }))
                    }
                    className="h-8 w-16 pr-5 text-center text-xs [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                  />
                  <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs text-slate-500">
                    %
                  </span>
                </div>
                <span>of the target is left</span>
              </div>
              {!percentValid && (
                <p role="alert" className="text-[11px] text-red-600">
                  Enter a whole number from 1 to 99
                </p>
              )}

              {example && dueSoonMinutes !== null && (
                <div className="flex flex-wrap items-center gap-2">
                  <Chip className="border-slate-200 bg-white text-slate-600">
                    Due {dueLabel(example.created, example.resolve)}
                  </Chip>
                  <ArrowRight
                    className="size-3 text-slate-400"
                    aria-hidden="true"
                  />
                  <Chip className="border-amber-300 bg-amber-50 text-amber-700">
                    Due soon in {formatMinutes(dueSoonMinutes)}
                  </Chip>
                  <ArrowRight
                    className="size-3 text-slate-400"
                    aria-hidden="true"
                  />
                  <Chip className="border-red-200 bg-red-50 text-red-700">
                    Breached
                  </Chip>
                </div>
              )}

              <p className="text-[11px] leading-snug text-slate-500">
                Changes apply to new tickets and to priority changes from now
                on. Existing due times are not rewritten.
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Right column */}
        <div className="space-y-4">
          <Card className="gap-0 rounded-xl border-indigo-100 bg-indigo-50 py-0 shadow-none">
            <CardContent className="p-4">
              <h2 className="text-xs font-semibold text-indigo-900">Example</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-700">
                {example ? (
                  <>
                    A{" "}
                    <strong className="font-semibold text-slate-900">
                      High
                    </strong>{" "}
                    ticket created{" "}
                    <strong className="font-semibold text-slate-900">
                      {dayLabel(example.created)}
                    </strong>{" "}
                    at{" "}
                    <strong className="font-semibold text-slate-900">
                      {clock(example.created)}
                    </strong>{" "}
                    must get a first reply by{" "}
                    <strong className="font-semibold text-slate-900">
                      {dueLabel(example.created, example.first)}
                    </strong>{" "}
                    and be resolved by{" "}
                    <strong className="font-semibold text-slate-900">
                      {dueLabel(example.created, example.resolve)}
                    </strong>
                    .
                  </>
                ) : (
                  "Fix the High priority targets to see an example."
                )}
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </main>
  );
}

function Chip({ className, children }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium",
        className,
      )}
    >
      <Clock className="size-3" aria-hidden="true" />
      {children}
    </span>
  );
}
