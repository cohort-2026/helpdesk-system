import { NextFunction, Request, Response } from "express";
import { query } from "../config/database";

export const requireTicketDepartmentAccess = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  const user = req.user;
  if (!user || !["Agent", "Department Lead"].includes(user.role)) {
    return next();
  }

  const rawTicketId = req.params.ticket_id || req.params.id;
  const ticketId = Number(rawTicketId);
  if (!rawTicketId || !Number.isSafeInteger(ticketId) || ticketId <= 0) {
    return next();
  }

  if (user.department_id === null || user.department_id === undefined) {
    return res.status(403).json({ message: "Your account is not assigned to a department." });
  }

  try {
    const result = await query(
      `SELECT ticket_department_id
       FROM ticket
       WHERE ticket_id = $1 AND deleted_at IS NULL`,
      [ticketId]
    );

    if (
      result.rows.length === 0 ||
      result.rows[0].ticket_department_id === null ||
      Number(result.rows[0].ticket_department_id) !== Number(user.department_id)
    ) {
      return res.status(404).json({ message: "Ticket not found." });
    }

    return next();
  } catch (error) {
    return next(error);
  }
};

export const requireCommentDepartmentAccess = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  const user = req.user;
  if (!user || !["Agent", "Department Lead"].includes(user.role)) {
    return next();
  }

  const rawCommentId = req.params.id;
  const commentId = Number(rawCommentId);
  if (!rawCommentId || !Number.isSafeInteger(commentId) || commentId <= 0) {
    return next();
  }

  if (user.department_id === null || user.department_id === undefined) {
    return res.status(403).json({ message: "Your account is not assigned to a department." });
  }

  try {
    const result = await query(
      `SELECT t.ticket_department_id
       FROM comment c
       JOIN ticket t ON t.ticket_id = c.ticket_id
       WHERE c.comment_id = $1 AND t.deleted_at IS NULL`,
      [commentId]
    );

    if (
      result.rows.length === 0 ||
      result.rows[0].ticket_department_id === null ||
      Number(result.rows[0].ticket_department_id) !== Number(user.department_id)
    ) {
      return res.status(404).json({ message: "Comment not found." });
    }

    return next();
  } catch (error) {
    return next(error);
  }
};
