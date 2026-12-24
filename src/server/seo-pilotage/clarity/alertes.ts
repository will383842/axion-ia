/**
 * R19 : détecteur PUR. Une page alerte quand la part des sessions touchées atteint le seuil ET que
 * la page a au moins `SESSIONS_MIN` sessions sur les 3 jours lus. Donnée absente : aucune alerte.
 */
import type { Alerte } from "../alertes/detecteurs";
import { LISTE_MESURES, type Mesure, type PageClarity } from "./releve";

export const SESSIONS_MIN = 20;
/** Part minimale des sessions touchées, par signal. */
export const SEUILS_PART: Readonly<Record<Mesure, number>> = {
  rage: 0.05,
  morts: 0.2,
  retours: 0.2,
  erreurs: 0.05,
};
const PAGES_CITEES = 3;
/** Relevé hebdomadaire : une même alerte ne repart pas avant sept jours. */
const REPETITION_S = 7 * 24 * 3600;

export const NOMS_MESURES: Readonly<Record<Mesure, string>> = {
  rage: "Clics de rage",
  morts: "Clics morts",
  retours: "Retours rapides",
  erreurs: "Erreurs JavaScript",
};

export function alertesClarity(pages: ReadonlyArray<PageClarity>): Alerte[] {
  const sortie: Alerte[] = [];
  for (const mesure of LISTE_MESURES) {
    const touchees = pages
      .flatMap((p) => {
        const c = p[mesure];
        if (!c || c.sessions < SESSIONS_MIN) return [];
        const part = c.touchees / c.sessions;
        return part >= SEUILS_PART[mesure] ? [{ chemin: p.chemin, part }] : [];
      })
      .sort((a, b) => b.part - a.part || a.chemin.localeCompare(b.chemin));
    if (touchees.length === 0) continue;
    const citees = touchees
      .slice(0, PAGES_CITEES)
      .map((t) => `${t.chemin} (${Math.round(t.part * 100)} % des sessions)`)
      .join(", ");
    sortie.push({
      cle: `clarity-${mesure}`,
      repetitionS: REPETITION_S,
      titre: `${NOMS_MESURES[mesure]} au-dessus du seuil`,
      quoi: `${touchees.length} page(s) au-dessus du seuil sur 3 jours : ${citees}.`,
      action:
        "Regarder les enregistrements de ces pages dans Microsoft Clarity, puis corriger l'élément en cause.",
    });
  }
  return sortie;
}
