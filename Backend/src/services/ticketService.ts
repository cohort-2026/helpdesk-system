import { pool, query } from "../config/database";
import {
  Ticket,
  TicketDetail,
  TicketStatus,
  CreateTicketDto,
  UpdateTicketDto,
  TicketFilters,
  PaginatedTicketsResult,
  TicketComment,
  TicketInternalNote,
  TicketFeedback
} from "../types/ticket.types";
import { User } from "../types/user.types";
import {
  sendTicketAssignedEmail,
  sendTicketCommentEmail,
  sendTicketStatusEmail
} from "../utils/emailService";

const TICKET_SELECT_FIELDS = `
  t.ticket_id,
  t.title,
  t.description,
  t.ticket_department_id,
  t.ticket_category_id,
  t.ticket_request_type_id,
  t.ticket_priority,
  t.ticket_status,
  t.requester_id,
  t.assignee_id,
  t.step,
  t.extra_fields,
  t.first_response_due_at,
  t.resolution_due_at,
  t.first_responded_at,
  t.resolved_at,
  t.approval_decision,
  t.approval_reason,
  t.approved_by,
  t.approved_at,
  t.created_at,
  t.updated_at,
  t.deleted_at,
  t.first_response_due_at,
  t.resolution_due_at,
  t.first_response_at,
  t.resolved_at,
  t.first_response_target_minutes,
  t.resolution_target_minutes,
  (SELECT due_soon_percent
   FROM sla_configuration
   WHERE configuration_id = 1) AS sla_due_soon_percent,
  d.department_name,
  c.category_name,
  rt.request_type_name,
  TRIM(CONCAT(req_u.name, ' ', req_u.surname)) AS requester_name,
  req_u.email AS requester_email,
  req_d.department_name AS requester_department_name,
  TRIM(CONCAT(asg_u.name, ' ', asg_u.surname)) AS assignee_name,
  asg_u.email AS assignee_email
`;

const TICKET_LIST_SELECT_FIELDS = `${TICKET_SELECT_FIELDS},
  (
    SELECT jsonb_build_object(
      'feedback_id', fb.feedback_id,
      'ticket_id', fb.ticket_id,
      'user_id', fb.user_id,
      'rating', fb.rating,
      'comment', fb.comment,
      'created_at', fb.created_at,
      'updated_at', fb.updated_at,
      'user_name', TRIM(CONCAT(fb_user.name, ' ', fb_user.surname)),
      'user_email', fb_user.email
    )
    FROM ticket_feedback fb
    LEFT JOIN users fb_user ON fb.user_id = fb_user.user_id
    WHERE fb.ticket_id = t.ticket_id
  ) AS feedback`;

const TICKET_JOINS = `
  LEFT JOIN department d ON t.ticket_department_id = d.department_id
  LEFT JOIN category c ON t.ticket_category_id = c.category_id
  LEFT JOIN request_type rt ON t.ticket_request_type_id = rt.request_type_id
  LEFT JOIN users req_u ON t.requester_id = req_u.user_id
  LEFT JOIN department req_d ON req_u.department_id = req_d.department_id
  LEFT JOIN users asg_u ON t.assignee_id = asg_u.user_id
`;

export const checkDepartmentExists = async (departmentId: number): Promise<boolean> => {
  const result = await query("SELECT 1 FROM department WHERE department_id = $1", [departmentId]);
  return (result.rowCount ?? 0) > 0;
};

export const checkUserExists = async (userId: string | number): Promise<boolean> => {
  const result = await query("SELECT 1 FROM users WHERE user_id = $1", [userId]);
  return (result.rowCount ?? 0) > 0;
};

export const checkCategoryExists = async (categoryId: number): Promise<boolean> => {
  const result = await query("SELECT 1 FROM category WHERE category_id = $1", [categoryId]);
  return (result.rowCount ?? 0) > 0;
};

export const checkRequestTypeExists = async (requestTypeId: number): Promise<boolean> => {
  const result = await query("SELECT 1 FROM request_type WHERE request_type_id = $1", [requestTypeId]);
  return (result.rowCount ?? 0) > 0;
};

export const createTicket = async (dto: CreateTicketDto): Promise<Ticket> => {
  const {
    title,
    description = null,
    priority = "Medium",
    status = "Open",
    department_id = null,
    category_id = null,
    request_type_id = null,
    requester_id,
    assignee_id = null,
    step = 0,
    extra_fields = {},
  } = dto;

  const firstResponseHours = priority === "High" ? 2 : priority === "Medium" ? 4 : 8;
  const resolutionHours = priority === "High" ? 8 : priority === "Medium" ? 24 : 48;
  const startSlaClock = status !== "Pending approval";

  const insertResult = await pool.query(
    `WITH ticket_clock AS (
       SELECT NOW() AS created_at
     )
     INSERT INTO ticket (
      title,
      description,
      ticket_department_id,
      ticket_category_id,
      ticket_request_type_id,
      ticket_priority,
      ticket_status,
      requester_id,
      assignee_id,
      step,
      extra_fields,
      first_response_due_at,
      resolution_due_at,
      created_at,
      updated_at,
      first_response_due_at,
      resolution_due_at,
      first_response_target_minutes,
      resolution_target_minutes
    )
    SELECT $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb,
           ticket_clock.created_at, ticket_clock.created_at,
           ticket_clock.created_at + (policy.first_response_minutes * INTERVAL '1 minute'),
           ticket_clock.created_at + (policy.resolution_minutes * INTERVAL '1 minute'),
           policy.first_response_minutes, policy.resolution_minutes
    FROM ticket_clock
    JOIN sla_policy policy ON policy.priority = $6
    RETURNING ticket_id`,
    startSlaClock
      ? [
          title,
          description,
          department_id,
          category_id,
          request_type_id,
          priority,
          status,
          requester_id,
          assignee_id,
          step,
          JSON.stringify(extra_fields || {}),
          firstResponseHours,
          resolutionHours
        ]
      : [
          title,
          description,
          department_id,
          category_id,
          request_type_id,
          priority,
          status,
          requester_id,
          assignee_id,
          step,
          JSON.stringify(extra_fields || {})
        ]
  );

  if (!insertResult.rows[0]) {
    throw new Error(`No SLA policy exists for ${priority} priority.`);
  }

  const ticketId = insertResult.rows[0].ticket_id;
  const fullTicket = await getTicketById(ticketId);
  return fullTicket!;
};

