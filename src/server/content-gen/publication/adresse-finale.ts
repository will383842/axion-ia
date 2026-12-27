/**
 * Adresse (slug) sous laquelle un NOUVEL article sera réellement publié. Source unique, partagée par
 * l'approbation, « Corriger un passage » et le worker : la personne est jugée sur l'adresse qui part.
 *
 * Une adresse corrigée à la main l'emporte sur le mot-clé du job ; sans elle, `slugNouvelArticle`.
 * Module PUR.
 */
import { SLUG_ASCII_PROPRE, SLUG_COLONNE_MAX, slugNouvelArticle } from "../lib/new-article-slug";
import { messageRefusNonForcable } from "../quality/refus-non-forcables";
import { motCleDuJob } from "../queue/mot-cle-du-job";

/**
 * Adresse choisie par une personne. Écrite SEULEMENT par `corrigerPassage` ; le worker de génération
 * remplace toujours cette clé par celle de la sortie précédente (`garderAdresseCorrigee`).
 */
export const CLE_ADRESSE_CORRIGEE = "adresseCorrigeeMain";

export interface JobAPublier {
  /** Ne sert qu'au dernier repli (`article-…`), quand ni mot-clé ni titre ne donnent une adresse. */
  readonly id?: string;
  readonly contentType: string;
  /** Obligatoire : son mot-clé donne l'adresse. Un appelant qui oublie de le lire ne compile pas. */
  readonly inputPayload: unknown;
  readonly outputJsonRaw: unknown;
}

const objet = (v: unknown): Record<string, unknown> | null =>
  typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

export function adresseCorrigee(sortie: unknown): string | null {
  const v = objet(sortie)?.[CLE_ADRESSE_CORRIGEE];
  return typeof v === "string" && v.length <= SLUG_COLONNE_MAX && SLUG_ASCII_PROPRE.test(v)
    ? v
    : null;
}

/** Texte réécrit par un modèle : la marque vient de la sortie PRÉCÉDENTE, jamais du modèle. */
export function garderAdresseCorrigee(
  nouvelle: Record<string, unknown>,
  precedente: unknown,
): Record<string, unknown> {
  const { [CLE_ADRESSE_CORRIGEE]: _duModele, ...reste } = nouvelle;
  void _duModele;
  const adresse = adresseCorrigee(precedente);
  return adresse ? { ...reste, [CLE_ADRESSE_CORRIGEE]: adresse } : reste;
}

/**
 * `null` : mise à jour d'un article en ligne (son adresse ne change pas) ou sortie illisible.
 * `titre` : titre final du worker ; ailleurs, celui de la sortie.
 */
export function adresseFinale(job: JobAPublier, titre?: string): string | null {
  const sortie = objet(job.outputJsonRaw);
  const entree = objet(job.inputPayload);
  if (!sortie) return null;
  if (typeof entree?.refreshArticleId === "string" && entree.refreshArticleId.length > 0) {
    return null;
  }
  return (
    adresseCorrigee(sortie) ??
    slugNouvelArticle(
      motCleDuJob(job.contentType, entree, sortie),
      sortie.slug,
      titre ?? (typeof sortie.title === "string" ? sortie.title : "Sans titre"),
      `article-${(job.id ?? "").slice(0, 8)}`,
    )
  );
}

/** Refus qu'aucune approbation ne franchit : le texte ET l'adresse finale. `null` = rien à refuser. */
export function refusDePublication(job: JobAPublier): string | null {
  return messageRefusNonForcable(job.contentType, job.outputJsonRaw, adresseFinale(job));
}
