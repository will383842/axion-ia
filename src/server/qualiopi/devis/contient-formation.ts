/**
 * Un devis porte-t-il de la FORMATION ? Fonction pure, sans accès base.
 *
 * Sert à deux endroits, qui doivent donner la même réponse :
 *   - le gabarit PDF du devis (mention handicap « avant la formation » ou « avant
 *     l'intervention ») ;
 *   - l'alerte « devis signé — session et convention à créer ».
 *
 * Vrai si :
 *   - l'activité vaut `formation` ou `un_a_un` ; OU
 *   - une ligne référence une offre du catalogue (`offreCode` ou `offreTierId`) : le
 *     catalogue `OffreSite` ne contient que des offres de formation ; OU
 *   - une ligne porte `nature` = `formation` ou `journee` (clé facultative : son
 *     absence est tolérée).
 */

export interface LigneContientFormation {
  readonly offreCode?: string | null | undefined;
  readonly offreTierId?: string | null | undefined;
  readonly nature?: string | null | undefined;
}

export interface DevisContientFormationEntree {
  readonly activite?: string | null | undefined;
  readonly lignes?: ReadonlyArray<LigneContientFormation> | null | undefined;
}

const ACTIVITES_FORMATION: ReadonlySet<string> = new Set(["formation", "un_a_un"]);
const NATURES_FORMATION: ReadonlySet<string> = new Set(["formation", "journee"]);

function renseigne(v: string | null | undefined): boolean {
  return typeof v === "string" && v.trim() !== "";
}

export function devisContientFormation({
  activite,
  lignes,
}: DevisContientFormationEntree): boolean {
  if (activite != null && ACTIVITES_FORMATION.has(activite)) return true;
  for (const l of lignes ?? []) {
    if (renseigne(l.offreCode) || renseigne(l.offreTierId)) return true;
    if (l.nature != null && NATURES_FORMATION.has(l.nature)) return true;
  }
  return false;
}
