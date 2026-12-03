import { useEffect, useState } from "react";

export type SlaClockState = "breached" | "soon" | "due" | "met";

export interface SlaClock {
  state: SlaClockState;
  text: string;
  dueAt: string | null;
}

export interface TicketSlaFields {
  resolution_due_at?: string | null;
  resolved_at?: string | null;
  resolution_target_minutes?: number | null;
  sla_due_soon_percent?: number | null;
}

const formatDue = (dueAt: string, now: number): string => {
  const due = new Date(dueAt);
  const time = due.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
  });
  if (due.toDateString() === new Date(now).toDateString()) {
    return `Due ${time}`;
  }
  const date = due.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
  });
  return `Due ${date} ${time}`;
};

export const getSlaClock = (
  dueAt: string | null | undefined,
  achievedAt: string | null | undefined,
  targetMinutes: number | null | undefined,
  dueSoonPercent = 25,
  now = Date.now(),
): SlaClock => {
  if (!dueAt) {
    return { state: "due", text: "No SLA", dueAt: null };
  }

  const dueTime = new Date(dueAt).getTime();
  if (!Number.isFinite(dueTime)) {
    return { state: "due", text: "No SLA", dueAt: null };
  }

  if (achievedAt) {
    const achievedTime = new Date(achievedAt).getTime();
    if (Number.isFinite(achievedTime)) {
      return achievedTime <= dueTime
        ? { state: "met", text: "Met", dueAt }
        : { state: "breached", text: "Breached", dueAt };
    }
  }

  if (now >= dueTime) {
    return { state: "breached", text: "Breached", dueAt };
  }

  const remaining = dueTime - now;
  const threshold =
    targetMinutes && targetMinutes > 0
      ? (targetMinutes * 60_000 * dueSoonPercent) / 100
      : 0;
  return {
    state: threshold > 0 && remaining <= threshold ? "soon" : "due",
    text: formatDue(dueAt, now),
    dueAt,
  };
};

export const getResolutionSla = (
  ticket: TicketSlaFields,
  now = Date.now(),
): SlaClock =>
  getSlaClock(
    ticket.resolution_due_at,
    ticket.resolved_at,
    ticket.resolution_target_minutes,
    ticket.sla_due_soon_percent ?? 25,
    now,
  );

export const compareResolutionSla = (
  a: TicketSlaFields,
  b: TicketSlaFields,
  now = Date.now(),
): number => {
  const aSla = getResolutionSla(a, now);
  const bSla = getResolutionSla(b, now);
  const rank: Record<SlaClockState, number> = {
    breached: 0,
    soon: 1,
    due: 2,
    met: 3,
  };
  const stateDifference = rank[aSla.state] - rank[bSla.state];
  if (stateDifference !== 0) return stateDifference;
  if (aSla.dueAt && bSla.dueAt) {
    return new Date(aSla.dueAt).getTime() - new Date(bSla.dueAt).getTime();
  }
  if (aSla.dueAt) return -1;
  if (bSla.dueAt) return 1;
  return 0;
};

export const useSlaNow = (): number => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const intervalId = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(intervalId);
  }, []);
  return now;
};
