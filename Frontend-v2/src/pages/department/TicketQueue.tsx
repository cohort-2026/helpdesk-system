import { useState } from "react";
import { ChevronDown } from "lucide-react";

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

/* ---------- Fake data (swap for the API later) ---------- */

type TabName = "unassigned" | "open" | "waiting" | "pending" | "resolved";

type Ticket = {
  id: string;
  subject: string;
  requester: string;
  category: string;
  priority: "Urgent" | "High" | "Normal" | "Low";
  sla: string | null;
  age: string;
  assignee: string | null;
  tab: TabName;
};

const tabs: { value: TabName; label: string }[] = [
  { value: "unassigned", label: "Unassigned" },
  { value: "open", label: "Open" },
  { value: "waiting", label: "Waiting on employee" },
  { value: "pending", label: "Pending approval" },
  { value: "resolved", label: "Resolved (7 days)" },
];

const agents = [
  { name: "Megan Fourie", open: 5 },
  { name: "Lindiwe Shabalala", open: 8 },
  { name: "Thabo Nkosi", open: 8 },
  { name: "Sipho Mahlangu", open: 11 },
];

const startingTickets: Ticket[] = [
  { id: "HD-1050", subject: "Laptop screen cracked after a fall", requester: "Kagiso Molefe", category: "Hardware", priority: "High", sla: "Breached 10m", age: "2h 10m", assignee: null, tab: "unassigned" },
  { id: "HD-1049", subject: "Finance shared drive access", requester: "Pieter Botha", category: "Access request", priority: "Normal", sla: "Due in 35m", age: "3h 25m", assignee: null, tab: "unassigned" },
  { id: "HD-1046", subject: "New starter: laptop & accounts for Sizwe Ndlovu", requester: "Nomvula Sithole", category: "New hardware", priority: "Normal", sla: "Due in 2h", age: "4h", assignee: null, tab: "unassigned" },
  { id: "HD-1044", subject: "3rd floor printer in Rosebank jamming", requester: "Zanele Khumalo", category: "Printers", priority: "Normal", sla: "Due in 3h", age: "5h", assignee: null, tab: "unassigned" },
  { id: "HD-1045", subject: "Can't log in to Sage after password change", requester: "Fatima Ismail", category: "Access request", priority: "Urgent", sla: "Breached 25m", age: "6h", assignee: "Thabo Nkosi", tab: "open" },
  { id: "HD-1048", subject: "VPN drops every 10 minutes", requester: "Johan van Wyk", category: "Network & VPN", priority: "High", sla: "Due in 1h 54m", age: "7h", assignee: "Sipho Mahlangu", tab: "open" },
  { id: "HD-1035", subject: "Wi-Fi drops in the Durban office canteen", requester: "Ayesha Patel", category: "Network & VPN", priority: "Normal", sla: "Due Wed 09:10", age: "1d", assignee: "Megan Fourie", tab: "waiting" },
  { id: "HD-1039", subject: "Monitor flickers when laptop is docked", requester: "Zanele Khumalo", category: "Hardware", priority: "Low", sla: "Due Thu 10:00", age: "1d", assignee: "Lindiwe Shabalala", tab: "pending" },
  { id: "HD-1030", subject: "Excel crashes opening the fleet costing file", requester: "Johan van Wyk", category: "Software problem", priority: "Low", sla: null, age: "3d", assignee: "Megan Fourie", tab: "resolved" },
];

/* ---------- Small helpers ---------- */

function priorityClass(priority: Ticket["priority"]) {
  if (priority === "Urgent") return "bg-red-100 text-red-700";
  if (priority === "High") return "bg-orange-100 text-orange-700";
  if (priority === "Low") return "bg-slate-100 text-slate-600";
  return "bg-blue-100 text-blue-700";
}

function slaClass(sla: string) {
  if (sla.startsWith("Breached")) return "bg-red-100 text-red-700";
  if (sla.startsWith("Due in")) return "bg-amber-100 text-amber-800";
  return "bg-slate-100 text-slate-600";
}

function initialsOf(name: string) {
  return name
    .split(" ")
    .map((part) => part[0])
    .join("");
}

