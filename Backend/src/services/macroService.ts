import { pool } from "../config/database";
import { User } from "../types/user.types";

export type MacroStatusAction = "none" | "open" | "waiting_on_employee" | "resolved";
export type MacroScope = "me" | "department" | "all";

export const VALID_MACRO_STATUSES: MacroStatusAction[] = [
  "none",
  "open",
  "waiting_on_employee",
  "resolved",
];

export const VALID_MACRO_SCOPES: MacroScope[] = ["me", "department", "all"];

export interface MacroRecord {
  macro_id: number;
  title: string;
  body: string;
  status: MacroStatusAction;
  scope: MacroScope;
  department_id: number | null;
  department_name?: string | null;
  created_by: string | null;
  created_by_name?: string | null;
  last_edited_by: string | null;
  last_edited_by_name?: string | null;
  uses: number;
  active: boolean;
  created_at: Date;
  updated_at: Date;
}

const MACRO_SELECT = `
  SELECT
    m.macro_id,
    m.title,
    m.body,
    m.status,
    m.scope,
    m.department_id,
    d.department_name,
    m.created_by,
    TRIM(CONCAT(cu.name, ' ', cu.surname)) AS created_by_name,
    m.last_edited_by,
    TRIM(CONCAT(eu.name, ' ', eu.surname)) AS last_edited_by_name,
    m.uses,
    m.active,
    m.created_at,
    m.updated_at
  FROM macro m
  LEFT JOIN department d ON m.department_id = d.department_id
  LEFT JOIN users cu ON m.created_by = cu.user_id
  LEFT JOIN users eu ON m.last_edited_by = eu.user_id
`;

export const getMacrosForUser = async (
  user: User,
  filters: { active?: boolean; search?: string } = {}
): Promise<MacroRecord[]> => {
  const conditions: string[] = [];
  const params: any[] = [];
  let idx = 1;

  const isAdmin = ["System Admin", "Platform Admin"].includes(user.role);
  if (!isAdmin) {
    if (user.department_id !== null && user.department_id !== undefined) {
      conditions.push(
        `(m.scope = 'all' OR (m.scope = 'department' AND m.department_id = $${idx++}) OR (m.scope = 'me' AND m.created_by = $${idx++}))`
      );
      params.push(user.department_id, user.user_id);
    } else {
      conditions.push(`(m.scope = 'all' OR (m.scope = 'me' AND m.created_by = $${idx++}))`);
      params.push(user.user_id);
    }
  }

  if (filters.active !== undefined) {
    conditions.push(`m.active = $${idx++}`);
    params.push(filters.active);
  }

  if (filters.search && filters.search.trim().length > 0) {
    conditions.push(`(m.title ILIKE '%' || $${idx} || '%' OR m.body ILIKE '%' || $${idx} || '%')`);
    params.push(filters.search.trim());
    idx++;
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const result = await pool.query(
    `${MACRO_SELECT}
     ${whereClause}
     ORDER BY m.updated_at DESC, m.macro_id DESC`,
    params
  );

  return result.rows;
};

export const getMacroById = async (macroId: number): Promise<MacroRecord | null> => {
  const result = await pool.query(
    `${MACRO_SELECT}
     WHERE m.macro_id = $1`,
    [macroId]
  );
  return result.rows[0] || null;
};

export const createMacro = async (
  user: User,
  input: {
    title: string;
    body: string;
    status?: MacroStatusAction;
    scope?: MacroScope;
    department_id?: number | null;
    active?: boolean;
  }
): Promise<MacroRecord> => {
  const deptId = input.department_id !== undefined ? input.department_id : (user.department_id ?? null);
  const res = await pool.query(
    `INSERT INTO macro (
       title, body, status, scope, department_id, created_by, last_edited_by, active, created_at, updated_at
     )
     VALUES ($1, $2, $3, $4, $5, $6, $6, $7, NOW(), NOW())
     RETURNING macro_id`,
    [
      input.title,
      input.body,
      input.status || "none",
      input.scope || "department",
      deptId,
      user.user_id,
      input.active ?? true,
    ]
  );
  return (await getMacroById(res.rows[0].macro_id))!;
};

export const updateMacro = async (
  macroId: number,
  user: User,
  updates: {
    title?: string;
    body?: string;
    status?: MacroStatusAction;
    scope?: MacroScope;
    active?: boolean;
  }
): Promise<MacroRecord | null> => {
  const fields: string[] = [];
  const values: any[] = [];
  let idx = 1;

  if (updates.title !== undefined) {
    fields.push(`title = $${idx++}`);
    values.push(updates.title);
  }
  if (updates.body !== undefined) {
    fields.push(`body = $${idx++}`);
    values.push(updates.body);
  }
  if (updates.status !== undefined) {
    fields.push(`status = $${idx++}`);
    values.push(updates.status);
  }
  if (updates.scope !== undefined) {
    fields.push(`scope = $${idx++}`);
    values.push(updates.scope);
  }
  if (updates.active !== undefined) {
    fields.push(`active = $${idx++}`);
    values.push(updates.active);
  }

  fields.push(`last_edited_by = $${idx++}`);
  values.push(user.user_id);
  fields.push(`updated_at = NOW()`);
  values.push(macroId);

  const res = await pool.query(
    `UPDATE macro
     SET ${fields.join(", ")}
     WHERE macro_id = $${idx}
     RETURNING macro_id`,
    values
  );

  if (res.rowCount === 0) return null;
  return getMacroById(macroId);
};

export const incrementMacroUses = async (macroId: number): Promise<MacroRecord | null> => {
  const res = await pool.query(
    `UPDATE macro
     SET uses = uses + 1
     WHERE macro_id = $1
     RETURNING macro_id`,
    [macroId]
  );
  if (res.rowCount === 0) return null;
  return getMacroById(macroId);
};

export const deleteMacro = async (macroId: number): Promise<boolean> => {
  const res = await pool.query("DELETE FROM macro WHERE macro_id = $1", [macroId]);
  return (res.rowCount ?? 0) > 0;
};
