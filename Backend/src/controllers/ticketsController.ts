import { Request, Response } from "express";
import * as categoryService from "../services/categoryService";
import * as ticketService from "../services/ticketService";
import {
  TicketPriority,
  TicketStatus,
  VALID_PRIORITIES,
  VALID_STATUSES,
  CreateTicketDto,
  UpdateTicketDto,
  TicketFilters
} from "../types/ticket.types";

const parsePositiveInteger = (value: unknown): number | null => {
  if (typeof value !== "string" && typeof value !== "number") {
    return null;
  }

  const normalized = String(value).trim();
  if (!/^\d+$/.test(normalized)) {
    return null;
  }

  const parsed = Number(normalized);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
};

// Helper for normalizing status strings case-insensitively
const normalizeStatus = (val?: string): TicketStatus | null => {
  if (!val) return null;
  const match = VALID_STATUSES.find(s => s.toLowerCase() === val.trim().toLowerCase());
  return match || null;
};

// Helper for normalizing priority strings case-insensitively
const normalizePriority = (val?: string): TicketPriority | null => {
  if (!val) return null;
  const match = VALID_PRIORITIES.find(p => p.toLowerCase() === val.trim().toLowerCase());
  return match || null;
};

const handleError = (res: Response, error: any) => {
  console.error("Ticket error:", error);
  if (error.code === "23503") {
    return res.status(400).json({ message: "Referenced entity (department, category, or user) does not exist." });
  }
  return res.status(500).json({ message: "An unexpected error occurred", error: error.message });
};


