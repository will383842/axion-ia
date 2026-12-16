/**
 * Accord de publication v3 — « Ma page web » (lot 5).
 *
 * ⚠️ CODÉ CONTRE L'INTERFACE DU LOT 3 (PR #3536, `APPORTEUR_PUBLICATION_VERSION_V3` dans
 * `src/lib/equipe/donnees/consentements.ts`), qui n'est pas encore fusionné dans cette branche. La valeur est la
 * même chaîne. À la fusion du lot 3, remplacer cette constante par l'import et supprimer ce fichier.
 * Pur : le worker peut l'importer.
 */
export const VERSION_ACCORD_V3 = "team-publication-apporteur-v3";

/** Vrai seulement si l'accord enregistré (en base, jamais dans un formulaire) est la v3. */
export function aAccordV3(f: {
  publicationConsentVersion: string | null | undefined;
  publicationConsentAt?: Date | null | undefined;
}): boolean {
  if (f.publicationConsentVersion !== VERSION_ACCORD_V3) return false;
  return f.publicationConsentAt === undefined ? true : f.publicationConsentAt !== null;
}
