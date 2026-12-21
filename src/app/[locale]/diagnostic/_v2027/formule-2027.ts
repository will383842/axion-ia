/** Lecture du barème et des niveaux depuis `formule.ts` : aucune borne ni aucun point recopié. */
import {
  BAREMES,
  POINTS_OUTILS,
  POINTS_USAGES,
  niveauDe,
  type CritereId,
} from "@/lib/score-ia-pme/formule";
import { LIBELLES_SCORE } from "@/lib/score-ia-pme/libelles";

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
