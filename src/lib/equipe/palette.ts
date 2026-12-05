export type PaletteFiche = "collaboratrice" | "collaborateur";

/**
 * Palette de la fiche d'après la réponse « présentée comme » (`commun.presenteeComme`).
 * Aucune autre source : ni le prénom, ni une déduction. Toute autre valeur rend `null`.
 */
export function paletteDe(categoryAnswers: unknown): PaletteFiche | null {
  if (typeof categoryAnswers !== "object" || categoryAnswers === null) return null;
  const commun = (categoryAnswers as { commun?: unknown }).commun;
  if (typeof commun !== "object" || commun === null) return null;
  const v = (commun as { presenteeComme?: unknown }).presenteeComme;
  return v === "collaboratrice" || v === "collaborateur" ? v : null;
}
