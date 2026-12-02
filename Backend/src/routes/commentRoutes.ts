import { Router } from "express";
import { editComment, deleteComment } from "../controllers/ticketsController";
import { requireAuth } from "../middleware/authMiddlware";
import { requireCommentDepartmentAccess } from "../middleware/ticketDepartmentAccessMiddleware";

const router = Router();

router.use(requireAuth);

// PATCH /api/comments/:id
router.patch("/:id", requireCommentDepartmentAccess, editComment);

// DELETE /api/comments/:id
router.delete("/:id", requireCommentDepartmentAccess, deleteComment);

export default router;