export const createTicket = async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) {
    return res.status(401).json({ message: "Not authenticated" });
  }

  const {
    title,
    description,
    status,
    department_id,
    ticket_department_id,
    category_id,
    ticket_category_id,
    request_type_id,
    ticket_request_type_id,
    assignee_id,
    requester_id,
    extra_fields,
    step
  } = req.body;

  const errors: string[] = [];

  // Title validation
  if (!title || typeof title !== "string" || title.trim().length === 0) {
    errors.push("Title is required.");
  } else if (title.trim().length > 255) {
    errors.push("Title must be 255 characters or fewer.");
  }

  // Description validation
  if (description !== undefined && description !== null && typeof description !== "string") {
    errors.push("Description must be a string.");
  }

  // Priority is derived from the selected category for newly created tickets.
  let validatedPriority: TicketPriority = "Medium";

  // Status validation (default 'Open')
  let validatedStatus: TicketStatus = "Open";
  if (status !== undefined && status !== null) {
    const norm = normalizeStatus(String(status));
    if (!norm) {
      errors.push(`Status must be one of: ${VALID_STATUSES.join(", ")}.`);
    } else {
      validatedStatus = norm;
    }
  }

  // Department ID validation
  const targetDeptId = department_id !== undefined ? department_id : ticket_department_id;
  let parsedDeptId: number | null = null;
  if (targetDeptId !== undefined && targetDeptId !== null && String(targetDeptId).trim() !== "") {
    if (!/^\d+$/.test(String(targetDeptId))) {
      errors.push("Department ID must be a valid integer.");
    } else {
      parsedDeptId = Number(targetDeptId);
    }
  }

  // Category ID validation
  const targetCatId = category_id !== undefined ? category_id : ticket_category_id;
  let parsedCatId: number | null = null;
  if (targetCatId !== undefined && targetCatId !== null && String(targetCatId).trim() !== "") {
    if (!/^\d+$/.test(String(targetCatId))) {
      errors.push("Category ID must be a valid integer.");
    } else {
      parsedCatId = Number(targetCatId);
    }
  }

  // Request Type ID validation
  const targetReqTypeId = request_type_id !== undefined ? request_type_id : ticket_request_type_id;
  let parsedReqTypeId: number | null = null;
  if (targetReqTypeId !== undefined && targetReqTypeId !== null && String(targetReqTypeId).trim() !== "") {
    if (!/^\d+$/.test(String(targetReqTypeId))) {
      errors.push("Request type ID must be a valid integer.");
    } else {
      parsedReqTypeId = Number(targetReqTypeId);
    }
  }

  // Assignee ID validation
  let parsedAssigneeId: string | null = null;
  if (assignee_id !== undefined && assignee_id !== null && String(assignee_id).trim() !== "") {
    if (!/^\d+$/.test(String(assignee_id))) {
      errors.push("Assignee ID must be a valid user ID.");
    } else {
      parsedAssigneeId = String(assignee_id).trim();
    }
  }

  // Requester resolution: Employees can only create tickets as themselves
  let resolvedRequesterId = String(user.user_id);
  const isPrivileged = ["System Admin", "Platform Admin", "Agent", "Department Lead"].includes(user.role);
  if (isPrivileged && requester_id !== undefined && requester_id !== null && String(requester_id).trim() !== "") {
    if (!/^\d+$/.test(String(requester_id))) {
      errors.push("Requester ID must be a valid user ID.");
    } else {
      resolvedRequesterId = String(requester_id).trim();
    }
  }

  if (errors.length > 0) {
    return res.status(400).json({ message: "Validation failed", errors });
  }

  try {
    // Foreign key existence checks
    if (parsedDeptId !== null) {
      const deptExists = await ticketService.checkDepartmentExists(parsedDeptId);
      if (!deptExists) {
        return res.status(400).json({ message: "Department not found with the provided ID." });
      }
    }

    if (parsedCatId !== null) {
      const category = await categoryService.getCategoryById(parsedCatId);
      if (!category) {
        return res.status(400).json({ message: "Category not found with the provided ID." });
      }

      const categoryPriority = String(category.default_priority || "normal").toLowerCase();
      validatedPriority =
        categoryPriority === "low" ? "Low"
        : categoryPriority === "urgent" ? "Urgent"
        : categoryPriority === "high" ? "High"
        : "Medium";

      if ((status === undefined || status === null) && category.needs_approval) {
        validatedStatus = "Pending approval";
      }
    }

    if (parsedReqTypeId !== null) {
      const reqTypeExists = await ticketService.checkRequestTypeExists(parsedReqTypeId);
      if (!reqTypeExists) {
        return res.status(400).json({ message: "Request type not found with the provided ID." });
      }
    }

    if (parsedAssigneeId !== null) {
      const assigneeExists = await ticketService.checkUserExists(parsedAssigneeId);
      if (!assigneeExists) {
        return res.status(400).json({ message: "Assignee user not found." });
      }
    }

    if (resolvedRequesterId !== String(user.user_id)) {
      const requesterExists = await ticketService.checkUserExists(resolvedRequesterId);
      if (!requesterExists) {
        return res.status(400).json({ message: "Requester user not found." });
      }
    }

    const newTicketDto: CreateTicketDto = {
      title: title.trim(),
      description: description ? description.trim() : null,
      priority: validatedPriority,
      status: validatedStatus,
      department_id: parsedDeptId,
      category_id: parsedCatId,
      request_type_id: parsedReqTypeId,
      requester_id: resolvedRequesterId,
      assignee_id: parsedAssigneeId,
      extra_fields: typeof extra_fields === "object" && extra_fields !== null ? extra_fields : {},
      step: typeof step === "number" ? step : 0,
    };

    const ticket = await ticketService.createTicket(newTicketDto);
    return res.status(201).json({ message: "Ticket created successfully", ticket });
  } catch (error) {
    return handleError(res, error);
  }
};


