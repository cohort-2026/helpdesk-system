import { useState } from "react";
import { CalendarDays} from "lucide-react";
import { Button } from "#components/ui/button";
import { Calendar } from "#components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "#components/ui/popover";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const pad = (n) => String(n).padStart(2, "0");
const clock = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d, n) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};
const sameDay = (a, b) => startOfDay(a).getTime() === startOfDay(b).getTime();

function formatRange({ from, to }) {
  const part = (d, withYear) => `${d.getDate()} ${MONTHS[d.getMonth()]}${withYear ? ` ${d.getFullYear()}` : ""}`;
  if (sameDay(from, to)) return part(to, true);
  const sameYear = from.getFullYear() === to.getFullYear();
  return `${part(from, !sameYear)} \u2013 ${part(to, true)}`;
}

const getPresets = () => {
  const t = startOfDay(new Date());
  return [
    { label: "Last 7 days", range: { from: addDays(t, -6), to: t } },
    { label: "Last 30 days", range: { from: addDays(t, -29), to: t } },
    { label: "This month", range: { from: new Date(t.getFullYear(), t.getMonth(), 1), to: t } },
    {
      label: "Last month",
      range: {
        from: new Date(t.getFullYear(), t.getMonth() - 1, 1),
        to: new Date(t.getFullYear(), t.getMonth(), 0),
      },
    },
  ];
};

function DateRangePicker({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);

  const handleOpenChange = (next) => {
    setOpen(next);
    if (next) setDraft(value); // always start from the applied range
  };

  const apply = (range) => {
    onChange({ from: range.from, to: range.to ?? range.from });
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="gap-2 text-xs font-medium">
          <CalendarDays className="size-3.5 text-slate-500" />
          {formatRange(value)}
        </Button>
      </PopoverTrigger>

      <PopoverContent align="end" className="w-auto p-0">
        <div className="flex flex-col sm:flex-row">
          <div className="flex gap-1 border-b p-2 sm:w-36 sm:flex-col sm:border-b-0 sm:border-r">
            {getPresets().map((p) => (
              <Button
                key={p.label}
                variant="ghost"
                size="sm"
                className="justify-start text-xs"
                onClick={() => apply(p.range)}
              >
                {p.label}
              </Button>
            ))}
          </div>

          <div>
            <Calendar
              mode="range"
              numberOfMonths={2}
              defaultMonth={addDays(draft?.from ?? new Date(), 0)}
              selected={draft}
              onSelect={setDraft}
              disabled={{ after: new Date() }} // nothing can be resolved in the future
            />
            <div className="flex items-center justify-between gap-3 border-t p-3">
              <p className="text-[11px] text-slate-500">
                {draft?.from ? formatRange({ from: draft.from, to: draft.to ?? draft.from }) : "Pick a start date"}
              </p>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" className="text-xs" onClick={() => setOpen(false)}>
                  Cancel
                </Button>
                <Button
                  size="sm"
                  disabled={!draft?.from}
                  className="bg-indigo-600 text-xs font-semibold hover:bg-indigo-700"
                  onClick={() => apply(draft)}
                >
                  Apply
                </Button>
              </div>
            </div>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}

export default DateRangePicker