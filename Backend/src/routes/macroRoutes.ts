import { Router } from "express";
import {
  listMacros,
  getMacro,
  createMacro,
  updateMacro,
  useMacro,
  removeMacro,
} from "../controllers/macroController";
import { requireAuth } from "../middleware/authMiddlware";

const router = Router();

router.use(requireAuth);

router.get("/", listMacros);
router.get("/:id", getMacro);
router.post("/", createMacro);
router.put("/:id", updateMacro);
router.patch("/:id", updateMacro);
router.post("/:id/use", useMacro);
router.delete("/:id", removeMacro);

export default router;