export const getTickets = async (
  filters: TicketFilters,
  userRole: string,
  currentUserId: string
): Promise<PaginatedTicketsResult> => {
  const {
    status,
    priority,
    department_id,
    creator_id,
    assignee_id,
    approval_decision,
    search,
    page = 1,
    limit = 10,
    include_deleted = false,
  } = filters;

  const conditions: string[] = [];
  const values: any[] = [];
  let paramIndex = 1;

  // Soft deletion filtering
  if (!include_deleted) {
    conditions.push("t.deleted_at IS NULL");
  }

  // RBAC scope: Regular Employees can ONLY see their own tickets
  if (userRole === "Employee") {
    conditions.push(`t.requester_id = $${paramIndex++}`);
    values.push(currentUserId);
  } else if (creator_id) {
    // Other roles can filter by specific creator
    conditions.push(`t.requester_id = $${paramIndex++}`);
    values.push(creator_id);
  }

  // Filter by status
  if (status) {
    conditions.push(`LOWER(t.ticket_status::text) = LOWER($${paramIndex++})`);
    values.push(status);
  }

  // Filter by priority
  if (priority) {
    conditions.push(`LOWER(t.ticket_priority::text) = LOWER($${paramIndex++})`);
    values.push(priority);
  }

  // Filter by department
  if (department_id !== undefined && department_id !== null) {
    conditions.push(`t.ticket_department_id = $${paramIndex++}`);
    values.push(department_id);
  }

  // Filter by assignee
  if (assignee_id) {
    conditions.push(`t.assignee_id = $${paramIndex++}`);
    values.push(assignee_id);
  }

  // Filter by approval decision
  if (approval_decision === "decided") {
    conditions.push(`t.approval_decision IS NOT NULL`);
  } else if (approval_decision) {
    conditions.push(`LOWER(t.approval_decision) = LOWER($${paramIndex++})`);
    values.push(approval_decision);
  }

  // Search by title or description
  if (search && search.trim().length > 0) {
    conditions.push(`(t.title ILIKE '%' || $${paramIndex} || '%' OR t.description ILIKE '%' || $${paramIndex} || '%')`);
    values.push(search.trim());
    paramIndex++;
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  // Count query
  const countQuery = `
    SELECT COUNT(*)::int AS total
    FROM ticket t
    ${whereClause}
  `;
  const countResult = await pool.query(countQuery, values);
  const total = countResult.rows[0]?.total || 0;

  // Data query with pagination
  const offset = (page - 1) * limit;
  const dataQuery = `
    SELECT ${TICKET_LIST_SELECT_FIELDS}
    FROM ticket t
    ${TICKET_JOINS}
    ${whereClause}
    ORDER BY
      CASE
        WHEN t.resolved_at IS NULL AND t.resolution_due_at < NOW() THEN 0
        WHEN t.resolved_at > t.resolution_due_at THEN 0
        ELSE 1
      END,
      t.resolution_due_at ASC NULLS LAST,
      t.created_at DESC
    LIMIT $${paramIndex++} OFFSET $${paramIndex++}
  `;
  values.push(limit, offset);

  const dataResult = await pool.query(dataQuery, values);
  return { tickets: dataResult.rows, total };
};

export const getTicketById = async (
  ticketId: number,
  userRole?: string,
  includeDeleted = false
): Promise<TicketDetail | null> => {
  const whereDeleted = includeDeleted ? "" : "AND t.deleted_at IS NULL";
  const result = await pool.query(
    `SELECT ${TICKET_SELECT_FIELDS}
     FROM ticket t
     ${TICKET_JOINS}
     WHERE t.ticket_id = $1 ${whereDeleted}`,
    [ticketId]
  );

  if (result.rowCount === 0) {
    return null;
  }

  const ticket: TicketDetail = result.rows[0];

  // Fetch comments: Employees only see public comments; staff see all comments including internal notes
  const isEmployee = userRole === "Employee";
  const commentFilter = isEmployee ? "AND c.is_internal = false" : "";
  const commentsResult = await pool.query(
    `SELECT c.comment_id, c.ticket_id, c.author_id, c.body, c.is_internal, c.created_at, c.updated_at,
            TRIM(CONCAT(u.name, ' ', u.surname)) AS author_name,
            u.email AS author_email,
            u.role AS author_role
     FROM comment c
     LEFT JOIN users u ON c.author_id = u.user_id
     WHERE c.ticket_id = $1 ${commentFilter}
     ORDER BY c.created_at ASC`,
    [ticketId]
  );
  ticket.comments = commentsResult.rows as TicketComment[];

  // Fetch internal notes for backward compatibility
  if (!isEmployee) {
    ticket.internal_notes = ticket.comments
      .filter(c => c.is_internal)
      .map(c => ({
        note_id: c.comment_id,
        ticket_id: c.ticket_id,
        author: c.author_id,
        body: c.body,
        created_at: c.created_at,
        author_name: c.author_name,
        author_email: c.author_email,
        author_role: c.author_role
      }));
  }

  // Fetch resolution feedback if any
  const feedbackResult = await pool.query(
    `SELECT fb.feedback_id, fb.ticket_id, fb.user_id, fb.rating, fb.comment, fb.created_at, fb.updated_at,
            TRIM(CONCAT(u.name, ' ', u.surname)) AS user_name,
            u.email AS user_email
     FROM ticket_feedback fb
     LEFT JOIN users u ON fb.user_id = u.user_id
     WHERE fb.ticket_id = $1`,
    [ticketId]
  );
  ticket.feedback = feedbackResult.rows[0] ? (feedbackResult.rows[0] as TicketFeedback) : null;

  return ticket;
};

export interface TicketEvent {
  event_id: number;
  ticket_id: number;
  actor_id: string | null;
  actor_name?: string | null;
  event_type: string;
  body: string;
  metadata: Record<string, unknown>;
  created_at: Date;
}

export const getTicketEvents = async (ticketId: number): Promise<TicketEvent[]> => {
  const result = await pool.query(
    `SELECT e.event_id, e.ticket_id, e.actor_id, e.event_type, e.body, e.metadata, e.created_at,
            TRIM(CONCAT(u.name, ' ', u.surname)) AS actor_name
     FROM ticket_event e
     LEFT JOIN users u ON e.actor_id = u.user_id::TEXT
     WHERE e.ticket_id = $1
     ORDER BY e.created_at ASC, e.event_id ASC`,
    [ticketId]
  );
  return result.rows as TicketEvent[];
};

export const updateTicket = async (
  ticketId: number,
  updateData: UpdateTicketDto,
  currentUser: User
): Promise<Ticket | null> => {
  const client = await pool.connect();
  const fields: string[] = [];
  const values: any[] = [];
  let paramIndex = 1;
  let transactionStarted = false;

  try {
    await client.query("BEGIN");
    transactionStarted = true;
    const existingResult = await client.query(
      `SELECT ticket_priority, ticket_status, assignee_id
       FROM ticket
       WHERE ticket_id = $1 AND deleted_at IS NULL
       FOR UPDATE`,
      [ticketId]
    );
    if (!existingResult.rows[0]) {
      await client.query("ROLLBACK");
      transactionStarted = false;
      return null;
    }

    const existingTicket = existingResult.rows[0];
    const priorityChanged =
      updateData.priority !== undefined &&
      updateData.priority !== existingTicket.ticket_priority;

    if (updateData.title !== undefined) {
      fields.push(`title = $${paramIndex++}`);
      values.push(updateData.title);
    }
    if (updateData.description !== undefined) {
      fields.push(`description = $${paramIndex++}`);
      values.push(updateData.description);
    }
    if (updateData.priority !== undefined) {
      fields.push(`ticket_priority = $${paramIndex++}`);
      values.push(updateData.priority);
    }
    if (updateData.status !== undefined) {
      fields.push(`ticket_status = $${paramIndex++}`);
      values.push(updateData.status);
      if (updateData.status === "Resolved") {
        fields.push("resolved_at = COALESCE(resolved_at, NOW())");
      }
    }
    if (updateData.department_id !== undefined) {
      fields.push(`ticket_department_id = $${paramIndex++}`);
      values.push(updateData.department_id);
    }
    if (updateData.category_id !== undefined) {
      fields.push(`ticket_category_id = $${paramIndex++}`);
      values.push(updateData.category_id);
    }
    if (updateData.request_type_id !== undefined) {
      fields.push(`ticket_request_type_id = $${paramIndex++}`);
      values.push(updateData.request_type_id);
    }
    if (updateData.assignee_id !== undefined) {
      fields.push(`assignee_id = $${paramIndex++}`);
      values.push(updateData.assignee_id);
      if (
        currentUser.role === "Agent" &&
        !existingTicket.assignee_id &&
        String(updateData.assignee_id) === String(currentUser.user_id)
      ) {
        fields.push("first_response_at = COALESCE(first_response_at, NOW())");
      }
    }
    if (updateData.step !== undefined) {
      fields.push(`step = $${paramIndex++}`);
      values.push(updateData.step);
    }
    if (updateData.extra_fields !== undefined) {
      fields.push(`extra_fields = $${paramIndex++}::jsonb`);
      values.push(JSON.stringify(updateData.extra_fields || {}));
    }

    if (priorityChanged) {
      const policyResult = await client.query(
        `SELECT first_response_minutes, resolution_minutes
         FROM sla_policy
         WHERE priority = $1`,
        [updateData.priority]
      );
      const policy = policyResult.rows[0];
      if (!policy) {
        throw new Error(`No SLA policy exists for ${updateData.priority} priority.`);
      }

      fields.push(`first_response_target_minutes = $${paramIndex++}`);
      values.push(policy.first_response_minutes);
      fields.push(`resolution_target_minutes = $${paramIndex++}`);
      values.push(policy.resolution_minutes);
      fields.push(`first_response_due_at = NOW() + ($${paramIndex++} * INTERVAL '1 minute')`);
      values.push(policy.first_response_minutes);
      fields.push(`resolution_due_at = NOW() + ($${paramIndex++} * INTERVAL '1 minute')`);
      values.push(policy.resolution_minutes);
    }

    if (fields.length > 0) {
      fields.push("updated_at = NOW()");
      values.push(ticketId);
      await client.query(
        `UPDATE ticket
         SET ${fields.join(", ")}
         WHERE ticket_id = $${paramIndex}`,
        values
      );
    }

    if (priorityChanged) {
      await client.query(
        `INSERT INTO ticket_event (ticket_id, actor_id, event_type, body, metadata)
         VALUES ($1, $2, 'priority_changed', $3, $4::jsonb)`,
        [
          ticketId,
          String(currentUser.user_id),
          `changed priority from ${existingTicket.ticket_priority} to ${updateData.priority}; SLA deadlines recalculated.`,
          JSON.stringify({
            oldPriority: existingTicket.ticket_priority,
            newPriority: updateData.priority
          })
        ]
      );
    }

    await client.query("COMMIT");
    transactionStarted = false;
    return getTicketById(ticketId);
  } catch (error) {
    if (transactionStarted) {
      await client.query("ROLLBACK");
    }
    throw error;
  } finally {
    client.release();
  }
};

export interface RerouteTicketResult {
  success: boolean;
  statusCode: number;
  message: string;
  ticket?: Ticket;
}

export const rerouteTicket = async (
  ticketId: number,
  currentUser: User,
  departmentId: number,
  categoryId: number,
  reason: string,
  publicMessageInput?: string
): Promise<RerouteTicketResult> => {
  if (!["Agent", "Department Lead"].includes(currentUser.role)) {
    return {
      success: false,
      statusCode: 403,
      message: "Only agents and department leads can reroute tickets."
    };
  }

  const trimmedReason = reason.trim();
  if (!trimmedReason || trimmedReason.length > 4000) {
    return {
      success: false,
      statusCode: 400,
      message: "A reroute reason between 1 and 4000 characters is required."
    };
  }

  const client = await pool.connect();
  let transactionStarted = false;
  let transactionFinished = false;

  const fail = async (statusCode: number, message: string): Promise<RerouteTicketResult> => {
    await client.query("ROLLBACK");
    transactionFinished = true;
    return { success: false, statusCode, message };
  };

  try {
    await client.query("BEGIN");
    transactionStarted = true;

    const ticketResult = await client.query(
      `SELECT t.ticket_id, t.title, t.requester_id, t.assignee_id, t.ticket_department_id,
              source.department_name AS source_department_name,
              requester.email AS requester_email,
              TRIM(CONCAT(requester.name, ' ', requester.surname)) AS requester_name
       FROM ticket t
       LEFT JOIN department source ON source.department_id = t.ticket_department_id
       LEFT JOIN users requester ON requester.user_id = t.requester_id
       WHERE t.ticket_id = $1 AND t.deleted_at IS NULL
       FOR UPDATE OF t`,
      [ticketId]
    );

    if (ticketResult.rowCount === 0) {
      return await fail(404, "Ticket not found.");
    }

    const ticket = ticketResult.rows[0];
    if (
      ticket.ticket_department_id === null ||
      currentUser.department_id === null ||
      currentUser.department_id === undefined ||
      Number(ticket.ticket_department_id) !== Number(currentUser.department_id)
    ) {
      return await fail(403, "You can only reroute tickets from your own department.");
    }

    if (Number(ticket.ticket_department_id) === departmentId) {
      return await fail(400, "The destination must be a different department.");
    }

    const departmentResult = await client.query(
      `SELECT department_id, department_name
       FROM department
       WHERE department_id = $1 AND LOWER(status) = 'active'
       FOR SHARE`,
      [departmentId]
    );
    if (departmentResult.rowCount === 0) {
      return await fail(400, "The destination department does not exist or is inactive.");
    }

    const categoryResult = await client.query(
      `SELECT category_id
       FROM category
       WHERE category_id = $1
         AND category_department_id = $2
         AND LOWER(status) = 'active'
       FOR SHARE`,
      [categoryId, departmentId]
    );
    if (categoryResult.rowCount === 0) {
      return await fail(400, "Choose an active category that belongs to the destination department.");
    }

    const destinationDepartmentName = departmentResult.rows[0].department_name as string;
    const sourceDepartmentName = ticket.source_department_name || "the previous department";
    const internalNote =
      `Ticket rerouted from ${sourceDepartmentName} to ${destinationDepartmentName}. ` +
      `Reason: ${trimmedReason}`;
    const publicMessage = publicMessageInput?.trim() ||
      `Your ticket has been rerouted to ${destinationDepartmentName} so the correct team can assist. ` +
      `Reason: ${trimmedReason}`;

    await client.query(
      `UPDATE ticket
       SET ticket_department_id = $1,
           ticket_category_id = $2,
           assignee_id = NULL,
           ticket_status = 'Open',
           step = 0,
           updated_at = NOW()
       WHERE ticket_id = $3`,
      [departmentId, categoryId, ticketId]
    );

    await client.query(
      `INSERT INTO comment (ticket_id, author_id, body, is_internal, created_at, updated_at)
       VALUES ($1, $2, $3, TRUE, NOW(), NOW()),
              ($1, $2, $4, FALSE, NOW(), NOW())`,
      [ticketId, currentUser.user_id, internalNote, publicMessage]
    );
    await client.query(
      `INSERT INTO internal_note (ticket_id, author, body, created_at)
       VALUES ($1, $2, $3, NOW())`,
      [ticketId, currentUser.user_id, internalNote]
    );

    const updatedTicketResult = await client.query(
      `SELECT ${TICKET_SELECT_FIELDS}
       FROM ticket t
       ${TICKET_JOINS}
       WHERE t.ticket_id = $1`,
      [ticketId]
    );

    await client.query("COMMIT");
    transactionFinished = true;

    if (ticket.requester_email) {
      sendTicketCommentEmail({
        recipientEmail: ticket.requester_email,
        recipientName: ticket.requester_name || "Valued User",
        ticketId,
        ticketTitle: ticket.title,
        authorName: `${currentUser.name} ${currentUser.surname || ""}`.trim(),
        authorRole: currentUser.role,
        commentBody: publicMessage,
        isInternal: false
      }).catch((error) => {
        console.error("[ticketService] Failed to send reroute message to requester:", error);
      });
    }

    return {
      success: true,
      statusCode: 200,
      message: "Ticket rerouted successfully.",
      ticket: updatedTicketResult.rows[0] as Ticket
    };
  } catch (error) {
    if (transactionStarted && !transactionFinished) {
      await client.query("ROLLBACK");
    }
    throw error;
  } finally {
    client.release();
  }
};

export const deleteTicket = async (
  ticketId: number,
  softDelete: boolean = true
): Promise<boolean> => {
  if (softDelete) {
    const result = await pool.query(
      `UPDATE ticket
       SET deleted_at = NOW(), ticket_status = 'Cancelled', updated_at = NOW()
       WHERE ticket_id = $1 AND deleted_at IS NULL
       RETURNING ticket_id`,
      [ticketId]
    );
    return (result.rowCount ?? 0) > 0;
  } else {
    // Permanent deletion: clean up child records first
    await pool.query("DELETE FROM comment WHERE ticket_id = $1", [ticketId]);
    await pool.query("DELETE FROM internal_note WHERE ticket_id = $1", [ticketId]);
    const result = await pool.query("DELETE FROM ticket WHERE ticket_id = $1 RETURNING ticket_id", [ticketId]);
    return (result.rowCount ?? 0) > 0;
  }
};

export interface AssignTicketResult {
  success: boolean;
  statusCode: number;
  message: string;
  ticket?: TicketDetail;
}

export const assignTicket = async (
  ticketId: number,
  currentUser: User,
  assigneeId?: string | null
): Promise<AssignTicketResult> => {
  const allowedRoles = ["Agent", "Department Lead", "System Admin", "Platform Admin"];
  if (!allowedRoles.includes(currentUser.role)) {
    return {
      success: false,
      statusCode: 403,
      message: "Forbidden: Only support agents, department leads, and administrators can assign tickets."
    };
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // Lock ticket row for update to prevent concurrent double-claiming
    const ticketResult = await client.query(
      `SELECT t.*, d.department_name
       FROM ticket t
       LEFT JOIN department d ON t.ticket_department_id = d.department_id
       WHERE t.ticket_id = $1 AND t.deleted_at IS NULL
       FOR UPDATE OF t`,
      [ticketId]
    );

    if (ticketResult.rowCount === 0) {
      await client.query("ROLLBACK");
      return {
        success: false,
        statusCode: 404,
        message: "Ticket not found."
      };
    }

    const ticket = ticketResult.rows[0];

    // Status validation: cannot assign closed, resolved, or cancelled tickets
    const terminalStatuses = ["Closed", "Resolved", "Cancelled"];
    if (terminalStatuses.includes(ticket.ticket_status)) {
      await client.query("ROLLBACK");
      return {
        success: false,
        statusCode: 400,
        message: `Cannot assign a ${ticket.ticket_status.toLowerCase()} ticket.`
      };
    }

    let resolvedAssigneeId: string;

    if (currentUser.role === "Agent") {
      // Support Agents can only self-assign
      if (assigneeId !== undefined && assigneeId !== null && String(assigneeId).trim() !== "" && String(assigneeId).trim() !== String(currentUser.user_id)) {
        await client.query("ROLLBACK");
        return {
          success: false,
          statusCode: 403,
          message: "Forbidden: Support agents can only assign tickets to themselves."
        };
      }
      resolvedAssigneeId = String(currentUser.user_id);

      // Validate department: requesting agent must belong to the same department as the ticket
      if (
        currentUser.department_id === null ||
        currentUser.department_id === undefined ||
        ticket.ticket_department_id === null ||
        Number(currentUser.department_id) !== Number(ticket.ticket_department_id)
      ) {
        await client.query("ROLLBACK");
        return {
          success: false,
          statusCode: 403,
          message: "Forbidden: You can only assign tickets within your assigned department."
        };
      }

      // Validate unassigned: agents can only claim unassigned tickets (prevent double-claiming)
      if (ticket.assignee_id !== null && ticket.assignee_id !== undefined) {
        await client.query("ROLLBACK");
        return {
          success: false,
          statusCode: 409,
          message: "Ticket is already assigned."
        };
      }
    } else {
      // Department Lead, System Admin, Platform Admin
      // Department leads can assign any ticket to any agent (or self-assign)
      if (assigneeId !== undefined && assigneeId !== null && String(assigneeId).trim() !== "") {
        resolvedAssigneeId = String(assigneeId).trim();
      } else {
        resolvedAssigneeId = String(currentUser.user_id);
      }

      // If assigning to another user, validate that target user exists, is active, and is support staff
      if (resolvedAssigneeId !== String(currentUser.user_id)) {
        const targetUserRes = await client.query(
          "SELECT user_id, name, surname, email, role, active FROM users WHERE user_id = $1",
          [resolvedAssigneeId]
        );

        if (targetUserRes.rowCount === 0) {
          await client.query("ROLLBACK");
          return {
            success: false,
            statusCode: 400,
            message: "Assignee user not found."
          };
        }

        const targetUser = targetUserRes.rows[0];
        if (!targetUser.active) {
          await client.query("ROLLBACK");
          return {
            success: false,
            statusCode: 400,
            message: "Assignee user is inactive."
          };
        }

        const staffRoles = ["Agent", "Department Lead", "System Admin", "Platform Admin"];
        if (!staffRoles.includes(targetUser.role)) {
          await client.query("ROLLBACK");
          return {
            success: false,
            statusCode: 400,
            message: "Tickets can only be assigned to support staff (agents or leads)."
          };
        }
      }
    }

    // Automatically update ticket status: transition from 'Open' to 'In progress' upon assignment
    let newStatus = ticket.ticket_status;
    if (ticket.ticket_status === "Open") {
      newStatus = "In progress";
    }

    await client.query(
      `UPDATE ticket
       SET assignee_id = $1,
           ticket_status = $2,
           first_response_at = CASE WHEN $4::BOOLEAN THEN COALESCE(first_response_at, NOW()) ELSE first_response_at END,
           step = CASE WHEN step = 0 THEN 1 ELSE step END,
           updated_at = NOW()
       WHERE ticket_id = $3`,
      [resolvedAssigneeId, newStatus, ticketId, currentUser.role === "Agent"]
    );

    await client.query("COMMIT");

    // Fetch updated ticket with requester & assignee details
    const fullTicket = await getTicketById(ticketId, currentUser.role, false);

    // Trigger email notification to employee (ticket requester)
    if (fullTicket && fullTicket.requester_email) {
      sendTicketAssignedEmail({
        recipientEmail: fullTicket.requester_email,
        recipientName: fullTicket.requester_name || "Valued User",
        ticketId: fullTicket.ticket_id,
        ticketTitle: fullTicket.title,
        assigneeName: fullTicket.assignee_name || "Support Agent",
        status: fullTicket.ticket_status,
      }).catch((err) => {
        console.error("[ticketService] Failed to send ticket assignment email:", err);
      });
    }

    return {
      success: true,
      statusCode: 200,
      message: "Ticket assigned successfully",
      ticket: fullTicket!
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

export const getCommentEditWindowMinutes = (): number => {
  const envVal = process.env.COMMENT_EDIT_WINDOW_MINUTES;
  if (envVal && !isNaN(parseInt(envVal, 10))) {
    return parseInt(envVal, 10);
  }
  return 15; // default configurable 15 minutes window
};

export interface CommentResult {
  success: boolean;
  statusCode: number;
  message: string;
  comment?: TicketComment;
}

export const getTicketComments = async (
  ticketId: number,
  currentUser: User
): Promise<{ success: boolean; statusCode: number; message: string; comments?: TicketComment[] }> => {
  const ticketRes = await pool.query(
    "SELECT ticket_id, requester_id, ticket_department_id, deleted_at FROM ticket WHERE ticket_id = $1",
    [ticketId]
  );

  if (ticketRes.rowCount === 0) {
    return { success: false, statusCode: 404, message: "Ticket not found." };
  }

  const ticket = ticketRes.rows[0];

  // Role-based access control: regular Employees can ONLY view comments on their own tickets
  if (currentUser.role === "Employee" && String(ticket.requester_id) !== String(currentUser.user_id)) {
    return {
      success: false,
      statusCode: 403,
      message: "Forbidden: You are not authorized to view comments for this ticket."
    };
  }

  const isEmployee = currentUser.role === "Employee";
  const commentFilter = isEmployee ? "AND c.is_internal = false" : "";

  const commentsResult = await pool.query(
    `SELECT c.comment_id, c.ticket_id, c.author_id, c.body, c.is_internal, c.created_at, c.updated_at,
            TRIM(CONCAT(u.name, ' ', u.surname)) AS author_name,
            u.email AS author_email,
            u.role AS author_role
     FROM comment c
     LEFT JOIN users u ON c.author_id = u.user_id
     WHERE c.ticket_id = $1 ${commentFilter}
     ORDER BY c.created_at ASC`,
    [ticketId]
  );

  return {
    success: true,
    statusCode: 200,
    message: "Comments retrieved successfully",
    comments: commentsResult.rows as TicketComment[]
  };
};

export const addComment = async (
  ticketId: number,
  currentUser: User,
  body: string,
  isInternal: boolean = false
): Promise<CommentResult> => {
  // Validate comment body
  if (!body || typeof body !== "string" || body.trim().length === 0) {
    return { success: false, statusCode: 400, message: "Comment body cannot be empty." };
  }

  const trimmedBody = body.trim();
  if (trimmedBody.length > 5000) {
    return { success: false, statusCode: 400, message: "Comment body cannot exceed 5000 characters." };
  }

  // Check ticket existence
  const ticketRes = await pool.query(
    `SELECT t.ticket_id, t.title, t.ticket_status, t.requester_id, t.assignee_id,
            req.email AS requester_email, TRIM(CONCAT(req.name, ' ', req.surname)) AS requester_name,
            asg.email AS assignee_email, TRIM(CONCAT(asg.name, ' ', asg.surname)) AS assignee_name
     FROM ticket t
     LEFT JOIN users req ON t.requester_id = req.user_id
     LEFT JOIN users asg ON t.assignee_id = asg.user_id
     WHERE t.ticket_id = $1 AND t.deleted_at IS NULL`,
    [ticketId]
  );

  if (ticketRes.rowCount === 0) {
    return { success: false, statusCode: 404, message: "Ticket not found." };
  }

  const ticket = ticketRes.rows[0];

  // RBAC checks:
  // Employees can only comment on their own tickets
  if (currentUser.role === "Employee" && String(ticket.requester_id) !== String(currentUser.user_id)) {
    return {
      success: false,
      statusCode: 403,
      message: "Forbidden: You are not authorized to post comments on this ticket."
    };
  }

  // Support Agents and Admins can flag a comment as an internal note. Employees CANNOT.
  if (isInternal && currentUser.role === "Employee") {
    return {
      success: false,
      statusCode: 403,
      message: "Forbidden: Employees are not permitted to post internal notes."
    };
  }

  // Insert comment
  const client = await pool.connect();
  let newComment: TicketComment;
  try {
    await client.query("BEGIN");
    const insertResult = await client.query(
      `INSERT INTO comment (ticket_id, author_id, body, is_internal, created_at, updated_at)
       VALUES ($1, $2, $3, $4, NOW(), NOW())
       RETURNING comment_id, ticket_id, author_id, body, is_internal, created_at, updated_at`,
      [ticketId, currentUser.user_id, trimmedBody, isInternal]
    );
    newComment = insertResult.rows[0] as TicketComment;

    if (!isInternal && currentUser.role !== "Employee") {
      await client.query(
        `UPDATE ticket
         SET first_response_at = COALESCE(first_response_at, NOW())
         WHERE ticket_id = $1`,
        [ticketId]
      );
    }

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }

  newComment.author_name = `${currentUser.name} ${currentUser.surname || ""}`.trim();
  newComment.author_email = currentUser.email;
  newComment.author_role = currentUser.role;

  // Record first response timestamp if staff posts a public comment
  if (!isInternal && currentUser.role !== "Employee") {
    await pool.query(
      `UPDATE ticket SET first_responded_at = COALESCE(first_responded_at, NOW()) WHERE ticket_id = $1`,
      [ticketId]
    );
  }

  // Also maintain internal_note table for backward compatibility if it is an internal note
  if (isInternal) {
    try {
      await pool.query(
        `INSERT INTO internal_note (ticket_id, author, body, created_at)
         VALUES ($1, $2, $3, NOW())`,
        [ticketId, currentUser.user_id, trimmedBody]
      );
    } catch (e) {
      console.warn("[ticketService] Note sync warning:", e);
    }
  }

  // Trigger email notifications:
  // "users recieve email notification for each posted comment"
  const authorName = `${currentUser.name} ${currentUser.surname || ""}`.trim();

  if (!isInternal) {
    // Public comment:
    // If author is the ticket requester -> notify the assigned agent (if assigned)
    if (String(currentUser.user_id) === String(ticket.requester_id)) {
      if (ticket.assignee_email) {
        sendTicketCommentEmail({
          recipientEmail: ticket.assignee_email,
          recipientName: ticket.assignee_name || "Support Agent",
          ticketId: ticket.ticket_id,
          ticketTitle: ticket.title,
          authorName,
          authorRole: currentUser.role,
          commentBody: trimmedBody,
          isInternal: false
        }).catch((err) => {
          console.error("[ticketService] Failed to send comment email to assignee:", err);
        });
      }
    } else {
      // Author is agent / lead / admin -> notify the ticket requester
      if (ticket.requester_email) {
        sendTicketCommentEmail({
          recipientEmail: ticket.requester_email,
          recipientName: ticket.requester_name || "Valued User",
          ticketId: ticket.ticket_id,
          ticketTitle: ticket.title,
          authorName,
          authorRole: currentUser.role,
          commentBody: trimmedBody,
          isInternal: false
        }).catch((err) => {
          console.error("[ticketService] Failed to send comment email to requester:", err);
        });
      }
    }
  } else {
    // Internal note:
    // Only notify assigned agent if author is not the assignee (never notify requester)
    if (ticket.assignee_email && String(currentUser.user_id) !== String(ticket.assignee_id)) {
      sendTicketCommentEmail({
        recipientEmail: ticket.assignee_email,
        recipientName: ticket.assignee_name || "Support Agent",
        ticketId: ticket.ticket_id,
        ticketTitle: ticket.title,
        authorName,
        authorRole: currentUser.role,
        commentBody: trimmedBody,
        isInternal: true
      }).catch((err) => {
        console.error("[ticketService] Failed to send internal note email to assignee:", err);
      });
    }
  }

  return {
    success: true,
    statusCode: 201,
    message: isInternal ? "Internal note posted successfully" : "Comment posted successfully",
    comment: newComment
  };
};

export const getCommentById = async (commentId: number): Promise<(TicketComment & { age_minutes?: number }) | null> => {
  const result = await pool.query(
    `SELECT c.comment_id, c.ticket_id, c.author_id, c.body, c.is_internal, c.created_at, c.updated_at,
            EXTRACT(EPOCH FROM (NOW() - c.created_at)) / 60.0 AS age_minutes,
            TRIM(CONCAT(u.name, ' ', u.surname)) AS author_name,
            u.email AS author_email,
            u.role AS author_role
     FROM comment c
     LEFT JOIN users u ON c.author_id = u.user_id
     WHERE c.comment_id = $1`,
    [commentId]
  );
  if (result.rowCount === 0) return null;
  return result.rows[0];
};

export const updateComment = async (
  commentId: number,
  currentUser: User,
  newBody: string
): Promise<CommentResult> => {
  if (!newBody || typeof newBody !== "string" || newBody.trim().length === 0) {
    return { success: false, statusCode: 400, message: "Comment body cannot be empty." };
  }

  const trimmedBody = newBody.trim();
  if (trimmedBody.length > 5000) {
    return { success: false, statusCode: 400, message: "Comment body cannot exceed 5000 characters." };
  }

  const existing = await getCommentById(commentId);
  if (!existing) {
    return { success: false, statusCode: 404, message: "Comment not found." };
  }

  const isAdmin = ["System Admin", "Platform Admin"].includes(currentUser.role);
  const isAuthor = String(existing.author_id) === String(currentUser.user_id);

  if (!isAdmin && !isAuthor) {
    return {
      success: false,
      statusCode: 403,
      message: "Forbidden: You are not authorized to edit this comment."
    };
  }

  // Requesters can edit their own comments within a configurable time window
  if (!isAdmin) {
    const windowMinutes = getCommentEditWindowMinutes();
    const ageMinutes = existing.age_minutes !== undefined
      ? Number(existing.age_minutes)
      : (Date.now() - new Date(existing.created_at).getTime()) / (1000 * 60);

    if (ageMinutes > windowMinutes) {
      return {
        success: false,
        statusCode: 403,
        message: `Forbidden: Comments can only be edited within ${windowMinutes} minutes of posting.`
      };
    }
  }

  const updateResult = await pool.query(
    `UPDATE comment
     SET body = $1, updated_at = NOW()
     WHERE comment_id = $2
     RETURNING comment_id, ticket_id, author_id, body, is_internal, created_at, updated_at`,
    [trimmedBody, commentId]
  );

  const updatedComment = updateResult.rows[0];
  updatedComment.author_name = existing.author_name;
  updatedComment.author_email = existing.author_email;
  updatedComment.author_role = existing.author_role;

  return {
    success: true,
    statusCode: 200,
    message: "Comment updated successfully",
    comment: updatedComment
  };
};

export const deleteComment = async (
  commentId: number,
  currentUser: User
): Promise<{ success: boolean; statusCode: number; message: string }> => {
  const existing = await getCommentById(commentId);
  if (!existing) {
    return { success: false, statusCode: 404, message: "Comment not found." };
  }

  const isAdmin = ["System Admin", "Platform Admin"].includes(currentUser.role);
  const isAuthor = String(existing.author_id) === String(currentUser.user_id);

  if (!isAdmin && !isAuthor) {
    return {
      success: false,
      statusCode: 403,
      message: "Forbidden: You are not authorized to delete this comment."
    };
  }

  // Requesters can delete their own comments within a configurable time window
  if (!isAdmin) {
    const windowMinutes = getCommentEditWindowMinutes();
    const ageMinutes = existing.age_minutes !== undefined
      ? Number(existing.age_minutes)
      : (Date.now() - new Date(existing.created_at).getTime()) / (1000 * 60);

    if (ageMinutes > windowMinutes) {
      return {
        success: false,
        statusCode: 403,
        message: `Forbidden: Comments can only be deleted within ${windowMinutes} minutes of posting.`
      };
    }
  }

  await pool.query("DELETE FROM comment WHERE comment_id = $1", [commentId]);

  return {
    success: true,
    statusCode: 200,
    message: "Comment deleted successfully."
  };
};

export const submitTicketFeedback = async (
  ticketId: number,
  currentUser: User,
  rating: number,
  comment: string
): Promise<{ success: boolean; statusCode: number; message: string; feedback?: TicketFeedback }> => {
  const ticketRes = await pool.query(
    "SELECT ticket_id, requester_id, ticket_status, title FROM ticket WHERE ticket_id = $1 AND deleted_at IS NULL",
    [ticketId]
  );

  if (ticketRes.rowCount === 0) {
    return { success: false, statusCode: 404, message: "Ticket not found." };
  }

  const ticket = ticketRes.rows[0];

  // RBAC: Only ticket requester can submit resolution feedback
  if (String(ticket.requester_id) !== String(currentUser.user_id)) {
    return {
      success: false,
      statusCode: 403,
      message: "Forbidden: Only the ticket requester can submit resolution feedback."
    };
  }

  // Resolution feedback requirement: Requester can post rating/feedback only after a ticket is marked as Resolved or Closed.
  const normalizedStatus = String(ticket.ticket_status).trim().toLowerCase();
  if (normalizedStatus !== "resolved" && normalizedStatus !== "closed") {
    return {
      success: false,
      statusCode: 400,
      message: `Feedback can only be submitted for tickets that are Resolved or Closed. Current status is ${ticket.ticket_status}.`
    };
  }

  const ratingNum = Number(rating);
  if (!Number.isInteger(ratingNum) || ratingNum < 1 || ratingNum > 5) {
    return {
      success: false,
      statusCode: 400,
      message: "Rating must be an integer between 1 and 5."
    };
  }

  const trimmedComment = comment.trim();
  if (!trimmedComment) {
    return { success: false, statusCode: 400, message: "Feedback message is required." };
  }
  if (trimmedComment.length > 5000) {
    return { success: false, statusCode: 400, message: "Feedback message cannot exceed 5000 characters." };
  }

  const result = await pool.query(
    `INSERT INTO ticket_feedback (ticket_id, user_id, rating, comment, created_at, updated_at)
     VALUES ($1, $2, $3, $4, NOW(), NOW())
     ON CONFLICT (ticket_id) DO UPDATE
     SET rating = EXCLUDED.rating, comment = EXCLUDED.comment, updated_at = NOW()
     RETURNING feedback_id, ticket_id, user_id, rating, comment, created_at, updated_at`,
    [ticketId, currentUser.user_id, ratingNum, trimmedComment]
  );

  const fb = result.rows[0] as TicketFeedback;
  fb.user_name = `${currentUser.name} ${currentUser.surname || ""}`.trim();
  fb.user_email = currentUser.email;

  return {
    success: true,
    statusCode: 201,
    message: "Feedback submitted successfully.",
    feedback: fb
  };
};

export const getTicketFeedback = async (
  ticketId: number
): Promise<{ success: boolean; statusCode: number; message: string; feedback?: TicketFeedback | null }> => {
  const result = await pool.query(
    `SELECT fb.feedback_id, fb.ticket_id, fb.user_id, fb.rating, fb.comment, fb.created_at, fb.updated_at,
            TRIM(CONCAT(u.name, ' ', u.surname)) AS user_name,
            u.email AS user_email
     FROM ticket_feedback fb
     LEFT JOIN users u ON fb.user_id = u.user_id
     WHERE fb.ticket_id = $1`,
    [ticketId]
  );

  return {
    success: true,
    statusCode: 200,
    message: "Feedback retrieved successfully",
    feedback: result.rows[0] ? (result.rows[0] as TicketFeedback) : null
  };
};

export const updateTicketStatus = async (
  ticketId: number,
  newStatus: TicketStatus,
  currentUser: User
): Promise<{ success: boolean; statusCode: number; message: string; ticket?: TicketDetail }> => {
  const allowedRoles = ["Agent", "Department Lead", "System Admin", "Platform Admin"];
  const isStaff = allowedRoles.includes(currentUser.role);

  const existingTicket = await getTicketById(ticketId, currentUser.role, false);
  if (!existingTicket) {
    return { success: false, statusCode: 404, message: "Ticket not found." };
  }

  // Employees can cancel, confirm fixed (close), or reopen (if still broken) their own tickets
  if (currentUser.role === "Employee") {
    if (String(existingTicket.requester_id) !== String(currentUser.user_id)) {
      return { success: false, statusCode: 403, message: "Forbidden: You are not authorized to update this ticket." };
    }
    if (!["Cancelled", "Closed", "Open"].includes(newStatus)) {
      return { success: false, statusCode: 403, message: "Forbidden: Employees can only cancel, confirm fixed (close), or reopen their own tickets." };
    }
  } else if (!isStaff) {
    return { success: false, statusCode: 403, message: "Forbidden: You do not have permission to change ticket status." };
  }

  const oldStatus = existingTicket.ticket_status;

  let nextStep: number | null = null;
  switch (newStatus) {
    case "Pending approval": nextStep = 0; break;
    case "Open": nextStep = 2; break;
    case "In progress": nextStep = 2; break;
    case "Waiting on employee": nextStep = 2; break;
    case "Resolved": nextStep = 3; break;
    case "Closed": nextStep = 4; break;
    case "Cancelled": nextStep = -1; break;
  }

  const isResolved = newStatus === "Resolved" || newStatus === "Closed";
  await pool.query(
    `UPDATE ticket
     SET ticket_status = $1,
         step = COALESCE($2, step),
         resolved_at = CASE WHEN $4::BOOLEAN THEN COALESCE(resolved_at, NOW()) ELSE resolved_at END,
         updated_at = NOW()
     WHERE ticket_id = $3`,
    [newStatus, nextStep, ticketId, newStatus === "Resolved"]
  );

  const updatedTicket = await getTicketById(ticketId, currentUser.role, false);

  // Notify requester via email if status changed
  if (updatedTicket && updatedTicket.requester_email && oldStatus !== newStatus) {
    sendTicketStatusEmail({
      recipientEmail: updatedTicket.requester_email,
      recipientName: updatedTicket.requester_name || "Valued User",
      ticketId: updatedTicket.ticket_id,
      ticketTitle: updatedTicket.title,
      oldStatus,
      newStatus,
      updatedByName: `${currentUser.name} ${currentUser.surname || ""}`.trim()
    }).catch((err) => {
      console.error("[ticketService] Failed to send status update email:", err);
    });
  }

  return {
    success: true,
    statusCode: 200,
    message: `Ticket status updated to ${newStatus}`,
    ticket: updatedTicket!
  };
};

export const approveTicket = async (
  ticketId: number,
  currentUser: User,
  note?: string
): Promise<{ success: boolean; statusCode: number; message: string; ticket?: TicketDetail }> => {
  const allowedRoles = ["Department Lead", "System Admin", "Platform Admin"];
  if (!allowedRoles.includes(currentUser.role)) {
    return {
      success: false,
      statusCode: 403,
      message: "Forbidden: Only Department Leads and Administrators can approve requests."
    };
  }

  const existingTicket = await getTicketById(ticketId, currentUser.role, false);
  if (!existingTicket) {
    return { success: false, statusCode: 404, message: "Ticket not found." };
  }

  if (existingTicket.ticket_status.toLowerCase() !== "pending approval") {
    return {
      success: false,
      statusCode: 400,
      message: `Ticket is not pending approval. Current status is ${existingTicket.ticket_status}.`
    };
  }

  // When approved: transition to In progress if assigned, otherwise Open, and start SLA clock if not started
  const nextStatus: TicketStatus = existingTicket.assignee_id ? "In progress" : "Open";
  const priority = existingTicket.ticket_priority || "Medium";
  const firstResponseHours = priority === "High" ? 2 : priority === "Medium" ? 4 : 8;
  const resolutionHours = priority === "High" ? 8 : priority === "Medium" ? 24 : 48;

  await pool.query(
    `UPDATE ticket
     SET ticket_status = $1,
         approval_decision = 'approved',
         approval_reason = $2,
         approved_by = $3,
         approved_at = NOW(),
         first_response_due_at = COALESCE(first_response_due_at, NOW() + ($4 || ' hours')::interval),
         resolution_due_at = COALESCE(resolution_due_at, NOW() + ($5 || ' hours')::interval),
         step = CASE WHEN step = 0 AND assignee_id IS NOT NULL THEN 1 ELSE step END,
         updated_at = NOW()
     WHERE ticket_id = $6`,
    [nextStatus, note?.trim() || null, currentUser.user_id, firstResponseHours, resolutionHours, ticketId]
  );

  // Add internal audit note
  const authorName = `${currentUser.name} ${currentUser.surname || ""}`.trim();
  const noteBody = note ? `Request Approved: ${note}` : `Request approved by ${authorName} (${currentUser.role}).`;
  await addComment(ticketId, currentUser, noteBody, true);

  const updatedTicket = await getTicketById(ticketId, currentUser.role, false);
  return {
    success: true,
    statusCode: 200,
    message: "Ticket approved successfully.",
    ticket: updatedTicket!
  };
};

export const rejectTicket = async (
  ticketId: number,
  currentUser: User,
  reason?: string
): Promise<{ success: boolean; statusCode: number; message: string; ticket?: TicketDetail }> => {
  const allowedRoles = ["Department Lead", "System Admin", "Platform Admin"];
  if (!allowedRoles.includes(currentUser.role)) {
    return {
      success: false,
      statusCode: 403,
      message: "Forbidden: Only Department Leads and Administrators can reject requests."
    };
  }

  const existingTicket = await getTicketById(ticketId, currentUser.role, false);
  if (!existingTicket) {
    return { success: false, statusCode: 404, message: "Ticket not found." };
  }

  if (existingTicket.ticket_status.toLowerCase() !== "pending approval") {
    return {
      success: false,
      statusCode: 400,
      message: `Ticket is not pending approval. Current status is ${existingTicket.ticket_status}.`
    };
  }

  // Reject moves to Cancelled and records decision
  await pool.query(
    `UPDATE ticket
     SET ticket_status = 'Cancelled',
         approval_decision = 'rejected',
         approval_reason = $1,
         approved_by = $2,
         approved_at = NOW(),
         step = -1,
         updated_at = NOW()
     WHERE ticket_id = $3`,
    [reason?.trim() || null, currentUser.user_id, ticketId]
  );

  const authorName = `${currentUser.name} ${currentUser.surname || ""}`.trim();
  const noteBody = reason ? `Request Rejected: ${reason}` : `Request rejected by ${authorName} (${currentUser.role}).`;
  await addComment(ticketId, currentUser, noteBody, true);

  const updatedTicket = await getTicketById(ticketId, currentUser.role, false);
  return {
    success: true,
    statusCode: 200,
    message: "Ticket rejected successfully.",
    ticket: updatedTicket!
  };
};

export const getAvailableAgents = async (departmentId?: number | null) => {
  const conditions = ["u.active = true"];
  const params: any[] = [];

  if (departmentId !== undefined && departmentId !== null) {
    conditions.push("u.role = 'Agent'", "u.department_id = $1");
    params.push(departmentId);
  } else {
    conditions.push("u.role IN ('Agent', 'Department Lead', 'System Admin', 'Platform Admin')");
  }

  const res = await pool.query(
    `SELECT u.user_id, u.name, u.surname, u.email, u.role, u.department_id, d.department_name
     FROM users u
     LEFT JOIN department d ON u.department_id = d.department_id
     WHERE ${conditions.join(" AND ")}
     ORDER BY u.name ASC, u.surname ASC`,
    params
  );

  return res.rows;
};

export const getDepartmentLeadStats = async (departmentId: number, days: number = 30) => {
  const safeDays = Math.min(Math.max(Number(days) || 30, 1), 365);

  const [
    deptRes,
    kpiRes,
    slaRes,
    csatRes,
    approvalsRes,
    urgentRes,
    agentsRes,
    byStatusRes,
    byPriorityRes,
    byCategoryRes,
  ] = await Promise.all([
    pool.query("SELECT department_id, department_name FROM department WHERE department_id = $1", [departmentId]),
    pool.query(
      `SELECT
         COUNT(*) FILTER (WHERE ticket_status NOT IN ('Resolved', 'Closed', 'Cancelled'))::int AS open_backlog,
         COUNT(*) FILTER (WHERE ticket_status NOT IN ('Resolved', 'Closed', 'Cancelled', 'Pending approval') AND assignee_id IS NULL)::int AS unassigned_count,
         MIN(created_at) FILTER (WHERE ticket_status NOT IN ('Resolved', 'Closed', 'Cancelled', 'Pending approval') AND assignee_id IS NULL) AS oldest_unassigned_at,
         COUNT(*) FILTER (
           WHERE ticket_status NOT IN ('Resolved', 'Closed', 'Cancelled', 'Pending approval')
             AND (
               (resolution_due_at IS NOT NULL AND resolution_due_at < NOW())
               OR (resolution_due_at IS NULL AND created_at < NOW() - INTERVAL '24 hours')
             )
         )::int AS breached_count,
         COUNT(*) FILTER (WHERE created_at >= NOW() - ($2 || ' days')::interval)::int AS total_in_range,
         COUNT(*) FILTER (WHERE ticket_status IN ('Resolved', 'Closed') AND COALESCE(resolved_at, updated_at) >= NOW() - ($2 || ' days')::interval)::int AS resolved_in_range
       FROM ticket
       WHERE ticket_department_id = $1 AND deleted_at IS NULL`,
      [departmentId, safeDays]
    ),
    pool.query(
      `WITH first_replies AS (
         SELECT
           t.ticket_id,
           t.created_at,
           t.first_response_due_at,
           t.resolution_due_at,
           t.ticket_status,
           COALESCE(t.resolved_at, t.updated_at) AS resolved_ts,
           COALESCE(
             t.first_responded_at,
             (
               SELECT MIN(c.created_at)
               FROM comment c
               JOIN users cu ON c.author_id = cu.user_id
               WHERE c.ticket_id = t.ticket_id AND c.is_internal = false AND cu.role != 'Employee'
             )
           ) AS first_resp_ts
         FROM ticket t
         WHERE t.ticket_department_id = $1
           AND t.deleted_at IS NULL
           AND t.created_at >= NOW() - ($2 || ' days')::interval
       )
       SELECT
         ROUND(AVG(EXTRACT(EPOCH FROM (first_resp_ts - created_at)) / 60) FILTER (WHERE first_resp_ts IS NOT NULL))::int AS avg_first_response_minutes,
         ROUND(
           100.0 * COUNT(*) FILTER (
             WHERE first_resp_ts IS NOT NULL
               AND first_resp_ts <= COALESCE(first_response_due_at, created_at + INTERVAL '4 hours')
           ) / NULLIF(COUNT(*) FILTER (WHERE first_resp_ts IS NOT NULL), 0)
         )::int AS first_response_sla_pct,
         ROUND(AVG(EXTRACT(EPOCH FROM (resolved_ts - created_at)) / 60) FILTER (WHERE ticket_status IN ('Resolved', 'Closed')))::int AS avg_resolution_minutes,
         ROUND(
           100.0 * COUNT(*) FILTER (
             WHERE ticket_status IN ('Resolved', 'Closed')
               AND resolved_ts <= COALESCE(resolution_due_at, created_at + INTERVAL '24 hours')
           ) / NULLIF(COUNT(*) FILTER (WHERE ticket_status IN ('Resolved', 'Closed')), 0)
         )::int AS resolution_sla_pct
       FROM first_replies`,
      [departmentId, safeDays]
    ),
    pool.query(
      `SELECT
         COUNT(*)::int AS csat_count,
         ROUND(100.0 * COUNT(*) FILTER (WHERE fb.rating >= 4) / NULLIF(COUNT(*), 0))::int AS csat_pct,
         ROUND(AVG(fb.rating)::numeric, 1) AS avg_rating
       FROM ticket_feedback fb
       JOIN ticket t ON t.ticket_id = fb.ticket_id
       WHERE t.ticket_department_id = $1
         AND t.deleted_at IS NULL
         AND fb.created_at >= NOW() - ($2 || ' days')::interval`,
      [departmentId, safeDays]
    ),
    pool.query(
      `SELECT
         COUNT(*)::int AS pending_count,
         MIN(created_at) AS oldest_pending_at
       FROM ticket
       WHERE ticket_department_id = $1
         AND deleted_at IS NULL
         AND ticket_status = 'Pending approval'`,
      [departmentId]
    ),
    pool.query(
      `SELECT
         t.ticket_id,
         t.title,
         t.ticket_priority,
         t.ticket_status,
         t.assignee_id,
         TRIM(CONCAT(u.name, ' ', u.surname)) AS assignee_name,
         t.created_at,
         t.first_response_due_at,
         t.resolution_due_at
       FROM ticket t
       LEFT JOIN users u ON t.assignee_id = u.user_id
       WHERE t.ticket_department_id = $1
         AND t.deleted_at IS NULL
         AND t.ticket_status NOT IN ('Resolved', 'Closed', 'Cancelled', 'Pending approval')
       ORDER BY
         COALESCE(t.resolution_due_at, t.created_at + INTERVAL '24 hours') ASC
       LIMIT 6`,
      [departmentId]
    ),
    pool.query(
      `SELECT
         u.user_id,
         u.name,
         u.surname,
         u.email,
         u.role,
         u.active,
         COUNT(t.ticket_id) FILTER (WHERE t.ticket_status IN ('Open', 'In progress'))::int AS open_count,
         COUNT(t.ticket_id) FILTER (WHERE t.ticket_status = 'Waiting on employee')::int AS waiting_count,
         COUNT(t.ticket_id) FILTER (
           WHERE t.ticket_status NOT IN ('Resolved', 'Closed', 'Cancelled', 'Pending approval')
             AND (
               (t.resolution_due_at IS NOT NULL AND t.resolution_due_at < NOW())
               OR (t.resolution_due_at IS NULL AND t.created_at < NOW() - INTERVAL '24 hours')
             )
         )::int AS breached_count,
         COUNT(t.ticket_id) FILTER (
           WHERE t.ticket_status IN ('Resolved', 'Closed')
             AND COALESCE(t.resolved_at, t.updated_at) >= NOW() - INTERVAL '7 days'
         )::int AS resolved_7d_count,
         ROUND(AVG(
           EXTRACT(EPOCH FROM (
             COALESCE(
               t.first_responded_at,
               (
                 SELECT MIN(c.created_at)
                 FROM comment c
                 JOIN users cu ON c.author_id = cu.user_id
                 WHERE c.ticket_id = t.ticket_id AND c.is_internal = false AND cu.role != 'Employee'
               )
             ) - t.created_at
           )) / 60
         ) FILTER (
           WHERE COALESCE(
             t.first_responded_at,
             (
               SELECT MIN(c.created_at)
               FROM comment c
               JOIN users cu ON c.author_id = cu.user_id
               WHERE c.ticket_id = t.ticket_id AND c.is_internal = false AND cu.role != 'Employee'
             )
           ) IS NOT NULL
         ))::int AS avg_first_response_minutes,
         (
           SELECT ROUND(100.0 * COUNT(*) FILTER (WHERE fb.rating >= 4) / NULLIF(COUNT(*), 0))::int
           FROM ticket_feedback fb
           JOIN ticket ft ON ft.ticket_id = fb.ticket_id
           WHERE ft.assignee_id = u.user_id AND ft.ticket_department_id = $1 AND ft.deleted_at IS NULL
         ) AS csat_pct,
         (
           SELECT COUNT(*)::int
           FROM ticket_feedback fb
           JOIN ticket ft ON ft.ticket_id = fb.ticket_id
           WHERE ft.assignee_id = u.user_id AND ft.ticket_department_id = $1 AND ft.deleted_at IS NULL
         ) AS csat_count
       FROM users u
       LEFT JOIN ticket t ON t.assignee_id = u.user_id AND t.ticket_department_id = $1 AND t.deleted_at IS NULL
       WHERE u.department_id = $1
         AND u.role IN ('Agent', 'Department Lead')
       GROUP BY u.user_id, u.name, u.surname, u.email, u.role, u.active
       ORDER BY u.role ASC, u.name ASC`,
      [departmentId]
    ),
    pool.query(
      `SELECT ticket_status::text AS status, COUNT(*)::int AS count
       FROM ticket
       WHERE ticket_department_id = $1 AND deleted_at IS NULL AND created_at >= NOW() - ($2 || ' days')::interval
       GROUP BY ticket_status`,
      [departmentId, safeDays]
    ),
    pool.query(
      `SELECT ticket_priority::text AS priority, COUNT(*)::int AS count
       FROM ticket
       WHERE ticket_department_id = $1 AND deleted_at IS NULL AND created_at >= NOW() - ($2 || ' days')::interval
       GROUP BY ticket_priority`,
      [departmentId, safeDays]
    ),
    pool.query(
      `SELECT COALESCE(c.category_name, 'Uncategorized') AS category, COUNT(*)::int AS count
       FROM ticket t
       LEFT JOIN category c ON t.ticket_category_id = c.category_id
       WHERE t.ticket_department_id = $1 AND t.deleted_at IS NULL AND t.created_at >= NOW() - ($2 || ' days')::interval
       GROUP BY c.category_name
       ORDER BY count DESC`,
      [departmentId, safeDays]
    ),
  ]);

  const k = kpiRes.rows[0] || {};
  const s = slaRes.rows[0] || {};
  const c = csatRes.rows[0] || {};
  const a = approvalsRes.rows[0] || {};

  return {
    department: deptRes.rows[0] || { department_id: departmentId, department_name: "Department" },
    days: safeDays,
    kpis: {
      openBacklog: k.open_backlog ?? 0,
      unassignedCount: k.unassigned_count ?? 0,
      oldestUnassignedAt: k.oldest_unassigned_at ?? null,
      breachedCount: k.breached_count ?? 0,
      avgFirstResponseMinutes: s.avg_first_response_minutes ?? null,
      firstResponseSlaPct: s.first_response_sla_pct ?? null,
      avgResolutionMinutes: s.avg_resolution_minutes ?? null,
      resolutionSlaPct: s.resolution_sla_pct ?? null,
      csatPct: c.csat_pct ?? null,
      csatCount: c.csat_count ?? 0,
      avgRating: c.avg_rating ? Number(c.avg_rating) : null,
      totalInRange: k.total_in_range ?? 0,
      resolvedInRange: k.resolved_in_range ?? 0,
    },
    approvals: {
      pendingCount: a.pending_count ?? 0,
      oldestPendingAt: a.oldest_pending_at ?? null,
    },
    urgentTickets: urgentRes.rows,
    agents: agentsRes.rows,
    reports: {
      byStatus: byStatusRes.rows,
      byPriority: byPriorityRes.rows,
      byCategory: byCategoryRes.rows,
    },
  };
};

