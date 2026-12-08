import { Request, Response } from "express";
import * as macroService from "../services/macroService";
import {
  MacroScope,
  MacroStatusAction,
  VALID_MACRO_SCOPES,
  VALID_MACRO_STATUSES,
} from "../services/macroService";

const STAFF_ROLES = ["Agent", "Department Lead", "System Admin", "Platform Admin"];
const MANAGE_ROLES = ["Department Lead", "System Admin", "Platform Admin"];

function canAccessMacro(user: Express.Request["user"], macro: macroService.MacroRecord): boolean {
  if (!user) return false;
  if (["System Admin", "Platform Admin"].includes(user.role)) return true;
  if (macro.scope === "all") return true;
  if (macro.scope === "department") {
    return (
      user.department_id !== null &&
      user.department_id !== undefined &&
      Number(macro.department_id) === Number(user.department_id)
    );
  }
  return String(macro.created_by) === String(user.user_id);
}

function canEditMacro(user: Express.Request["user"], macro: macroService.MacroRecord): boolean {
  if (!user) return false;
  if (["System Admin", "Platform Admin"].includes(user.role)) return true;
  if (user.role === "Department Lead") {
    return (
      String(macro.created_by) === String(user.user_id) ||
      (user.department_id !== null &&
        user.department_id !== undefined &&
        Number(macro.department_id) === Number(user.department_id))
    );
  }
  return String(macro.created_by) === String(user.user_id);
}

export const listMacros = async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) return res.status(401).json({ message: "Not authenticated" });
  if (!STAFF_ROLES.includes(user.role)) {
    return res.status(403).json({ message: "Forbidden: Staff role required." });
  }

  const activeParam = req.query.active as string | undefined;
  const search = req.query.search as string | undefined;

  let active: boolean | undefined;
  if (activeParam === "true") active = true;
  if (activeParam === "false") active = false;

  try {
    const macros = await macroService.getMacrosForUser(user, { active, search });
    return res.status(200).json({ macros });
  } catch (error: any) {
    console.error("List macros error:", error);
    return res.status(500).json({ message: "Failed to fetch macros", error: error.message });
  }
};

export const getMacro = async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) return res.status(401).json({ message: "Not authenticated" });
  if (!STAFF_ROLES.includes(user.role)) {
    return res.status(403).json({ message: "Forbidden" });
  }

  const macroId = Number(req.params.id);
  if (!Number.isSafeInteger(macroId) || macroId <= 0) {
    return res.status(400).json({ message: "Invalid macro ID." });
  }

  try {
    const macro = await macroService.getMacroById(macroId);
    if (!macro || !canAccessMacro(user, macro)) {
      return res.status(404).json({ message: "Macro not found." });
    }
    return res.status(200).json({ macro });
  } catch (error: any) {
    console.error("Get macro error:", error);
    return res.status(500).json({ message: "Failed to fetch macro", error: error.message });
  }
};

export const createMacro = async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) return res.status(401).json({ message: "Not authenticated" });
  if (!STAFF_ROLES.includes(user.role)) {
    return res.status(403).json({ message: "Forbidden: Staff role required." });
  }

  const { title, body, status = "none", scope = "department", department_id, active = true } = req.body;

  const errors: string[] = [];
  if (!title || typeof title !== "string" || !title.trim()) {
    errors.push("Title is required.");
  } else if (title.trim().length > 255) {
    errors.push("Title must be 255 characters or fewer.");
  }
  if (!body || typeof body !== "string" || !body.trim()) {
    errors.push("Reply body is required.");
  }
  if (!VALID_MACRO_STATUSES.includes(status as MacroStatusAction)) {
    errors.push(`Status must be one of: ${VALID_MACRO_STATUSES.join(", ")}.`);
  }
  if (!VALID_MACRO_SCOPES.includes(scope as MacroScope)) {
    errors.push(`Scope must be one of: ${VALID_MACRO_SCOPES.join(", ")}.`);
  }
  if (user.role === "Agent" && scope !== "me" && !MANAGE_ROLES.includes(user.role)) {
    errors.push("Agents can only create personal ('me') macros.");
  }

  if (errors.length > 0) {
    return res.status(400).json({ message: "Validation failed", errors });
  }

  try {
    const macro = await macroService.createMacro(user, {
      title: title.trim(),
      body,
      status: status as MacroStatusAction,
      scope: scope as MacroScope,
      department_id: department_id !== undefined ? Number(department_id) : undefined,
      active: Boolean(active),
    });
    return res.status(201).json({ message: "Macro created successfully", macro });
  } catch (error: any) {
    console.error("Create macro error:", error);
    return res.status(500).json({ message: "Failed to create macro", error: error.message });
  }
};

