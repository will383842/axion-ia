/**
 * Alertes des « résultats enrichis » (P-mesure-2) — DÉTECTEUR PUR sur l'archive jour × type.
 * Baisse : moyenne des 3 derniers jours définitifs contre les 28 d'avant. Zéro : 2 jours de suite à 0.
 * Les jours `provisoire` n'alertent pas ; une donnée illisible ou trop vieille se tait.
 *
 * P-gsc-3 (`GSC_APPARENCES_ALERTE_FRAICHE_ENABLED`, éteint) : avec `completJusquau`, les jours récents
 * que Google dit complets comptent aussi (chute vue en 24-48 h), et la baisse se compare aux mêmes
 * jours de semaine (moyenne à -7 et -14) pour qu'un creux de week-end ne soit pas une chute.
 */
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

/** Moyenne des mêmes jours de semaine que `recents`, 7 et 14 jours plus tôt ; `null` s'il en manque. */
function memesJours(
  serie: ReadonlyArray<ApparenceJourLue>,
  recents: ReadonlyArray<ApparenceJourLue>,
): number | null {
  const parJour = new Map(serie.map((l) => [l.jour, l.impressions]));
  const valeurs = recents.flatMap((r) =>
    [-7, -14].map((d) => parJour.get(ajouterJours(r.jour, d))),
  );
  return valeurs.some((v) => v === undefined)
    ? null
    : (valeurs as number[]).reduce((s, v) => s + v, 0) / valeurs.length;
}

const moyenne = (l: ReadonlyArray<ApparenceJourLue>): number =>
  l.length === 0 ? 0 : l.reduce((s, x) => s + x.impressions, 0) / l.length;
const arrondi = (n: number): number => Math.round(n);

export function alertesApparences(
  lignes: ReadonlyArray<ApparenceJourLue> | null,
  maintenant: Date,
  completJusquau: string | null = null,
): Alerte[] {
  if (!lignes) return [];
  const finales = lignes.filter(
    (l) => !l.provisoire || (completJusquau !== null && l.jour <= completJusquau),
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

    const deux = serie.slice(-2);
    const avantZero = serie.slice(0, -2).slice(-JOURS_REFERENCE);
    if (
      deux.length === 2 &&
      deux.every((l) => l.impressions === 0) &&
      avantZero.length >= JOURS_REFERENCE_MIN &&
      moyenne(avantZero) >= PLANCHER_ZERO
    ) {
      sortie.push({
        cle: `apparence-zero:${nom}`,
        titre: `Résultat enrichi disparu de Google : ${nom}`,
        quoi: `Aucun affichage depuis 2 jours (jusqu'au ${dernier}), contre ${arrondi(moyenne(avantZero))} par jour avant.`,
        action,
        grave: true,
      });
      continue;
    }

    const recents = serie.slice(-JOURS_RECENTS);
    const reference = serie.slice(0, -JOURS_RECENTS).slice(-JOURS_REFERENCE);
    if (recents.length < JOURS_RECENTS || reference.length < JOURS_REFERENCE_MIN) continue;
    const ref = completJusquau === null ? moyenne(reference) : memesJours(serie, recents);
    if (ref === null || ref < PLANCHER_BAISSE) continue;
    const baisse = (ref - moyenne(recents)) / ref;
    if (baisse <= SEUIL_BAISSE_APPARENCE) continue;
    sortie.push({
      cle: `apparence-baisse:${nom}`,
      titre: `Résultat enrichi en baisse dans Google : ${nom}`,
      quoi: `Affichages en baisse de ${Math.round(baisse * 100)} % sur les 3 derniers jours ${completJusquau === null ? "définitifs" : "complets"} (jusqu'au ${dernier}) : ${arrondi(moyenne(recents))} par jour contre ${arrondi(ref)} ${completJusquau === null ? "sur les 28 jours d'avant" : "les mêmes jours de semaine des 2 semaines d'avant"}.`,
      action,
    });
  }
  return sortie;
}
