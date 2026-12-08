import axios from "axios";
import { API_URL } from "#lib/apiConfig";

const api = axios.create({
  baseURL: `${API_URL}/api/sla-policies`,
  withCredentials: true,
});

export type SlaPriority = "Urgent" | "High" | "Medium" | "Low";

export interface SlaPolicy {
  priority: SlaPriority;
  firstResponseMinutes: number;
  resolutionMinutes: number;
}

export interface SlaConfiguration {
  policies: SlaPolicy[];
  dueSoonPercent: number;
}

export const fetchSlaConfiguration = async (): Promise<SlaConfiguration> => {
  const response = await api.get<SlaConfiguration>("/");
  return response.data;
};

export const saveSlaConfiguration = async (
  configuration: SlaConfiguration,
): Promise<SlaConfiguration> => {
  const response = await api.put<SlaConfiguration>("/", configuration);
  return response.data;
};
