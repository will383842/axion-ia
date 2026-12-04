/**
 * Porte qualité : SUIVI APRÈS PUBLICATION À J+28 ET J+90 (Q16, conception § 10.4).
 *
 * Deux échéances seulement : J+28 (premier bilan exploitable) et J+90 (revue
 * d'élagage possible). Ce module ne calcule pas les mesures — Search Console les
 * fournit à l'appelant, injectées ici. `null` = source indisponible, jamais 0 :
 * une mesure absente ne crée aucun signalement et sera retentée au passage suivant.
 *
 * Module PUR : aucune base, aucun réseau, horloge injectée.
 */

export const ECHEANCES_SUIVI = [
  { code: "j28", jours: 28 },
  { code: "j90", jours: 90 },
] as const;

export type EcheanceSuivi = (typeof ECHEANCES_SUIVI)[number]["code"];

const JOUR_MS = 86_400_000;

export const jourUtc = (d: Date): Date =>
  new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));

export const ajouterJours = (d: Date, n: number): Date => new Date(d.getTime() + n * JOUR_MS);

export function joursDeEcheance(code: EcheanceSuivi): number {
  return ECHEANCES_SUIVI.find((e) => e.code === code)?.jours ?? 0;
}

/**
 * Échéances échues et pas encore mesurées, de la plus proche à la plus lointaine.
 * Une date de publication invalide ne rend aucune échéance (non évalué par l'appelant).
 */
export function echeancesSuiviDues(
  publieLe: Date,
  dejaMesurees: ReadonlySet<string>,
  maintenant: Date,
): EcheanceSuivi[] {
  if (!Number.isFinite(publieLe.getTime()) || !Number.isFinite(maintenant.getTime())) return [];
  const aujourdhui = jourUtc(maintenant).getTime();
  const publication = jourUtc(publieLe);
  return ECHEANCES_SUIVI.filter(
    (e) => !dejaMesurees.has(e.code) && ajouterJours(publication, e.jours).getTime() <= aujourdhui,
  ).map((e) => e.code);
}

/** Mesure Search Console telle que l'appelant la connaît. Toute valeur absente reste `null`. */
export interface MesureSuivi {
  readonly impressions: number | null;
  readonly clics: number | null;
  readonly position: number | null;
}

export interface LigneSuivi {
  readonly url: string;
  readonly echeance: EcheanceSuivi;
  readonly mesureLe: Date;
  readonly etat: "ok" | "indisponible";
  readonly impressions: number | null;
  readonly clics: number | null;
  readonly position: number | null;
}

/** Un compteur lisible : entier positif ou nul. Sinon `null` (jamais un 0 inventé). */
function compteur(v: number | null): number | null {
  return typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null;
}

/** Une position lisible : nombre fini strictement positif. Sinon `null`. */
function position(v: number | null): number | null {
  return typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null;
}

/**
 * Construit la ligne de suivi d'une échéance. `mesure === null` = indisponible :
 * `etat` le dit et tous les champs restent `null`. Un zéro MESURÉ reste 0.
 */
export function construireLigneSuivi(entree: {
  readonly url: string;
  readonly echeance: EcheanceSuivi;
  readonly mesure: MesureSuivi | null;
  readonly maintenant: Date;
}): LigneSuivi {
  const mesureLe = jourUtc(entree.maintenant);
  const indisponible = (): LigneSuivi => ({
    url: entree.url,
    echeance: entree.echeance,
    mesureLe,
    etat: "indisponible",
    impressions: null,
    clics: null,
    position: null,
  });
  if (entree.mesure === null) return indisponible();
  const impressions = compteur(entree.mesure.impressions);
  // Mesure présente mais sans impressions : rien n'a été mesuré. On ne fabrique
  // ni ligne « ok » ni zéro.
  if (impressions === null) return indisponible();
  return {
    url: entree.url,
    echeance: entree.echeance,
    mesureLe,
    etat: "ok",
    impressions,
    clics: compteur(entree.mesure.clics),
    position: position(entree.mesure.position),
  };
}

/**
 * Une mesure de J+90 avec 0 impression mesurée : la page entre en revue d'élagage.
 * Garde de type : après elle, `impressions` vaut forcément `0` (jamais `null`).
 */
export function zeroImpressionJ90(ligne: LigneSuivi): ligne is LigneSuivi & {
  readonly echeance: "j90";
  readonly etat: "ok";
  readonly impressions: 0;
} {
  return ligne.echeance === "j90" && ligne.etat === "ok" && ligne.impressions === 0;
}
