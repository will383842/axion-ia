/**
 * Mot-clé visé par un job, pour les contrôles du metaTitle à la publication.
 *
 * Une campagne ne pose pas `inputPayload.primaryKeyword` : le mot-clé est choisi pendant la
 * génération, passé au générateur, qui le recopie dans `outputJsonRaw.primaryKeyword` pour les
 * types de `TYPES_MOT_CLE_EN_SORTIE`. `contexteGeneration` n'existe que dans un brouillon ; il n'est
 * lu ici QUE pour ces mêmes types : ailleurs, le lire ferait juger à la publication des types
 * jamais jugés jusque-là (la réécriture, elle, lit `ctx.resolvedKeyword` directement).
 * Module PUR ; aucun seuil ici, l'appelant garde sa sévérité.
 */
import { contexteDuBrouillon } from "./contexte-brouillon";

/**
 * Types dont la sortie porte un VRAI mot-clé. Ailleurs `output.primaryKeyword` est le titre imposé
 * (blog_from_title), la question (qa_derived) ou le sujet (actualités, comparatifs…) : jamais jugé.
 */
export const TYPES_MOT_CLE_EN_SORTIE: ReadonlySet<string> = new Set([
  "blog_article",
  "blog_from_keywords",
  "guide_pilier",
]);

const texte = (v: unknown): string | null => (typeof v === "string" && v.trim() !== "" ? v : null);

export function motCleDuJob(
  contentType: string,
  inputPayload: Record<string, unknown> | null | undefined,
  outputJsonRaw: Record<string, unknown> | null | undefined,
): string | null {
  const typeAMotCle = TYPES_MOT_CLE_EN_SORTIE.has(contentType);
  return (
    texte(inputPayload?.primaryKeyword) ??
    (typeAMotCle ? texte(outputJsonRaw?.primaryKeyword) : null) ??
    (typeAMotCle ? texte(contexteDuBrouillon(outputJsonRaw).resolvedKeyword) : null)
  );
}