export const fetchTickets = async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) {
    return res.status(401).json({ message: "Not authenticated" });
  }

  const page = Math.max(parseInt(req.query.page as string, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit as string, 10) || 10, 1), 100);
  const statusParam = req.query.status as string;
  const priorityParam = req.query.priority as string;
  const deptParam = (req.query.department_id || req.query.department) as string;
  const creatorParam = (req.query.creator_id || req.query.requester_id || req.query.creator) as string;
  const assigneeParam = (req.query.assignee_id || req.query.assignee) as string;
  const approvalDecisionParam = req.query.approval_decision as string;
  const searchParam = req.query.search as string;
  const includeDeletedParam = req.query.include_deleted === "true";

  // Validate status filter if given
  let normalizedStatus: string | null = null;
  if (statusParam) {
    const norm = normalizeStatus(statusParam);
    if (!norm) {
      return res.status(400).json({
        message: `Invalid status filter. Allowed values: ${VALID_STATUSES.join(", ")}.`
      });
    }
    normalizedStatus = norm;
  }

  // Validate priority filter if given
  let normalizedPriority: string | null = null;
  if (priorityParam) {
    const norm = normalizePriority(priorityParam);
    if (!norm) {
      return res.status(400).json({
        message: `Invalid priority filter. Allowed values: ${VALID_PRIORITIES.join(", ")}.`
      });
    }
    normalizedPriority = norm;
  }

  // Validate department_id filter if given
  let parsedDeptId: number | null = null;
  if (deptParam !== undefined && deptParam !== null && deptParam.trim() !== "") {
    if (!/^\d+$/.test(deptParam.trim())) {
      return res.status(400).json({ message: "department_id must be a valid integer." });
    }
    parsedDeptId = Number(deptParam.trim());
  }

  // Allow include_deleted only for System Admin and Platform Admin
  const canSeeDeleted = ["System Admin", "Platform Admin"].includes(user.role);
  const include_deleted = canSeeDeleted && includeDeletedParam;

  if (["Agent", "Department Lead"].includes(user.role)) {
    const userDepartmentId = parsePositiveInteger(user.department_id);
    if (userDepartmentId === null) {
      return res.status(403).json({ message: "Your account is not assigned to a department." });
    }
    if (parsedDeptId !== null && parsedDeptId !== userDepartmentId) {
      return res.status(403).json({ message: "You can only view tickets in your own department." });
    }
    parsedDeptId = userDepartmentId;
  }

  const filters: TicketFilters = {
    page,
    limit,
    status: normalizedStatus,
    priority: normalizedPriority,
    department_id: parsedDeptId,
    creator_id: creatorParam?.trim() || null,
    assignee_id: assigneeParam?.trim() || null,
    approval_decision: approvalDecisionParam?.trim() || null,
    search: searchParam?.trim() || null,
    include_deleted
  };

  try {
    const { tickets, total } = await ticketService.getTickets(filters, user.role, String(user.user_id));
    return res.status(200).json({
      tickets,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    return handleError(res, error);
  }
};

// PATCH /api/tickets/:id/reroute
export const rerouteTicket = async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) {
    return res.status(401).json({ message: "Not authenticated" });
  }

  if (!["Agent", "Department Lead"].includes(user.role)) {
    return res.status(403).json({ message: "Only agents and department leads can reroute tickets." });
  }

  const ticketId = parsePositiveInteger(req.params.id);
  const departmentId = parsePositiveInteger(req.body.department_id);
  const categoryId = parsePositiveInteger(req.body.category_id);
  const reason = req.body.reason;
  const publicMessage = req.body.public_message;

  if (ticketId === null) {
    return res.status(400).json({ message: "Invalid ticket ID. Must be a positive integer." });
  }
  if (departmentId === null) {
    return res.status(400).json({ message: "department_id is required and must be a positive integer." });
  }
  if (categoryId === null) {
    return res.status(400).json({ message: "category_id is required and must be a positive integer." });
  }
  if (typeof reason !== "string" || reason.trim().length === 0 || reason.trim().length > 4000) {
    return res.status(400).json({ message: "A reroute reason between 1 and 4000 characters is required." });
  }
  if (
    publicMessage !== undefined &&
    (typeof publicMessage !== "string" ||
      publicMessage.trim().length === 0 ||
      publicMessage.trim().length > 4000)
  ) {
    return res.status(400).json({ message: "public_message must contain between 1 and 4000 characters." });
  }

  try {
    const result = await ticketService.rerouteTicket(
      ticketId,
      user,
      departmentId,
      categoryId,
      reason.trim(),
      typeof publicMessage === "string" ? publicMessage.trim() : undefined
    );
    if (!result.success) {
      return res.status(result.statusCode).json({ message: result.message });
    }

    return res.status(result.statusCode).json({
      message: result.message,
      ticket: result.ticket
    });
  } catch (error) {
    return handleError(res, error);
  }
};

