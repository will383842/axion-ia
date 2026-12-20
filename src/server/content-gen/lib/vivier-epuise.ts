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

/**
 * F120 — l'orchestrateur ne recrée plus de `blog_article` pour une campagne dont le vivier
 * a déjà été constaté vide aujourd'hui (jour de Paris) : ces jobs seraient annulés aussitôt.
 */
export const TYPE_BLOQUE_PAR_VIVIER_VIDE = "blog_article";

/** Filtre de lecture : un job de la campagne annulé pour vivier épuisé depuis le début du jour. */
export function filtreVivierVideAujourdhui(campaignId: string, debutJour: Date) {
  return {
    campaignId,
    contentType: TYPE_BLOQUE_PAR_VIVIER_VIDE,
    status: "cancelled",
    errorMessage: MESSAGE_VIVIER_EPUISE,
    createdAt: { gte: debutJour },
  } as const;
}

/** Vrai si ce type ne doit pas être enfilé (vivier vide constaté aujourd'hui). */
export function typeBloqueParVivierVide(contentType: string, vivierVide: boolean): boolean {
  return vivierVide && contentType === TYPE_BLOQUE_PAR_VIVIER_VIDE;
}

/** Retire le type bloqué des poids ; les autres gardent leurs poids entre eux. */
export function sansTypeBloque<T extends string>(
  poids: Record<T, number>,
  vivierVide: boolean,
): Record<T, number> {
  if (!vivierVide) return poids;
  const reste = { ...poids };
  delete (reste as Record<string, number>)[TYPE_BLOQUE_PAR_VIVIER_VIDE];
  return reste;
}
