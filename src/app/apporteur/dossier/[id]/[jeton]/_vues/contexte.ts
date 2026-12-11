/**
 * Contexte de rendu de l'espace d'un apporteur (plan ACCES-ESPACE-APPORTEUR, § 2.2).
 *
 * - `apporteur` : l'apporteur lui-même, avec son lien personnel (`jeton`).
 * - `console`   : un membre de l'équipe, en LECTURE SEULE. Il n'y a AUCUN jeton dans ce
 *   mode : il n'est ni fabriqué, ni copié, ni affiché.
 *
 * Dossier privé `_vues` : non routé par Next.
 */
export type ContexteEspace =
  | { mode: "apporteur"; id: string; jeton: string; base: string } // base = /apporteur/dossier/<id>/<jeton>
  | { mode: "console"; id: string; base: string }; // base = /fr/<adminPrefix>/apporteurs/<id>/espace

export function estConsole(
  ctx: ContexteEspace,
): ctx is Extract<ContexteEspace, { mode: "console" }> {
  return ctx.mode === "console";
}

/** Lien de navigation entre onglets : toujours sous `base`. */
export function lienOnglet(ctx: ContexteEspace, chemin: string): string {
  return `${ctx.base}${chemin}`;
}

/**
 * Lien vers un document (PDF, relevé, facture…) ou une page hors menu : `null` en console
 * (rendu en texte non cliquable), sinon le lien de l'espace.
 */
export function lienDocument(ctx: ContexteEspace, chemin: string): string | null {
  return estConsole(ctx) ? null : `${ctx.base}${chemin}`;
}