export const getTicketById = async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) {
    return res.status(401).json({ message: "Not authenticated" });
  }

  const rawId = req.params.id;
  const idParam = Array.isArray(rawId) ? rawId[0] : rawId;
  if (!idParam || !/^\d+$/.test(idParam)) {
    return res.status(400).json({ message: "Invalid ticket ID. Must be an integer." });
  }

  const ticketId = Number(idParam);

  try {
    const canSeeDeleted = ["System Admin", "Platform Admin"].includes(user.role);
    const ticket = await ticketService.getTicketById(ticketId, user.role, canSeeDeleted);

    if (!ticket) {
      return res.status(404).json({ message: "Ticket not found." });
    }

    // Role-based access control:
    // Regular employees can ONLY view their own tickets
    if (user.role === "Employee" && String(ticket.requester_id) !== String(user.user_id)) {
      return res.status(403).json({ message: "Forbidden: You are not authorized to view this ticket." });
    }

    return res.status(200).json({ ticket });
  } catch (error) {
    return handleError(res, error);
  }
};


export const updateTicket = async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) {
    return res.status(401).json({ message: "Not authenticated" });
  }

  // Support /:id parameter, or id in body for legacy /update endpoint
  const idParam = req.params.id || req.body.ticket_id || req.body.id;
  if (!idParam || !/^\d+$/.test(String(idParam))) {
    return res.status(400).json({ message: "Invalid or missing ticket ID." });
  }

  const ticketId = Number(idParam);

  try {
    // Check if ticket exists
    const existingTicket = await ticketService.getTicketById(ticketId, user.role, false);
    if (!existingTicket) {
      return res.status(404).json({ message: "Ticket not found." });
    }

    const isStaffOrAdmin = ["System Admin", "Platform Admin", "Agent", "Department Lead"].includes(user.role);
    const isOwner = String(existingTicket.requester_id) === String(user.user_id);

    // If neither staff/admin nor ticket owner, forbidden
    if (!isStaffOrAdmin && !isOwner) {
      return res.status(403).json({ message: "Forbidden: You are not authorized to update this ticket." });
    }

    const {
      title,
      description,
      priority,
      status,
      department_id,
      ticket_department_id,
      category_id,
      ticket_category_id,
      request_type_id,
      ticket_request_type_id,
      assignee_id
    } = req.body;

    if (
      priority !== undefined &&
      !["Agent", "Department Lead"].includes(user.role)
    ) {
      return res.status(403).json({
        message: "Only agents and department leads can change ticket priority."
      });
    }

    const errors: string[] = [];
    const updateData: UpdateTicketDto = {};

    // Check Employee restrictions:
    // Employees can only update title, description, or cancel their ticket
    if (user.role === "Employee") {
      if (priority !== undefined || assignee_id !== undefined || department_id !== undefined || category_id !== undefined || request_type_id !== undefined) {
        return res.status(403).json({
          message: "Forbidden: Employees can only edit title, description, or cancel their own tickets."
        });
      }
      if (status !== undefined) {
        const norm = normalizeStatus(String(status));
        if (norm && !["Cancelled", "Closed", "Open"].includes(norm)) {
          return res.status(403).json({
            message: "Forbidden: Employees can only change ticket status to 'Cancelled', 'Closed', or 'Open'."
          });
        }
      }
    }

    // Validate title
    if (title !== undefined) {
      if (typeof title !== "string" || title.trim().length === 0) {
        errors.push("Title cannot be empty.");
      } else if (title.trim().length > 255) {
        errors.push("Title must be 255 characters or fewer.");
      } else {
        updateData.title = title.trim();
      }
    }

    // Validate description
    if (description !== undefined) {
      if (description !== null && typeof description !== "string") {
        errors.push("Description must be a string.");
      } else {
        updateData.description = description ? description.trim() : null;
      }
    }

    // Validate priority
    if (priority !== undefined && priority !== null) {
      const norm = normalizePriority(String(priority));
      if (!norm) {
        errors.push(`Priority must be one of: ${VALID_PRIORITIES.join(", ")}.`);
      } else {
        updateData.priority = norm;
      }
    }

    // Validate status
    if (status !== undefined && status !== null) {
      const norm = normalizeStatus(String(status));
      if (!norm) {
        errors.push(`Status must be one of: ${VALID_STATUSES.join(", ")}.`);
      } else {
        updateData.status = norm;
      }
    }

    if (req.body.extra_fields !== undefined) {
      updateData.extra_fields = typeof req.body.extra_fields === "object" && req.body.extra_fields !== null ? req.body.extra_fields : {};
    }
    if (req.body.step !== undefined && typeof req.body.step === "number") {
      updateData.step = req.body.step;
    }

    // Validate department_id
    const targetDeptId = department_id !== undefined ? department_id : ticket_department_id;
    if (targetDeptId !== undefined) {
      if (targetDeptId === null || String(targetDeptId).trim() === "") {
        updateData.department_id = null;
      } else if (!/^\d+$/.test(String(targetDeptId))) {
        errors.push("Department ID must be a valid integer.");
      } else {
        const deptIdNum = Number(targetDeptId);
        const exists = await ticketService.checkDepartmentExists(deptIdNum);
        if (!exists) {
          errors.push("Department does not exist.");
        } else {
          updateData.department_id = deptIdNum;
        }
      }
    }

    // Validate category_id
    const targetCatId = category_id !== undefined ? category_id : ticket_category_id;
    if (targetCatId !== undefined) {
      if (targetCatId === null || String(targetCatId).trim() === "") {
        updateData.category_id = null;
      } else if (!/^\d+$/.test(String(targetCatId))) {
        errors.push("Category ID must be a valid integer.");
      } else {
        const catIdNum = Number(targetCatId);
        const exists = await ticketService.checkCategoryExists(catIdNum);
        if (!exists) {
          errors.push("Category does not exist.");
        } else {
          updateData.category_id = catIdNum;
        }
      }
    }

    // Validate request_type_id
    const targetReqTypeId = request_type_id !== undefined ? request_type_id : ticket_request_type_id;
    if (targetReqTypeId !== undefined) {
      if (targetReqTypeId === null || String(targetReqTypeId).trim() === "") {
        updateData.request_type_id = null;
      } else if (!/^\d+$/.test(String(targetReqTypeId))) {
        errors.push("Request type ID must be a valid integer.");
      } else {
        const reqTypeIdNum = Number(targetReqTypeId);
        const exists = await ticketService.checkRequestTypeExists(reqTypeIdNum);
        if (!exists) {
          errors.push("Request type does not exist.");
        } else {
          updateData.request_type_id = reqTypeIdNum;
        }
      }
    }

    // Validate assignee_id
    if (assignee_id !== undefined) {
      if (assignee_id === null || String(assignee_id).trim() === "") {
        updateData.assignee_id = null;
      } else if (!/^\d+$/.test(String(assignee_id))) {
        errors.push("Assignee ID must be a valid user ID.");
      } else {
        const exists = await ticketService.checkUserExists(String(assignee_id).trim());
        if (!exists) {
          errors.push("Assignee user does not exist.");
        } else {
          updateData.assignee_id = String(assignee_id).trim();
        }
      }
    }

    if (errors.length > 0) {
      return res.status(400).json({ message: "Validation failed", errors });
    }

    const updatedTicket = await ticketService.updateTicket(ticketId, updateData, user);
    return res.status(200).json({ message: "Ticket updated successfully", ticket: updatedTicket });
  } catch (error) {
    return handleError(res, error);
  }
};

