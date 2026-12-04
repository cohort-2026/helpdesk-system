import { useState } from "react";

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

/* ---------- Fake data (swap for the API later) ---------- */

type Choice = "approve" | "reject";
type TabName = "waiting" | "decided";

type ApprovalRequest = {
  id: string;
  title: string;
  requester: string;
  place: string; // department and office
  type: string;
  cost: string;
  waiting: string;
  details: { label: string; value: string }[];
  // These are filled in once the lead decides
  decision?: "approved" | "rejected";
  reason?: string;
};

const startingRequests: ApprovalRequest[] = [
  {
    id: "HD-1052",
    title: "Adobe Acrobat Pro licence",
    requester: "Ayesha Patel",
    place: "Marketing, Durban",
    type: "Software purchase",
    cost: "R 3 960 / yr",
    waiting: "2h",
    details: [
      { label: "Software", value: "Adobe Acrobat Pro (annual)" },
      { label: "Cost", value: "R 3 960 per year · Marketing cost centre" },
      {
        label: "Business reason",
        value:
          "I edit and sign supplier contracts every day. The free reader can't edit or combine PDFs, so I print, sign and scan.",
      },
      { label: "Needed by", value: "Fri 20 Nov 2026" },
    ],
  },
  {
    id: "HD-1047",
    title: "New starter laptop for Sizwe Ndlovu",
    requester: "Nomvula Sithole",
    place: "Human Resources",
    type: "New hardware",
    cost: "R 18 500",
    waiting: "5h",
    details: [
      { label: "Item", value: "Business laptop, 16GB memory" },
      { label: "Cost", value: "R 18 500 · HR cost centre" },
      {
        label: "Business reason",
        value: "Sizwe starts on Monday and needs a laptop and accounts ready.",
      },
      { label: "Needed by", value: "Mon 23 Nov 2026" },
    ],
  },
  {
    id: "HD-1040",
    title: "Access to the Finance reporting folder",
    requester: "Lerato Mokoena",
    place: "Finance, Rosebank",
    type: "Access request",
    cost: "—",
    waiting: "1d",
    details: [
      { label: "Folder", value: "Finance reporting (shared drive)" },
      { label: "Cost", value: "No cost" },
      {
        label: "Business reason",
        value: "I need to read the monthly reports to prepare the board pack.",
      },
      { label: "Needed by", value: "Wed 18 Nov 2026" },
    ],
  },
];

/* ---------- Small helper ---------- */

function initialsOf(name: string) {
  return name
    .split(" ")
    .map((part) => part[0])
    .join("");
}

/* ---------- Page ---------- */

export default function Approvals() {
  const [requests, setRequests] = useState(startingRequests);
  const [activeTab, setActiveTab] = useState<TabName>("waiting");
  const [openId, setOpenId] = useState<string | null>(null); // which request the panel shows

  // What the lead fills in inside the panel
  const [choice, setChoice] = useState<Choice | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");

  const waitingList = requests.filter((r) => !r.decision);
  const decidedList = requests.filter((r) => r.decision);
  const visible = activeTab === "waiting" ? waitingList : decidedList;
  const current = requests.find((r) => r.id === openId);

  function openRequest(id: string) {
    setOpenId(id);
    setChoice(null);
    setReason("");
    setError("");
  }

  function closePanel() {
    setOpenId(null);
  }

  function submitDecision() {
    if (!choice || !openId) return;

    // A reason is a must when rejecting
    if (choice === "reject" && reason.trim() === "") {
      setError("Please write a reason. The employee will see it.");
      return;
    }

    setRequests((now) =>
      now.map((r) =>
        r.id === openId
          ? {
              ...r,
              decision: choice === "approve" ? "approved" : "rejected",
              reason: reason.trim(),
            }
          : r,
      ),
    );
    closePanel();
  }

  return (
    <div className="space-y-4 p-6">
      {/* Header */}
      <div>
        <h1 className="text-xl font-semibold">Approvals</h1>
        <p className="text-sm text-muted-foreground">
          IT Support requests that need your sign-off before work starts
        </p>
      </div>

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
              <TableHead>Cost</TableHead>
              <TableHead>{activeTab === "waiting" ? "Waiting" : "Decision"}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.length === 0 && (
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
            )}

            {visible.map((r) => (
              <TableRow
                key={r.id}
                className="cursor-pointer"
                data-state={openId === r.id ? "selected" : undefined}
                onClick={() => openRequest(r.id)}
              >
                <TableCell className="font-mono text-xs text-muted-foreground">
                  {r.id}
                </TableCell>
                <TableCell>
                  <p className="text-sm font-medium">{r.title}</p>
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Avatar className="size-4">
                      <AvatarFallback className="text-[7px]">
                        {initialsOf(r.requester)}
                      </AvatarFallback>
                    </Avatar>
                    {r.requester} · {r.place}
                  </p>
                </TableCell>
                <TableCell className="text-sm">{r.type}</TableCell>
                <TableCell className="text-sm">{r.cost}</TableCell>
                <TableCell className="text-sm">
                  {activeTab === "waiting" ? (
                    r.waiting
                  ) : (
                    <Badge
                      className={
                        r.decision === "approved"
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-red-100 text-red-700"
                      }
                    >
                      {r.decision === "approved" ? "Approved" : "Rejected"}
                    </Badge>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <p className="text-xs text-muted-foreground">
        Only requests for IT Support appear here. Approving starts the SLA clock.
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
                  {current.id}
                </p>
                <SheetTitle className="text-lg">{current.title}</SheetTitle>
                <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                  <Avatar className="size-5">
                    <AvatarFallback className="text-[9px]">
                      {initialsOf(current.requester)}
                    </AvatarFallback>
                  </Avatar>
                  {current.requester} · {current.place}
                  {!current.decision && (
                    <Badge className="bg-violet-100 text-violet-700">
                      Pending approval
                    </Badge>
                  )}
                </div>
              </SheetHeader>

              {/* Middle part: everything the employee filled in */}
              <div className="flex-1 space-y-5 overflow-y-auto p-6">
                <div className="space-y-3">
                  {current.details.map((d) => (
                    <div key={d.label}>
                      <p className="text-xs text-muted-foreground">{d.label}</p>
                      <p className="text-sm">{d.value}</p>
                    </div>
                  ))}
                </div>

                {/* Not decided yet: show the choice and the reason box */}
                {!current.decision && (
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
                              Goes to the IT queue as New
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
                        Reason · {current.requester.split(" ")[0]} will see this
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
                          Required when rejecting. Emailed and shown on the
                          request.
                        </p>
                      )}
                    </div>
                  </>
                )}

                {/* Already decided: show what happened */}
                {current.decision && (
                  <div
                    className={`rounded-lg border p-3 text-sm ${
                      current.decision === "approved"
                        ? "border-emerald-200 bg-emerald-50"
                        : "border-red-200 bg-red-50"
                    }`}
                  >
                    <p className="font-medium">
                      You {current.decision} this request.
                    </p>
                    {current.reason && (
                      <p className="mt-1 text-muted-foreground">
                        Reason: {current.reason}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Bottom buttons */}
              <SheetFooter className="flex-row justify-end gap-2 border-t p-4">
                <Button variant="outline" size="sm" onClick={closePanel}>
                  {current.decision ? "Close" : "Cancel"}
                </Button>
                {!current.decision && (
                  <Button
                    size="sm"
                    variant={choice === "reject" ? "destructive" : "default"}
                    disabled={!choice}
                    onClick={submitDecision}
                  >
                    {choice === "reject"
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