export const updateMacro = async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) return res.status(401).json({ message: "Not authenticated" });
  if (!STAFF_ROLES.includes(user.role)) {
    return res.status(403).json({ message: "Forbidden" });
  }

  const macroId = Number(req.params.id);
  if (!Number.isSafeInteger(macroId) || macroId <= 0) {
    return res.status(400).json({ message: "Invalid macro ID." });
  }

  try {
    const existing = await macroService.getMacroById(macroId);
    if (!existing || !canAccessMacro(user, existing)) {
      return res.status(404).json({ message: "Macro not found." });
    }
    if (!canEditMacro(user, existing)) {
      return res.status(403).json({ message: "Forbidden: You cannot edit this macro." });
    }

    const { title, body, status, scope, active } = req.body;
    const updates: Parameters<typeof macroService.updateMacro>[2] = {};
    const errors: string[] = [];

    if (title !== undefined) {
      if (typeof title !== "string" || !title.trim()) {
        errors.push("Title cannot be empty.");
      } else if (title.trim().length > 255) {
        errors.push("Title must be 255 characters or fewer.");
      } else {
        updates.title = title.trim();
      }
    }
    if (body !== undefined) {
      if (typeof body !== "string" || !body.trim()) {
        errors.push("Reply body cannot be empty.");
      } else {
        updates.body = body;
      }
    }
    if (status !== undefined) {
      if (!VALID_MACRO_STATUSES.includes(status as MacroStatusAction)) {
        errors.push(`Status must be one of: ${VALID_MACRO_STATUSES.join(", ")}.`);
      } else {
        updates.status = status as MacroStatusAction;
      }
    }
    if (scope !== undefined) {
      if (!VALID_MACRO_SCOPES.includes(scope as MacroScope)) {
        errors.push(`Scope must be one of: ${VALID_MACRO_SCOPES.join(", ")}.`);
      } else {
        updates.scope = scope as MacroScope;
      }
    }
    if (active !== undefined) {
      updates.active = Boolean(active);
    }

    if (errors.length > 0) {
      return res.status(400).json({ message: "Validation failed", errors });
    }

    const updated = await macroService.updateMacro(macroId, user, updates);
    return res.status(200).json({ message: "Macro updated successfully", macro: updated });
  } catch (error: any) {
    console.error("Update macro error:", error);
    return res.status(500).json({ message: "Failed to update macro", error: error.message });
  }
};

export const useMacro = async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) return res.status(401).json({ message: "Not authenticated" });
  if (!STAFF_ROLES.includes(user.role)) {
    return res.status(403).json({ message: "Forbidden" });
  }

  const macroId = Number(req.params.id);
  if (!Number.isSafeInteger(macroId) || macroId <= 0) {
    return res.status(400).json({ message: "Invalid macro ID." });
  }

  try {
    const existing = await macroService.getMacroById(macroId);
    if (!existing || !canAccessMacro(user, existing)) {
      return res.status(404).json({ message: "Macro not found." });
    }
    const updated = await macroService.incrementMacroUses(macroId);
    return res.status(200).json({ macro: updated });
  } catch (error: any) {
    console.error("Use macro error:", error);
    return res.status(500).json({ message: "Failed to record macro usage", error: error.message });
  }
};

export const removeMacro = async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) return res.status(401).json({ message: "Not authenticated" });
  if (!STAFF_ROLES.includes(user.role)) {
    return res.status(403).json({ message: "Forbidden" });
  }

  const macroId = Number(req.params.id);
  if (!Number.isSafeInteger(macroId) || macroId <= 0) {
    return res.status(400).json({ message: "Invalid macro ID." });
  }

  try {
    const existing = await macroService.getMacroById(macroId);
    if (!existing || !canAccessMacro(user, existing)) {
      return res.status(404).json({ message: "Macro not found." });
    }
    if (!canEditMacro(user, existing)) {
      return res.status(403).json({ message: "Forbidden: You cannot delete this macro." });
    }

    await macroService.deleteMacro(macroId);
    return res.status(200).json({ message: "Macro deleted successfully." });
  } catch (error: any) {
    console.error("Delete macro error:", error);
    return res.status(500).json({ message: "Failed to delete macro", error: error.message });
  }
};