export const deleteTicket = async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) {
    return res.status(401).json({ message: "Not authenticated" });
  }

  const idParam = req.params.id || req.body.ticket_id || req.body.id;
  if (!idParam || !/^\d+$/.test(String(idParam))) {
    return res.status(400).json({ message: "Invalid or missing ticket ID." });
  }

  const ticketId = Number(idParam);

  try {
    const existingTicket = await ticketService.getTicketById(ticketId, user.role, false);
    if (!existingTicket) {
      return res.status(404).json({ message: "Ticket not found." });
    }

    const isAdmin = ["System Admin", "Platform Admin"].includes(user.role);
    const isOwner = String(existingTicket.requester_id) === String(user.user_id);

    // Only Admin or the Ticket Owner can delete
    if (!isAdmin && !isOwner) {
      return res.status(403).json({ message: "Forbidden: You are not authorized to delete this ticket." });
    }

    // Permanent deletion is only allowed for Admins via query param permanent=true
    const permanent = isAdmin && req.query.permanent === "true";
    const soft = !permanent;

    const success = await ticketService.deleteTicket(ticketId, soft);
    if (!success) {
      return res.status(404).json({ message: "Ticket could not be deleted." });
    }

    return res.status(200).json({
      message: soft ? "Ticket soft-deleted successfully" : "Ticket permanently deleted successfully"
    });
  } catch (error) {
    return handleError(res, error);
  }
};

