import { useEffect, useState, type FormEvent } from "react";
import { ArrowRight, Building2, Info, Loader2, Lock } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import {
  fetchTicketMoveOptions,
  type TicketMoveDepartment,
  type TicketMovePayload,
} from "../services/ticketService";
import type { Category } from "../services/categoryService";

interface MoveTicketInfo {
  id: string;
  subject: string;
  departmentId: number | null;
  department: string;
  requesterName: string;
}

interface MoveTicketDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  ticket: MoveTicketInfo;
  onMove: (payload: TicketMovePayload) => Promise<void>;
}

/* ------------------------------- Form ------------------------------- */

const firstName = (name: string) => name.trim().split(/\s+/)[0] || "there";

const draftMessage = (ticket: MoveTicketInfo, department: string) =>
  `Hi ${firstName(ticket.requesterName)}, I've passed this to the ${department} team. They'll be in touch shortly.`;

function FieldError({ children }: { children?: string | false }) {
  return children ? <p className="text-[11px] text-red-600">{children}</p> : null;
}

function MoveForm({
  ticket,
  departments,
  categories,
  onMove,
  onCancel,
}: {
  ticket: MoveTicketInfo;
  departments: TicketMoveDepartment[];
  categories: Category[];
  onMove: (payload: TicketMovePayload) => Promise<void>;
  onCancel: () => void;
}) {
  const [departmentId, setDepartmentId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState("");
  const [messageEdited, setMessageEdited] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const requester = firstName(ticket.requesterName);
  const targets = departments.filter(
    (department) => Number(department.department_id) !== ticket.departmentId
  );
  const selectedDepartment = targets.find(
    (department) => String(department.department_id) === departmentId
  );
  const choices = categories.filter(
    (category) => String(category.category_department_id) === departmentId
  );
  const selectedCategory = choices.find(
    (category) => String(category.category_id) === categoryId
  );

  const errors = {
    department: !departmentId && "Choose a department",
    category: departmentId && !categoryId && "Choose a category",
    reason: !reason.trim() && "Add a reason for the team",
    message: !message.trim() && `Tell ${requester} what's happening`,
  };
  const valid = Boolean(
    !errors.department && !errors.category && !errors.reason && !errors.message
  );

  const chooseDepartment = (nextId: string) => {
    setDepartmentId(nextId);
    setCategoryId("");
    const nextDepartment = targets.find(
      (department) => String(department.department_id) === nextId
    );
    if (!messageEdited && nextDepartment) {
      setMessage(draftMessage(ticket, nextDepartment.department_name));
    }
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitted(true);
    if (!valid) return;
    setSaving(true);
    setError("");
    try {
      if (!selectedDepartment || !ticket.departmentId) {
        throw new Error("Ticket or destination department is unavailable.");
      }
      await onMove({
        ticketId: ticket.id,
        departmentId: Number(selectedDepartment.department_id),
        categoryId: Number(categoryId),
        reason: reason.trim(),
        message: message.trim(),
      });
      onCancel(); // close
    } catch (moveError) {
      setError(
        moveError instanceof Error ? moveError.message : "Couldn't move the ticket. Please try again."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <DialogHeader className="flex-row items-start gap-3 space-y-0 text-left">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
          <Building2 className="size-4" />
        </div>
        <div className="space-y-1">
          <DialogTitle className="text-base">Move {ticket.id} to another department</DialogTitle>
          <DialogDescription className="text-xs">
            &ldquo;{ticket.subject}&rdquo; &middot; currently {ticket.department || "Unknown department"}
          </DialogDescription>
        </div>
      </DialogHeader>

      {/* Department + category */}
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="move-dept" className="text-xs">Department</Label>
          <Select value={departmentId} onValueChange={chooseDepartment}>
            <SelectTrigger
              id="move-dept"
              aria-invalid={submitted && !!errors.department}
              className="h-9 w-full text-xs"
            >
              <SelectValue placeholder="Choose department">
                {selectedDepartment?.department_name}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {targets.map((department) => (
                <SelectItem
                  key={department.department_id}
                  value={String(department.department_id)}
                  className="text-xs"
                >
                  <span className="flex items-center gap-2">
                    {department.department_name}
                  </span>
                </SelectItem>
              ))}
              {targets.length === 0 && (
                <SelectItem value="none" disabled className="text-xs">
                  No other active departments
                </SelectItem>
              )}
            </SelectContent>
          </Select>
          {submitted && <FieldError>{errors.department}</FieldError>}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="move-category" className="text-xs">
            Category{selectedDepartment ? ` in ${selectedDepartment.department_name}` : ""}
          </Label>
          <Select value={categoryId} onValueChange={setCategoryId} disabled={!departmentId}>
            <SelectTrigger
              id="move-category"
              aria-invalid={submitted && !!errors.category}
              className="h-9 w-full text-xs"
            >
              <SelectValue placeholder={departmentId ? "Choose category" : "Pick a department first"}>
                {selectedCategory?.category_name}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {choices.map((category) => (
                <SelectItem
                  key={category.category_id}
                  value={String(category.category_id)}
                  className="text-xs"
                >
                  {category.category_name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {departmentId && choices.length === 0 && (
            <p className="text-[11px] text-slate-500">No active categories for this department.</p>
          )}
          {submitted && <FieldError>{errors.category}</FieldError>}
        </div>
      </div>

      {/* Internal reason */}
      <div className="space-y-1.5">
        <Label htmlFor="move-reason" className="flex items-center gap-1.5 text-xs">
          <Lock className="size-3 text-amber-600" />
          Reason
          <span className="font-normal text-slate-500">internal, staff only</span>
        </Label>
        <Textarea
          id="move-reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          maxLength={4000}
          aria-invalid={submitted && !!errors.reason}
          rows={3}
          className="resize-none border-amber-200 bg-amber-50 text-xs focus-visible:border-amber-400 focus-visible:ring-amber-300/40"
        />
        {submitted && <FieldError>{errors.reason}</FieldError>}
      </div>

      {/* Public message */}
      <div className="space-y-1.5">
        <Label htmlFor="move-message" className="text-xs">
          Message to {requester}{" "}
          <span className="font-normal text-slate-500">public, emailed</span>
        </Label>
        <Textarea
          id="move-message"
          value={message}
          onChange={(e) => {
            setMessage(e.target.value);
            setMessageEdited(true);
          }}
          maxLength={4000}
          aria-invalid={submitted && !!errors.message}
          rows={4}
          className="resize-none text-xs focus-visible:border-indigo-600 focus-visible:ring-indigo-600/20"
        />
        {submitted && <FieldError>{errors.message}</FieldError>}
      </div>

      {/* Consequences, stated before the click */}
      <div className="flex gap-2.5 rounded-lg bg-slate-50 p-3 text-[11px] leading-relaxed text-slate-600">
        <Info className="mt-0.5 size-3.5 shrink-0 text-slate-400" />
        {selectedDepartment ? (
          <p>
            The ticket becomes <strong className="font-semibold text-slate-900">New</strong> and
            unassigned in {selectedDepartment.department_name}. Due times stay the same because {requester} has already been
            waiting. <strong className="font-semibold text-slate-900">{ticket.department} loses access</strong>{" "}
            once it moves.
          </p>
        ) : (
          <p>Choose a department to see what changes when this ticket moves.</p>
        )}
      </div>

      {error && (
        <p role="alert" className="text-xs text-red-600">
          {error}
        </p>
      )}

      <DialogFooter className="flex-row justify-end gap-2">
        <Button type="button" variant="outline" size="sm" className="text-xs" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
        <Button
          type="submit"
          size="sm"
          disabled={saving}
          className={cn("bg-indigo-600 text-xs font-semibold hover:bg-indigo-700")}
        >
          {saving ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <ArrowRight className="size-3.5" />
          )}
          {selectedDepartment ? `Move to ${selectedDepartment.department_name}` : "Move ticket"}
        </Button>
      </DialogFooter>
    </form>
  );
}

/* ------------------------------ Dialog ------------------------------ */

export function MoveTicketDialog({
  open,
  onOpenChange,
  ticket,
  onMove,
}: MoveTicketDialogProps) {
  const [optionsState, setOptionsState] = useState<
    | { status: "idle" | "loading" }
    | { status: "loaded"; departments: TicketMoveDepartment[]; categories: Category[] }
    | { status: "error"; message: string }
  >({ status: "idle" });

  useEffect(() => {
    if (!open) return;

    let active = true;
    fetchTicketMoveOptions()
      .then((options) => {
        if (!active) return;
        setOptionsState({ status: "loaded", ...options });
      })
      .catch((error: unknown) => {
        if (!active) return;
        setOptionsState({
          status: "error",
          message: error instanceof Error ? error.message : "Failed to load move options.",
        });
      });

    return () => {
      active = false;
    };
  }, [open]);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) setOptionsState({ status: "idle" });
    onOpenChange(nextOpen);
  };
  const loading = open && (optionsState.status === "idle" || optionsState.status === "loading");

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="gap-4 sm:max-w-lg">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-xs text-slate-500">
            <Loader2 className="size-4 animate-spin" />
            Loading departments and categories…
          </div>
        ) : optionsState.status === "error" ? (
          <div className="space-y-4">
            <p role="alert" className="text-sm text-red-600">{optionsState.message}</p>
            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => handleOpenChange(false)}>
                Close
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <MoveForm
            ticket={ticket}
            departments={optionsState.status === "loaded" ? optionsState.departments : []}
            categories={optionsState.status === "loaded" ? optionsState.categories : []}
            onMove={onMove}
            onCancel={() => handleOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}