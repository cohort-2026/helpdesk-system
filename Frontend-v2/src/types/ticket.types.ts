export type TicketPriority = "Urgent" | "High" | "Medium" | "Low";
export type TicketStatus =
  | "Open"
  | "In progress"
  | "Pending approval"
  | "Resolved"
  | "Closed"
  | "Cancelled"
  | "Waiting on employee";

export const VALID_PRIORITIES: TicketPriority[] = ["Urgent", "High", "Medium", "Low"];
export const VALID_STATUSES: TicketStatus[] = [
  "Open",
  "In progress",
  "Pending approval",
  "Resolved",
  "Closed",
  "Cancelled",
  "Waiting on employee",
];

export interface TicketComment {
  comment_id: number;
  ticket_id: number;
  author_id: string;
  body: string;
  is_internal: boolean;
  created_at: string;
  updated_at?: string;
  author_name?: string;
  author_email?: string;
  author_role?: string;
}

export interface TicketEvent {
  event_id: number;
  ticket_id: number;
  actor_id: string | null;
  actor_name?: string | null;
  event_type: string;
  body: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface TicketFeedback {
  feedback_id: number;
  ticket_id: number;
  user_id: string;
  rating: number;
  comment?: string | null;
  created_at: string;
  updated_at?: string;
  user_name?: string;
  user_email?: string;
}

export interface AgentUser {
  user_id: string;
  name: string;
  surname?: string;
  email: string;
  role: string;
  department_id?: number | null;
  department_name?: string | null;
}

export interface Ticket {
  ticket_id: number;
  title: string;
  description: string | null;
  ticket_department_id: number | null;
  ticket_category_id: number | null;
  ticket_request_type_id: number | null;
  ticket_priority: TicketPriority;
  ticket_status: TicketStatus;
  requester_id: string | null;
  assignee_id: string | null;
  created_at: string;
  updated_at?: string;
  deleted_at?: string | null;
  first_response_due_at?: string | null;
  resolution_due_at?: string | null;
  first_response_at?: string | null;
  resolved_at?: string | null;
  first_response_target_minutes?: number | null;
  resolution_target_minutes?: number | null;
  sla_due_soon_percent?: number;
  department_name?: string | null;
  category_name?: string | null;
  request_type_name?: string | null;
  requester_name?: string | null;
  requester_email?: string | null;
  requester_department_name?: string | null;
  assignee_name?: string | null;
  assignee_email?: string | null;
  first_response_due_at?: string | null;
  resolution_due_at?: string | null;
  first_responded_at?: string | null;
  resolved_at?: string | null;
  approval_decision?: "approved" | "rejected" | null;
  approval_reason?: string | null;
  approved_by?: string | null;
  approved_at?: string | null;
  step?: number;
  extra_fields?: Record<string, any>;
  comments?: TicketComment[];
  feedback?: TicketFeedback | null;
}

export interface CreateTicketPayload {
  title: string;
  description?: string | null;
  priority?: TicketPriority;
  department_id?: number | null;
  category_id?: number | null;
  request_type_id?: number | null;
  step?: number;
  extra_fields?: Record<string, any>;
}

export interface TicketFilters {
  status?: string;
  priority?: string;
  department_id?: number;
  requester_id?: string;
  creator_id?: string;
  assignee_id?: string;
  approval_decision?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export interface PaginatedTicketsResponse {
  tickets: Ticket[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface TicketApiResponse {
  message: string;
  ticket: Ticket;
}

export interface TicketApiError {
  message: string;
  errors?: string[];
}

export interface DepartmentLeadStats {
  department: {
    department_id: number;
    department_name: string;
  };
  days: number;
  kpis: {
    openBacklog: number;
    unassignedCount: number;
    oldestUnassignedAt: string | null;
    breachedCount: number;
    avgFirstResponseMinutes: number | null;
    firstResponseSlaPct: number | null;
    avgResolutionMinutes: number | null;
    resolutionSlaPct: number | null;
    csatPct: number | null;
    csatCount: number;
    avgRating: number | null;
    totalInRange: number;
    resolvedInRange: number;
  };
  approvals: {
    pendingCount: number;
    oldestPendingAt: string | null;
  };
  urgentTickets: {
    ticket_id: number;
    title: string;
    ticket_priority: TicketPriority;
    ticket_status: TicketStatus;
    assignee_id: string | null;
    assignee_name: string | null;
    created_at: string;
    first_response_due_at: string | null;
    resolution_due_at: string | null;
  }[];
  agents: {
    user_id: string;
    name: string;
    surname: string | null;
    email: string;
    role: string;
    active: boolean;
    open_count: number;
    waiting_count: number;
    breached_count: number;
    resolved_7d_count: number;
    avg_first_response_minutes: number | null;
    csat_pct: number | null;
    csat_count: number;
  }[];
  reports: {
    byStatus: { status: string; count: number }[];
    byPriority: { priority: string; count: number }[];
    byCategory: { category: string; count: number }[];
  };
}