export const assignTicket = async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) {
    return res.status(401).json({ message: "Not authenticated" });
  }

  const idParam = req.params.id || req.body.ticket_id || req.body.id;
  if (!idParam || !/^\d+$/.test(String(idParam).trim())) {
    return res.status(400).json({ message: "Invalid or missing ticket ID. Must be an integer." });
  }

  const ticketId = Number(String(idParam).trim());
  const { assignee_id } = req.body;

  if (assignee_id !== undefined && assignee_id !== null && String(assignee_id).trim() !== "") {
    if (!/^\d+$/.test(String(assignee_id).trim())) {
      return res.status(400).json({ message: "Assignee ID must be a valid user ID." });
    }
  }

  try {
    const result = await ticketService.assignTicket(
      ticketId,
      user,
      assignee_id !== undefined && assignee_id !== null && String(assignee_id).trim() !== ""
        ? String(assignee_id).trim()
        : null
    );

    if (!result.success) {
      return res.status(result.statusCode).json({ message: result.message });
    }

    return res.status(result.statusCode).json({
      message: result.message,
      ticket: result.ticket
    });
  } catch (error) {
    return handleError(res, error);
  }
};

// POST /api/tickets/:ticket_id/comments
export const addComment = async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) {
    return res.status(401).json({ message: "Not authenticated" });
  }

  const ticketIdParam = req.params.ticket_id || req.params.id;
  if (!ticketIdParam || !/^\d+$/.test(String(ticketIdParam).trim())) {
    return res.status(400).json({ message: "Invalid ticket ID. Must be an integer." });
  }

  const ticketId = Number(String(ticketIdParam).trim());
  const { body, comment, is_internal, internal_note } = req.body;
  const commentText = body !== undefined ? body : comment;

  if (!commentText || typeof commentText !== "string" || commentText.trim().length === 0) {
    return res.status(400).json({ message: "Comment body is required and cannot be empty." });
  }

  const flagInternal = Boolean(is_internal ?? internal_note ?? false);

  try {
    const result = await ticketService.addComment(ticketId, user, commentText, flagInternal);
    if (!result.success) {
      return res.status(result.statusCode).json({ message: result.message });
    }
    return res.status(result.statusCode).json({
      message: result.message,
      comment: result.comment
    });
  } catch (error) {
    return handleError(res, error);
  }
};

// GET /api/tickets/:ticket_id/comments
export const getComments = async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) {
    return res.status(401).json({ message: "Not authenticated" });
  }

  const ticketIdParam = req.params.ticket_id || req.params.id;
  if (!ticketIdParam || !/^\d+$/.test(String(ticketIdParam).trim())) {
    return res.status(400).json({ message: "Invalid ticket ID. Must be an integer." });
  }

  const ticketId = Number(String(ticketIdParam).trim());

  try {
    const result = await ticketService.getTicketComments(ticketId, user);
    if (!result.success) {
      return res.status(result.statusCode).json({ message: result.message });
    }
    return res.status(result.statusCode).json({
      comments: result.comments
    });
  } catch (error) {
    return handleError(res, error);
  }
};

export const getTicketEvents = async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) {
    return res.status(401).json({ message: "Not authenticated" });
  }
  if (user.role === "Employee") {
    return res.status(403).json({ message: "Ticket events are only available to support staff." });
  }

  const ticketId = parsePositiveInteger(req.params.ticket_id);
  if (!ticketId) {
    return res.status(400).json({ message: "Invalid ticket ID." });
  }

  try {
    const ticket = await ticketService.getTicketById(ticketId, user.role, false);
    if (!ticket) {
      return res.status(404).json({ message: "Ticket not found." });
    }
    const events = await ticketService.getTicketEvents(ticketId);
    return res.status(200).json({ events });
  } catch (error) {
    return handleError(res, error);
  }
};

