/**
 * F117 — vivier de mots-clés épuisé : arrêt AVANT l'appel IA payant.
 *
 * Avant, quand le sélecteur ne rendait rien, le job continuait sans mot-clé et le
 * générateur `blog_article` inventait le sien : de l'argent dépensé pour un sujet
 * peut-être déjà traité. Ici on décide si l'arrêt s'applique ; le worker l'exécute
 * sur le modèle de l'arrêt « Sujet déjà couvert ».
 */

export const MESSAGE_VIVIER_EPUISE =
  "Plus de mot-clé disponible : aucun article lancé, aucune dépense. Ajoutez des mots-clés ou choisissez un sujet.";

/**
 * Types qui, sans sujet fourni, comptent sur le sélecteur ET dont le générateur invente
 * un sujet quand il n'a rien. Les autres (blog_from_title, blog_from_keywords,
 * blog_from_rss, barometer_insight, guide_pilier, landing_ville…) ne sont pas touchés.
 */
const TYPES_QUI_EXIGENT_LE_SELECTEUR: ReadonlySet<string> = new Set(["blog_article"]);

/** Champs du payload qui portent déjà un sujet : le sélecteur n'est alors pas la source. */
const CHAMPS_SUJET = ["primaryKeyword", "title", "topic", "sujet", "rssTitle", "refreshArticleId"];

function sujetFourni(payload: Record<string, unknown>): boolean {
  return CHAMPS_SUJET.some((c) => {
    const v = payload[c];
    return typeof v === "string" && v.trim().length > 0;
  });
}

export interface EntreeVivier {
  readonly contentType: string;
  readonly inputPayload: Record<string, unknown>;
  /** Mot-clé rendu par le sélecteur (null = rien de disponible). */
  readonly motCleSelectionne: string | null;
  /** Régénération de boucle qualité (retour du juge) : jamais bloquée. */
  readonly regenerationQualite?: boolean;
  /** Sonde de la base : doit lever si la base est injoignable. */
  readonly sondeBase: () => Promise<unknown>;
}

/**
 * « arreter » = vivier réellement épuisé ; « continuer » = rien à faire ici.
 *
 * Le sélecteur absorbe ses erreurs de base et rend null si les graines mémoire sont aussi
 * vides : un null peut donc cacher une panne. On sonde la base ; si elle est injoignable,
 * l'erreur REMONTE (reprise BullMQ normale) au lieu d'annuler le job.
 */
export async function evaluerVivierEpuise(e: EntreeVivier): Promise<"arreter" | "continuer"> {
  if (e.motCleSelectionne) return "continuer";
  if (!TYPES_QUI_EXIGENT_LE_SELECTEUR.has(e.contentType)) return "continuer";
  if (e.regenerationQualite || sujetFourni(e.inputPayload)) return "continuer";
  await e.sondeBase();
  return "arreter";
}
