import { Request, Response } from "express";
import * as slaService from "../services/slaService";

const PRIORITIES = ["Urgent", "High", "Medium", "Low"] as const;

export const getSlaPolicies = async (_req: Request, res: Response) => {
  try {
    return res.status(200).json(await slaService.getSlaConfiguration());
  } catch (error) {
    console.error("SLA configuration error:", error);
    return res.status(500).json({ message: "Failed to load SLA policies." });
  }
};

export const updateSlaPolicies = async (req: Request, res: Response) => {
  const { policies, dueSoonPercent } = req.body ?? {};
  const errors: string[] = [];

  if (!Array.isArray(policies) || policies.length !== PRIORITIES.length) {
    errors.push("Exactly one policy for each priority is required.");
  } else {
    const seen = new Set<string>();
    for (const policy of policies) {
      if (!policy || !PRIORITIES.includes(policy.priority)) {
        errors.push("Each policy must use Urgent, High, Medium, or Low priority.");
        continue;
      }
      if (seen.has(policy.priority)) {
        errors.push(`The ${policy.priority} policy is duplicated.`);
      }
      seen.add(policy.priority);

      if (
        !Number.isSafeInteger(policy.firstResponseMinutes) ||
        policy.firstResponseMinutes <= 0 ||
        !Number.isSafeInteger(policy.resolutionMinutes) ||
        policy.resolutionMinutes <= policy.firstResponseMinutes
      ) {
        errors.push(`${policy.priority} policy durations must be positive whole minutes, with resolution longer than first response.`);
      }
    }
  }

  if (!Number.isInteger(dueSoonPercent) || dueSoonPercent < 1 || dueSoonPercent > 99) {
    errors.push("dueSoonPercent must be a whole number between 1 and 99.");
  }

  if (errors.length > 0) {
    return res.status(400).json({ message: "Validation failed.", errors });
  }

  try {
    const configuration = await slaService.saveSlaConfiguration(policies, dueSoonPercent);
    return res.status(200).json({
      message: "SLA policies saved.",
      ...configuration
    });
  } catch (error) {
    console.error("SLA configuration error:", error);
    return res.status(500).json({ message: "Failed to save SLA policies." });
  }
};