// PATCH /api/comments/:id
export const editComment = async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) {
    return res.status(401).json({ message: "Not authenticated" });
  }

  const commentIdParam = req.params.id || req.params.comment_id;
  if (!commentIdParam || !/^\d+$/.test(String(commentIdParam).trim())) {
    return res.status(400).json({ message: "Invalid comment ID. Must be an integer." });
  }

  const commentId = Number(String(commentIdParam).trim());
  const { body, comment } = req.body;
  const commentText = body !== undefined ? body : comment;

  if (!commentText || typeof commentText !== "string" || commentText.trim().length === 0) {
    return res.status(400).json({ message: "Comment body is required and cannot be empty." });
  }

  try {
    const result = await ticketService.updateComment(commentId, user, commentText);
    if (!result.success) {
      return res.status(result.statusCode).json({ message: result.message });
    }
    return res.status(result.statusCode).json({
      message: result.message,
      comment: result.comment
    });
  } catch (error) {
    return handleError(res, error);
  }
};

// DELETE /api/comments/:id
export const deleteComment = async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) {
    return res.status(401).json({ message: "Not authenticated" });
  }

  const commentIdParam = req.params.id || req.params.comment_id;
  if (!commentIdParam || !/^\d+$/.test(String(commentIdParam).trim())) {
    return res.status(400).json({ message: "Invalid comment ID. Must be an integer." });
  }

  const commentId = Number(String(commentIdParam).trim());

  try {
    const result = await ticketService.deleteComment(commentId, user);
    if (!result.success) {
      return res.status(result.statusCode).json({ message: result.message });
    }
    return res.status(result.statusCode).json({
      message: result.message
    });
  } catch (error) {
    return handleError(res, error);
  }
};

// POST /api/tickets/:ticket_id/feedback
export const submitFeedback = async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) {
    return res.status(401).json({ message: "Not authenticated" });
  }

  const ticketIdParam = req.params.ticket_id || req.params.id;
  if (!ticketIdParam || !/^\d+$/.test(String(ticketIdParam).trim())) {
    return res.status(400).json({ message: "Invalid ticket ID. Must be an integer." });
  }

  const ticketId = Number(String(ticketIdParam).trim());
  const { rating, comment, feedback } = req.body;

  if (rating === undefined || rating === null) {
    return res.status(400).json({ message: "Rating is required." });
  }

  const ratingNum = Number(rating);
  if (!Number.isInteger(ratingNum) || ratingNum < 1 || ratingNum > 5) {
    return res.status(400).json({ message: "Rating must be an integer between 1 and 5." });
  }

  const feedbackComment = comment !== undefined ? comment : feedback;
  if (typeof feedbackComment !== "string" || feedbackComment.trim().length === 0) {
    return res.status(400).json({ message: "Feedback message is required." });
  }
  if (feedbackComment.trim().length > 5000) {
    return res.status(400).json({ message: "Feedback message cannot exceed 5000 characters." });
  }

  try {
    const result = await ticketService.submitTicketFeedback(ticketId, user, ratingNum, feedbackComment.trim());
    if (!result.success) {
      return res.status(result.statusCode).json({ message: result.message });
    }
    return res.status(result.statusCode).json({
      message: result.message,
      feedback: result.feedback
    });
  } catch (error) {
    return handleError(res, error);
  }
};

// GET /api/tickets/:ticket_id/feedback
export const getFeedback = async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) {
    return res.status(401).json({ message: "Not authenticated" });
  }

  const ticketIdParam = req.params.ticket_id || req.params.id;
  if (!ticketIdParam || !/^\d+$/.test(String(ticketIdParam).trim())) {
    return res.status(400).json({ message: "Invalid ticket ID. Must be an integer." });
  }

  const ticketId = Number(String(ticketIdParam).trim());

  try {
    const result = await ticketService.getTicketFeedback(ticketId);
    return res.status(result.statusCode).json({
      feedback: result.feedback
    });
  } catch (error) {
    return handleError(res, error);
  }
};

// PATCH /api/tickets/:id/status
export const updateStatus = async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) {
    return res.status(401).json({ message: "Not authenticated" });
  }

  const ticketIdParam = req.params.id || req.params.ticket_id;
  if (!ticketIdParam || !/^\d+$/.test(String(ticketIdParam).trim())) {
    return res.status(400).json({ message: "Invalid ticket ID. Must be an integer." });
  }

  const ticketId = Number(String(ticketIdParam).trim());
  const { status } = req.body;

  if (!status) {
    return res.status(400).json({ message: "Status is required." });
  }

  const normalized = normalizeStatus(String(status));
  if (!normalized) {
    return res.status(400).json({
      message: `Invalid status. Must be one of: ${VALID_STATUSES.join(", ")}.`
    });
  }

  try {
    const result = await ticketService.updateTicketStatus(ticketId, normalized, user);
    if (!result.success) {
      return res.status(result.statusCode).json({ message: result.message });
    }
    return res.status(result.statusCode).json({
      message: result.message,
      ticket: result.ticket
    });
  } catch (error) {
    return handleError(res, error);
  }
};

