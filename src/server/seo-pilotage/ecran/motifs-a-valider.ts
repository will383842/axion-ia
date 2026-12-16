/**
 * P-gsc-11 : motifs d'exclusion à « Valider la correction » dans la Search Console.
 * Fonction PURE : aucune lecture, aucun réseau. L'interface Search Console n'est jamais pilotée
 * par robot : l'outil prépare la liste, le geste reste manuel (fiche mensuelle).
 */

/** Nombre d'adresses d'un motif, un point par jour (`jour` = `AAAA-MM-JJ`). */
export interface SerieMotif {
  readonly motif: string;
  readonly points: ReadonlyArray<{ readonly jour: string; readonly adresses: number }>;
}
/** Correction enregistrée (`SeoModification` appliquée) qui visait ce motif. */
export interface CorrectionMotif {
  readonly motif: string;
  /** `AAAA-MM-JJ` : jour d'application de la correction. */
  readonly appliqueeLe: string;
}
export interface MotifAValider {
  readonly motif: string;
  readonly avant: number;
  readonly apres: number;
  readonly baissePct: number;
}

export const FENETRE_JOURS = 14;
export const SEUIL_BAISSE = 0.3;
const JOUR_MS = 86_400_000;

function ms(jour: string): number {
  return Date.parse(`${jour}T00:00:00Z`);
}

/**
 * Motif listé si, APRÈS une correction enregistrée, le nombre d'adresses a baissé d'au moins 30 %
 * entre le dernier point au jour de la correction (ou avant) et le dernier point de la fenêtre de
 * 14 jours qui la suit. Sans correction enregistrée : jamais listé.
 */
export function motifsAValider(
  series: ReadonlyArray<SerieMotif>,
  corrections: ReadonlyArray<CorrectionMotif>,
): ReadonlyArray<MotifAValider> {
  const res: MotifAValider[] = [];
  for (const serie of series) {
    const c = corrections
      .filter((x) => x.motif === serie.motif && !Number.isNaN(ms(x.appliqueeLe)))
      .map((x) => ms(x.appliqueeLe))
      .sort((a, b) => b - a)[0];
    if (c === undefined) continue;
    const pts = [...serie.points].sort((a, b) => ms(a.jour) - ms(b.jour));
    const avantPts = pts.filter((p) => ms(p.jour) <= c);
    const apresPts = pts.filter((p) => ms(p.jour) > c && ms(p.jour) <= c + FENETRE_JOURS * JOUR_MS);
    const avant = avantPts[avantPts.length - 1]?.adresses;
    const apres = apresPts[apresPts.length - 1]?.adresses;
    if (avant === undefined || apres === undefined || avant <= 0) continue;
    const baisse = (avant - apres) / avant;
    if (baisse >= SEUIL_BAISSE) {
      res.push({ motif: serie.motif, avant, apres, baissePct: Math.round(baisse * 100) });
    }
  }
  return res;
}
