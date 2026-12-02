import { pool, query } from "../config/database";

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

const PRIORITY_ORDER = `CASE priority
  WHEN 'Urgent' THEN 1
  WHEN 'High' THEN 2
  WHEN 'Medium' THEN 3
  WHEN 'Low' THEN 4
END`;

export const getSlaConfiguration = async (): Promise<SlaConfiguration> => {
  const [policiesResult, configurationResult] = await Promise.all([
    query(
      `SELECT priority,
              first_response_minutes AS "firstResponseMinutes",
              resolution_minutes AS "resolutionMinutes"
       FROM sla_policy
       ORDER BY ${PRIORITY_ORDER}`
    ),
    query(
      `SELECT due_soon_percent AS "dueSoonPercent"
       FROM sla_configuration
       WHERE configuration_id = 1`
    )
  ]);

  if (!configurationResult.rows[0]) {
    throw new Error("SLA configuration is missing. Run the database migrations.");
  }

  return {
    policies: policiesResult.rows as SlaPolicy[],
    dueSoonPercent: Number(configurationResult.rows[0].dueSoonPercent)
  };
};

export const saveSlaConfiguration = async (
  policies: SlaPolicy[],
  dueSoonPercent: number
): Promise<SlaConfiguration> => {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    for (const policy of policies) {
      await client.query(
        `INSERT INTO sla_policy (
           priority, first_response_minutes, resolution_minutes, updated_at
         )
         VALUES ($1, $2, $3, NOW())
         ON CONFLICT (priority) DO UPDATE
         SET first_response_minutes = EXCLUDED.first_response_minutes,
             resolution_minutes = EXCLUDED.resolution_minutes,
             updated_at = NOW()`,
        [policy.priority, policy.firstResponseMinutes, policy.resolutionMinutes]
      );
    }

    await client.query(
      `UPDATE sla_configuration
       SET due_soon_percent = $1, updated_at = NOW()
       WHERE configuration_id = 1`,
      [dueSoonPercent]
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }

  return getSlaConfiguration();
};
