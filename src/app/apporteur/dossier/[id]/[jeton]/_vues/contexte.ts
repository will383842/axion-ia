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
  // base = /apporteur/dossier/<id>/<jeton> ; `couleurs` : le choix des images du kit (absent : celles de sa page).
  | { mode: "apporteur"; id: string; jeton: string; base: string; couleurs?: string }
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

/**
 * L'aperçu (WebP réduit) d'un visuel du kit réseaux. Espace : la route de l'apporteur avec `?apercu=1`. Console :
 * la route d'aperçu de la console (`…/apporteurs/<id>/kit-apercu/…`), protégée par la session, sans jeton.
 */
export function lienApercuKit(ctx: ContexteEspace, reseau: string, visuel: string): string {
  if (estConsole(ctx)) return `${ctx.base.replace(/\/espace$/, "")}/kit-apercu/${reseau}/${visuel}`;
  const couleurs = ctx.couleurs ? `&couleurs=${ctx.couleurs}` : "";
  return `${ctx.base}/supports/kit-reseaux/${reseau}/${visuel}/png?apercu=1${couleurs}`;
}