// The dropdown that lists the agents.
// It is used in every row AND in the black bar.
// The button is built inside, so you only pass what goes inside the button.
function AssignMenu({
  onPick,
  variant = "outline",
  className,
  children,
}: {
  onPick: (agentName: string) => void;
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
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Assign to</DropdownMenuLabel>
          {agents.map((agent) => (
            <DropdownMenuItem
              key={agent.name}
              onClick={() => onPick(agent.name)}
              className="justify-between"
            >
              <span>{agent.name}</span>
              <span className="text-xs text-muted-foreground">
                {agent.open} open
              </span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/* ---------- Page ---------- */

export default function TicketQueue() {
  const [tickets, setTickets] = useState(startingTickets);
  const [activeTab, setActiveTab] = useState<TabName>("unassigned");
  const [selected, setSelected] = useState<string[]>([]); // ids of ticked rows

  // Only the tickets that belong to the tab you are on
  const visible = tickets.filter((t) => t.tab === activeTab);
  const allTicked =
    visible.length > 0 && visible.every((t) => selected.includes(t.id));
  const activeCount = tickets.filter((t) => t.tab !== "resolved").length;

  function countFor(tab: TabName) {
    return tickets.filter((t) => t.tab === tab).length;
  }

  function changeTab(tab: TabName) {
    setActiveTab(tab);
    setSelected([]); // clear ticks when you switch tabs
  }

  function toggleOne(id: string) {
    setSelected((now) =>
      now.includes(id) ? now.filter((x) => x !== id) : [...now, id],
    );
  }

  // Give one or many tickets to an agent
  function assign(ids: string[], agentName: string) {
    setTickets((now) =>
      now.map((t) =>
        ids.includes(t.id)
          ? {
              ...t,
              assignee: agentName,
              // an unassigned ticket moves to the Open tab once it has an owner
              tab: t.tab === "unassigned" ? "open" : t.tab,
            }
          : t,
      ),
    );
    setSelected([]);
  }

  return (
    <div className="space-y-4 p-6">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-xl font-semibold">All tickets</h1>
          <p className="text-sm text-muted-foreground">
            IT Support · {activeCount} active tickets
          </p>
        </div>
        <Button variant="outline" size="sm">
          Export
        </Button>
      </div>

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
            onPick={(name) => assign(selected, name)}
            variant="ghost"
            className="text-white hover:bg-white/10 hover:text-white"
          >
            Assign <ChevronDown className="ml-1 size-3" />
          </AssignMenu>

          {/* These two don't do anything yet - we will wire them up next */}
          <Button
            variant="ghost"
            size="sm"
            className="text-white hover:bg-white/10 hover:text-white"
          >
            Set priority
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="text-white hover:bg-white/10 hover:text-white"
          >
            Move department
          </Button>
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
                    setSelected(checked ? visible.map((t) => t.id) : [])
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
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={8}
                  className="py-10 text-center text-sm text-muted-foreground"
                >
                  No tickets in this tab.
                </TableCell>
              </TableRow>
            )}

            {visible.map((t) => (
              <TableRow
                key={t.id}
                data-state={selected.includes(t.id) ? "selected" : undefined}
              >
                <TableCell>
                  <Checkbox
                    checked={selected.includes(t.id)}
                    onCheckedChange={() => toggleOne(t.id)}
                    aria-label={`Select ${t.id}`}
                  />
                </TableCell>
                <TableCell className="font-mono text-xs text-muted-foreground">
                  {t.id}
                </TableCell>
                <TableCell>
                  <p className="text-sm font-medium">{t.subject}</p>
                  <p className="text-xs text-muted-foreground">
                    {t.requester}
                  </p>
                </TableCell>
                <TableCell className="text-sm">{t.category}</TableCell>
                <TableCell>
                  <Badge className={priorityClass(t.priority)}>
                    {t.priority}
                  </Badge>
                </TableCell>
                <TableCell>
                  {t.sla ? (
                    <Badge className={slaClass(t.sla)}>{t.sla}</Badge>
                  ) : (
                    "-"
                  )}
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {t.age}
                </TableCell>
                <TableCell>
                  <AssignMenu
                    onPick={(name) => assign([t.id], name)}
                    variant="outline"
                    className="h-8"
                  >
                    {t.assignee ? (
                      <>
                        <Avatar className="mr-1.5 size-5">
                          <AvatarFallback className="text-[9px]">
                            {initialsOf(t.assignee)}
                          </AvatarFallback>
                        </Avatar>
                        {t.assignee.split(" ")[0]}
                      </>
                    ) : (
                      "Unassigned"
                    )}
                    <ChevronDown className="ml-1 size-3" />
                  </AssignMenu>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}