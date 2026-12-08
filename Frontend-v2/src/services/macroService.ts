import axios from "axios";
import { API_URL } from "#lib/apiConfig";

const API = `${API_URL}/api/macros`;

export type MacroStatusAction = "none" | "open" | "waiting_on_employee" | "resolved";
export type MacroScope = "me" | "department" | "all";

export interface Macro {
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
  created_at: string;
  updated_at: string;
}

export interface MacroPayload {
  title: string;
  body: string;
  status: MacroStatusAction;
  scope: MacroScope;
  department_id?: number | null;
  active?: boolean;
}

const errorMessage = (error: unknown) => {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { message?: string; errors?: string[] } | undefined;
    if (data?.errors && data.errors.length > 0) return data.errors.join(" ");
    return data?.message || error.message;
  }
  return error instanceof Error ? error.message : "Macro request failed.";
};

export const fetchMacros = async (params?: {
  active?: boolean;
  search?: string;
}): Promise<Macro[]> => {
  try {
    const res = await axios.get<{ macros: Macro[] }>(API, {
      params,
      withCredentials: true,
    });
    return res.data.macros || [];
  } catch (error) {
    throw new Error(errorMessage(error));
  }
};

export const createMacro = async (payload: MacroPayload): Promise<Macro> => {
  try {
    const res = await axios.post<{ macro: Macro }>(API, payload, {
      withCredentials: true,
    });
    return res.data.macro;
  } catch (error) {
    throw new Error(errorMessage(error));
  }
};

export const updateMacro = async (
  id: number,
  payload: Partial<MacroPayload>
): Promise<Macro> => {
  try {
    const res = await axios.put<{ macro: Macro }>(`${API}/${id}`, payload, {
      withCredentials: true,
    });
    return res.data.macro;
  } catch (error) {
    throw new Error(errorMessage(error));
  }
};

export const incrementMacroUses = async (id: number): Promise<Macro> => {
  try {
    const res = await axios.post<{ macro: Macro }>(
      `${API}/${id}/use`,
      {},
      { withCredentials: true }
    );
    return res.data.macro;
  } catch (error) {
    throw new Error(errorMessage(error));
  }
};
