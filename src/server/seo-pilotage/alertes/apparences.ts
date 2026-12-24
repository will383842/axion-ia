/**
 * Alertes des « résultats enrichis » (P-mesure-2) — DÉTECTEUR PUR sur l'archive jour × type.
 * Comparaison aux MÊMES JOURS DE SEMAINE des 4 semaines d'avant (un creux de week-end n'est pas une chute).
 * Baisse : 3 derniers jours définitifs. Zéro : 2 jours de suite à 0.
 * Les jours fériés français sont écartés des jours comparés ET de la référence.
 * Les jours `provisoire` n'alertent jamais ; une donnée illisible ou trop vieille se tait.
 *
 * P-gsc-3 (`GSC_APPARENCES_ALERTE_FRAICHE_ENABLED`, éteint) : avec `completJusquau`, les jours récents
 * que Google dit complets comptent aussi (chute vue en 24-48 h) ; la comparaison reste la même.
 */
import { estFerie } from "../adaptateur/axion-lib-jours-ouvres";
import { ajouterJours } from "../ingestion/dates";
import type { Alerte } from "./detecteurs";

export interface ApparenceJourLue {
  readonly jour: string;
  readonly type: string;
  readonly clics: number;
  readonly impressions: number;
  readonly provisoire: boolean;
}

export const SEUIL_BAISSE_APPARENCE = 0.2;
export const JOURS_RECENTS = 3;
export const JOURS_REFERENCE = 28;
/** Sous ce nombre de jours de référence, on ne juge pas. */
export const JOURS_REFERENCE_MIN = 14;
/** Affichages par jour de référence sous lesquels une baisse n'est que du bruit. */
export const PLANCHER_BAISSE = 20;
/** Une chute forte reste signalée sur un plus petit volume (série 14 puis 2 de la fiche). */
export const SEUIL_CHUTE_FORTE = 0.7;
export const PLANCHER_CHUTE_FORTE = 10;
/** Semaines de référence, et nombre minimal de mêmes jours présents par jour comparé. */
const SEMAINES_REFERENCE = 4;
const SEMAINES_REFERENCE_MIN = 2;
/** Idem pour la chute à zéro. */
export const PLANCHER_ZERO = 5;
/** Dernier jour définitif plus vieux que cela : on se tait. */
export const FRAICHEUR_APPARENCES_JOURS = 7;

export function alerteApparencesActive(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["GSC_APPARENCES_ALERTE_ENABLED"] === "true";
}

export function alerteFraicheActive(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["GSC_APPARENCES_ALERTE_FRAICHE_ENABLED"] === "true";
}

const moyenne = (l: ReadonlyArray<ApparenceJourLue>): number =>
  l.length === 0 ? 0 : l.reduce((s, x) => s + x.impressions, 0) / l.length;
const arrondi = (n: number): number => Math.round(n);

/** Affichages des mêmes jours de semaine, 1 à 4 semaines avant chacun des jours comparés ; `[]` = trop peu. */
function memesJours(
  compares: ReadonlyArray<ApparenceJourLue>,
  parJour: ReadonlyMap<string, ApparenceJourLue>,
): ApparenceJourLue[] {
  const out = compares.flatMap((l) =>
    Array.from({ length: SEMAINES_REFERENCE }, (_, i) =>
      parJour.get(ajouterJours(l.jour, -7 * (i + 1))),
    ).filter((x): x is ApparenceJourLue => x !== undefined),
  );
  return out.length >= compares.length * SEMAINES_REFERENCE_MIN ? out : [];
}

export function alertesApparences(
  lignes: ReadonlyArray<ApparenceJourLue> | null,
  maintenant: Date,
  completJusquau: string | null = null,
): Alerte[] {
  if (!lignes) return [];
  const finales = lignes.filter(
    (l) =>
      (!l.provisoire || (completJusquau !== null && l.jour <= completJusquau)) && !estFerie(l.jour),
  );
  const dernier = finales.reduce((m, l) => (l.jour > m ? l.jour : m), "");
  const age = (maintenant.getTime() - Date.parse(`${dernier}T00:00:00Z`)) / 86_400_000;
  if (!dernier || !(age <= FRAICHEUR_APPARENCES_JOURS)) return [];
  const sortie: Alerte[] = [];
  for (const type of [...new Set(finales.map((l) => l.type))].sort()) {
    const serie = finales
      .filter((l) => l.type === type)
      .sort((a, b) => a.jour.localeCompare(b.jour));
    if (serie.at(-1)!.jour !== dernier) continue;
    const nom = type.replace(/[^A-Z0-9_]/gi, "_");
    const action =
      "Ouvrir la console du pilotage, onglet Google, « Résultats enrichis », puis le rapport correspondant de la Search Console et vérifier les données structurées des pages concernées.";

    const parJour = new Map(serie.map((l) => [l.jour, l]));
    const deux = serie.slice(-2);
    const avantZero = serie.slice(0, -2).slice(-JOURS_REFERENCE);
    const habituelZero = memesJours(deux, parJour);
    if (
      deux.length === 2 &&
      deux.every((l) => l.impressions === 0) &&
      avantZero.length >= JOURS_REFERENCE_MIN &&
      moyenne(habituelZero) >= PLANCHER_ZERO
    ) {
      sortie.push({
        cle: `apparence-zero:${nom}`,
        titre: `Résultat enrichi disparu de Google : ${nom}`,
        quoi: `Aucun affichage depuis 2 jours (jusqu'au ${dernier}), contre ${arrondi(moyenne(habituelZero))} par jour les mêmes jours de semaine avant.`,
        action,
        grave: true,
      });
      continue;
    }

    const recents = serie.slice(-JOURS_RECENTS);
    const reference = serie.slice(0, -JOURS_RECENTS).slice(-JOURS_REFERENCE);
    if (recents.length < JOURS_RECENTS || reference.length < JOURS_REFERENCE_MIN) continue;
    const ref = moyenne(memesJours(recents, parJour));
    if (ref < PLANCHER_CHUTE_FORTE) continue;
    const baisse = (ref - moyenne(recents)) / ref;
    if (baisse <= (ref < PLANCHER_BAISSE ? SEUIL_CHUTE_FORTE : SEUIL_BAISSE_APPARENCE)) continue;
    sortie.push({
      cle: `apparence-baisse:${nom}`,
      titre: `Résultat enrichi en baisse dans Google : ${nom}`,
      quoi: `Affichages en baisse de ${Math.round(baisse * 100)} % sur les 3 derniers jours ${completJusquau === null ? "définitifs" : "complets"} hors jours fériés (jusqu'au ${dernier}) : ${arrondi(moyenne(recents))} par jour contre ${arrondi(ref)} les mêmes jours de semaine des 4 semaines d'avant.`,
      action,
    });
  }
  return sortie;
}
