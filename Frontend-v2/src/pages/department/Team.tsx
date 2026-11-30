import { Link } from "react-router";
import { Plus, Zap } from "lucide-react";

import { Avatar, AvatarFallback } from "#components/ui/avatar";
import { Button } from "#components/ui/button";
import { Card, CardContent } from "#components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "#components/ui/table";

/* ---------- Fake data (swap for the API later) ---------- */

const agents = [
  {
    name: "Thabo Nkosi",
    initials: "TN",
    colour: "bg-indigo-600",
    available: true,
    availability: "Available",
    open: 5,
    waiting: 3,
    breached: 1,
    resolved: 14,
    firstReply: "38m",
    csat: "96%",
  },
  {
    name: "Sipho Mahlangu",
    initials: "SM",
    colour: "bg-violet-600",
    available: true,
    availability: "Available",
    open: 9,
    waiting: 2,
    breached: 1,
    resolved: 11,
    firstReply: "52m",
    csat: "91%",
  },
  {
    name: "Megan Fourie",
    initials: "MF",
    colour: "bg-rose-500",
    available: true,
    availability: "Available",
    open: 4,
    waiting: 1,
    breached: 0,
    resolved: 16,
    firstReply: "29m",
    csat: "98%",
  },
  {
    name: "Lindiwe Shabalala",
    initials: "LS",
    colour: "bg-green-700",
    available: false,
    availability: "On leave until 12 Nov",
    open: 6,
    waiting: 2,
    breached: 0,
    resolved: 12,
    firstReply: "44m",
    csat: "94%",
  },
];

/* ---------- Small helpers ---------- */

// The load bar is full at this many tickets
const BAR_FULL = 12;

// Colour of the load bar: amber at 8 or more, rose at 10 or more
function barColour(load: number) {
  if (load >= 10) return "bg-rose-500";
  if (load >= 8) return "bg-amber-400";
  return "bg-indigo-600";
}

function firstName(name: string) {
  return name.split(" ")[0];
}

/* ---------- Page ---------- */

export default function TeamWorkload() {
  // Work out the tile numbers from the table, so they always match it
  const availableCount = agents.filter((a) => a.available).length;
  const totalOpen = agents.reduce((sum, a) => sum + a.open, 0);
  const openPerAgent = Math.round((totalOpen / agents.length) * 10) / 10;
  const resolvedThisWeek = agents.reduce((sum, a) => sum + a.resolved, 0);

  // Find the busiest agent and the quietest agent who is available
  const withLoad = agents.map((a) => ({ ...a, load: a.open + a.waiting }));
  const busiest = withLoad.reduce((a, b) => (b.load > a.load ? b : a));
  const quietest = withLoad
    .filter((a) => a.available)
    .reduce((a, b) => (b.load < a.load ? b : a));

  // Only show the hint when someone is really busy (10 or more tickets)
  const showHint = busiest.load >= 10;

  const tiles = [
    {
      label: "Agents available",
      value: `${availableCount} of ${agents.length}`,
      note: "Lindiwe back Thu",
    },
    { label: "Open per agent", value: String(openPerAgent), note: "team average" },
    {
      label: "Resolved this week",
      value: String(resolvedThisWeek),
      note: "+9 vs last week",
    },
    { label: "Team CSAT", value: "94%", note: "48 ratings" },
  ];

  return (
    <div className="space-y-4 p-6">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-xl font-semibold">Team &amp; workload</h1>
          <p className="text-sm text-muted-foreground">
            IT Support · {agents.length} agents
          </p>
        </div>

        {/* Does nothing yet - we will wire it up next */}
        <Button variant="outline" size="sm">
          <Plus className="mr-1 size-4" />
          Add member
        </Button>
      </div>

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
            {withLoad.map((a) => (
              <TableRow key={a.name}>
                <TableCell>
                  <div className="flex items-center gap-3">
                    <Avatar className="size-8">
                      <AvatarFallback
                        className={`${a.colour} text-xs text-white`}
                      >
                        {a.initials}
                      </AvatarFallback>
                    </Avatar>
                    <div>
                      <p className="text-sm font-medium">{a.name}</p>
                      <p className="text-xs text-muted-foreground">Agent</p>
                    </div>
                  </div>
                </TableCell>

                <TableCell className="text-sm">
                  <span className="flex items-center gap-2">
                    <span
                      className={`size-1.5 shrink-0 rounded-full ${
                        a.available ? "bg-emerald-500" : "bg-slate-300"
                      }`}
                    />
                    <span className={a.available ? "" : "text-muted-foreground"}>
                      {a.availability}
                    </span>
                  </span>
                </TableCell>

                <TableCell className="text-sm">{a.open}</TableCell>
                <TableCell className="text-sm">{a.waiting}</TableCell>
                <TableCell
                  className={`text-sm ${
                    a.breached > 0
                      ? "font-medium text-red-600"
                      : "text-muted-foreground"
                  }`}
                >
                  {a.breached}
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

                <TableCell className="text-sm">{a.resolved}</TableCell>
                <TableCell className="text-sm">{a.firstReply}</TableCell>
                <TableCell className="text-sm">{a.csat}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Rebalance hint: only shows when someone is far above the others */}
      {showHint && (
        <Card className="border-indigo-200 bg-indigo-50">
          <CardContent className="flex items-center gap-3 p-4">
            <Zap className="size-4 text-indigo-600" />
            <div className="flex-1">
              <p className="text-sm font-medium">
                {firstName(busiest.name)} has {busiest.load} tickets
                {busiest.breached > 0 &&
                  ` and ${busiest.breached} ${
                    busiest.breached === 1 ? "is" : "are"
                  } breached`}
                ; {firstName(quietest.name)} has {quietest.load}.
              </p>
              <p className="text-xs text-muted-foreground">
                Open All tickets and move a couple of {firstName(busiest.name)}
                &apos;s tickets to {firstName(quietest.name)}.
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              nativeButton={false}
              render={<Link to="/department-lead/ticket-queue" />}
            >
              Rebalance
            </Button>
          </CardContent>
        </Card>
      )}

      <p className="text-xs text-muted-foreground">
        Only members of IT Support are listed. Admins and other departments
        never appear here.
      </p>
    </div>
  );
}
