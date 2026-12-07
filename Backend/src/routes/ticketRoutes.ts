import { Router } from "express";
import {
  createTicket,
  fetchTickets,
  getTicketById,
  updateTicket,
  deleteTicket,
  assignTicket,
  addComment,
  getComments,
  getTicketEvents,
  editComment,
  deleteComment,
  submitFeedback,
  getFeedback,
  updateStatus,
  approveTicket,
  rejectTicket,
  getAgents,
  getDepartmentStats,
  rerouteTicket
} from "../controllers/ticketsController";
import { requireAuth } from "../middleware/authMiddlware";
import { requireTicketDepartmentAccess } from "../middleware/ticketDepartmentAccessMiddleware";

const router = Router();

// All ticket routes require authentication
router.use(requireAuth);

// List available agents for reassignment (must be declared before /:id)
router.get("/agents", getAgents);

// Department Lead dashboard stats & analytics (must be declared before /:id)
router.get("/department-stats", getDepartmentStats);

// Create a new ticket
router.post("/create", createTicket);

// Retrieve list of tickets with filtering & pagination
router.get("/", fetchTickets);

// Reroute a ticket to a new department and category
router.patch("/:id/reroute", requireTicketDepartmentAccess, rerouteTicket);

// Assign (or self-assign / claim / reassign) ticket
router.put("/:id/assign", requireTicketDepartmentAccess, assignTicket);
router.patch("/:id/assign", requireTicketDepartmentAccess, assignTicket);
router.put("/:id/reassign", requireTicketDepartmentAccess, assignTicket);
router.patch("/:id/reassign", requireTicketDepartmentAccess, assignTicket);

// Agent / Admin Status Actions
router.patch("/:id/status", requireTicketDepartmentAccess, updateStatus);
router.put("/:id/status", requireTicketDepartmentAccess, updateStatus);

// Lead Administrative Actions: Approve / Reject
router.patch("/:id/approve", requireTicketDepartmentAccess, approveTicket);
router.post("/:id/approve", requireTicketDepartmentAccess, approveTicket);
router.patch("/:id/reject", requireTicketDepartmentAccess, rejectTicket);
router.post("/:id/reject", requireTicketDepartmentAccess, rejectTicket);

// Comments endpoints
router.post("/:ticket_id/comments", requireTicketDepartmentAccess, addComment);
router.get("/:ticket_id/comments", requireTicketDepartmentAccess, getComments);
router.get("/:ticket_id/events", requireTicketDepartmentAccess, getTicketEvents);
router.patch("/:ticket_id/comments/:id", requireTicketDepartmentAccess, editComment);
router.delete("/:ticket_id/comments/:id", requireTicketDepartmentAccess, deleteComment);

// Feedback endpoints
router.post("/:ticket_id/feedback", requireTicketDepartmentAccess, submitFeedback);
router.get("/:ticket_id/feedback", requireTicketDepartmentAccess, getFeedback);

// Retrieve details of a specific ticket
router.get("/:id", requireTicketDepartmentAccess, getTicketById);

// Update ticket details or status
router.put("/update/:id", requireTicketDepartmentAccess, updateTicket);
router.patch("/update/:id", requireTicketDepartmentAccess, updateTicket);

// Delete or soft-delete a ticket
router.delete("/delete/:id", requireTicketDepartmentAccess, deleteTicket);
router.delete("/:id", requireTicketDepartmentAccess, deleteTicket);

export default router;