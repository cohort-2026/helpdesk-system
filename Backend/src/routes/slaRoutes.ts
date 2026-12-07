import { Router } from "express";
import { getSlaPolicies, updateSlaPolicies } from "../controllers/slaController";
import { requireAuth, requireRole } from "../middleware/authMiddlware";

const router = Router();

router.use(requireAuth, requireRole("System Admin"));
router.get("/", getSlaPolicies);
router.put("/", updateSlaPolicies);

export default router;
