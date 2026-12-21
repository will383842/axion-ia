// Affichage de la formule du Score IA TPE-PME : plages des niveaux et barème de chaque critère, LUS des constantes
// (aucune borne recopiée). Partagé par l'ancienne page et la version v2027 de `/diagnostic`.

import { LIBELLES_SCORE } from "@/lib/score-ia-pme/libelles";
import {
  BAREMES,
  POINTS_OUTILS,
  POINTS_USAGES,
  niveauDe,
  type CritereId,
} from "@/lib/score-ia-pme/formule";

/** Plages de score de chaque niveau, lues de `niveauDe` (aucune borne recopiée). */
export function plagesNiveaux(): Array<{ niveau: string; de: number; a: number }> {
  const out: Array<{ niveau: string; de: number; a: number }> = [];
  for (let s = 0; s <= 100; s += 1) {
    const n = niveauDe(s);
    const dernier = out[out.length - 1];
    if (dernier && dernier.niveau === n) dernier.a = s;
    else out.push({ niveau: n, de: s, a: s });
  }
  return out;
}

export function reponsesDuBareme(critere: CritereId): string {
  const libelles = LIBELLES_SCORE[critere]?.options ?? {};
  if (critere === "useCases") {
    return POINTS_USAGES.map(
      (p, i) => `${i === POINTS_USAGES.length - 1 ? `${i} et plus` : i} usage(s) : ${p}`,
    ).join(" · ");
  }
  if (critere === "tools") {
    return POINTS_OUTILS.map(
      (p, i) => `${i === POINTS_OUTILS.length - 1 ? `${i} et plus` : i} outil(s) : ${p}`,
    ).join(" · ");
  }
  const bareme = BAREMES[critere as keyof typeof BAREMES] as Record<string, number>;
  return Object.entries(bareme)
    .map(([v, p]) => `${libelles[v] ?? v} : ${p}`)
    .join(" · ");
}