// PATCH /api/tickets/:id/approve
export const approveTicket = async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) {
    return res.status(401).json({ message: "Not authenticated" });
  }

  const ticketIdParam = req.params.id || req.params.ticket_id;
  if (!ticketIdParam || !/^\d+$/.test(String(ticketIdParam).trim())) {
    return res.status(400).json({ message: "Invalid ticket ID. Must be an integer." });
  }

  const ticketId = Number(String(ticketIdParam).trim());
  const { note } = req.body;

  try {
    const result = await ticketService.approveTicket(ticketId, user, note);
    if (!result.success) {
      return res.status(result.statusCode).json({ message: result.message });
    }
    return res.status(result.statusCode).json({
      message: result.message,
      ticket: result.ticket
    });
  } catch (error) {
    return handleError(res, error);
  }
};

// PATCH /api/tickets/:id/reject
export const rejectTicket = async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) {
    return res.status(401).json({ message: "Not authenticated" });
  }

  const ticketIdParam = req.params.id || req.params.ticket_id;
  if (!ticketIdParam || !/^\d+$/.test(String(ticketIdParam).trim())) {
    return res.status(400).json({ message: "Invalid ticket ID. Must be an integer." });
  }

  const ticketId = Number(String(ticketIdParam).trim());
  const { reason } = req.body;

  try {
    const result = await ticketService.rejectTicket(ticketId, user, reason);
    if (!result.success) {
      return res.status(result.statusCode).json({ message: result.message });
    }
    return res.status(result.statusCode).json({
      message: result.message,
      ticket: result.ticket
    });
  } catch (error) {
    return handleError(res, error);
  }
};

// GET /api/tickets/agents
export const getAgents = async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) {
    return res.status(401).json({ message: "Not authenticated" });
  }

  if (!["Agent", "Department Lead", "System Admin", "Platform Admin"].includes(user.role)) {
    return res.status(403).json({ message: "Forbidden: Support staff access required." });
  }

  const hasDepartmentParam = req.query.department_id !== undefined;
  const requestedDepartmentId = hasDepartmentParam
    ? parsePositiveInteger(req.query.department_id)
    : null;
  if (hasDepartmentParam && requestedDepartmentId === null) {
    return res.status(400).json({ message: "department_id must be a positive integer." });
  }

  let departmentId = requestedDepartmentId;
  if (user.role === "Agent" || user.role === "Department Lead") {
    const userDepartmentId = parsePositiveInteger(user.department_id);
    if (userDepartmentId === null) {
      return res.status(403).json({ message: "Your account is not assigned to a department." });
    }
    if (requestedDepartmentId !== null && requestedDepartmentId !== userDepartmentId) {
      return res.status(403).json({ message: "You can only view agents in your department." });
    }
    departmentId = userDepartmentId;
  }

  try {
    const agents = await ticketService.getAvailableAgents(departmentId);
    return res.status(200).json({ agents });
  } catch (error) {
    return handleError(res, error);
  }
};

// GET /api/tickets/department-stats
export const getDepartmentStats = async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) {
    return res.status(401).json({ message: "Not authenticated" });
  }

  if (!["Department Lead", "System Admin", "Platform Admin"].includes(user.role)) {
    return res.status(403).json({ message: "Forbidden: Department Lead or Admin role required." });
  }

  const requestedDept = parsePositiveInteger(req.query.department_id);
  const userDept = parsePositiveInteger(user.department_id);
  const targetDeptId = user.role === "Department Lead" ? userDept : (requestedDept ?? userDept);

  if (targetDeptId === null) {
    return res.status(400).json({ message: "Department ID is required." });
  }

  const days = parsePositiveInteger(req.query.days) ?? 30;

  try {
    const stats = await ticketService.getDepartmentLeadStats(targetDeptId, days);
    return res.status(200).json(stats);
  } catch (error) {
    return handleError(res, error);
  }
};

