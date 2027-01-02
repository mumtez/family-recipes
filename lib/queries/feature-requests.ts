import { query } from "#lib/db.ts";

export type FeatureRequest = { id: number; authorName: string; text: string; createdAt: Date; isDone: boolean };

/** Newest first. */
export function listFeatureRequests(): Promise<FeatureRequest[]> {
  return query<FeatureRequest>(
    `SELECT feature_requests.id, display_name AS "authorName", text,
            feature_requests.created_at AS "createdAt", done_at IS NOT NULL AS "isDone"
       FROM feature_requests
       JOIN accounts ON accounts.id = feature_requests.account_id
      ORDER BY feature_requests.id DESC`,
  );
}

export async function addFeatureRequest(authorId: number, text: string) {
  await query("INSERT INTO feature_requests (account_id, text) VALUES ($1, $2)", [authorId, text]);
}

/** False when the request is gone. */
export async function setFeatureRequestDone(id: number, isDone: boolean) {
  const changed = await query(
    "UPDATE feature_requests SET done_at = CASE WHEN $2::boolean THEN now() END WHERE id = $1 RETURNING id",
    [id, isDone],
  );
  return changed.length > 0;
}

export async function deleteFeatureRequest(id: number) {
  await query("DELETE FROM feature_requests WHERE id = $1", [id]);
}
