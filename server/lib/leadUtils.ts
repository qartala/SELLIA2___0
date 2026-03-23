/**
 * Shared utilities for lead status transitions.
 * Centralises score assignment and history logging so all webhook
 * handlers (WhatsApp, Instagram, Webchat) behave consistently.
 */

const STATUS_SCORES: Record<string, number> = {
  'Nuevo': 10,
  'Contactado': 20,
  'Calificado': 40,
  'En Negociación': 60,
  'Cerrado Ganado': 100,
  'Cerrado Perdido': 0,
};

/**
 * Update a lead's status (and derived score) and record the change in
 * lead_status_history.  Safe to call even when oldStatus === newStatus
 * (no-op in that case).
 *
 * @param db      better-sqlite3 Database instance
 * @param leadId  numeric lead id
 * @param newStatus  the target status string
 * @param changedBy  'ai' | 'human' (stored in history)
 */
export function updateLeadStatus(
  db: any,
  leadId: number,
  newStatus: string,
  changedBy: 'ai' | 'human' = 'ai',
): void {
  const lead = db.prepare('SELECT status, score FROM leads WHERE id = ?').get(leadId) as any;
  if (!lead) return;

  const oldStatus: string = lead.status;
  if (oldStatus === newStatus) return; // nothing to do

  const newScore = STATUS_SCORES[newStatus] ?? lead.score;

  db.prepare('UPDATE leads SET status = ?, score = ? WHERE id = ?').run(newStatus, newScore, leadId);

  db.prepare(
    'INSERT INTO lead_status_history (lead_id, old_status, new_status, changed_by) VALUES (?, ?, ?, ?)',
  ).run(leadId, oldStatus, newStatus, changedBy);
}
