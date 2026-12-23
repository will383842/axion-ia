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
  /** Lien direct vers le rapport Pages (indexation) de la Search Console, où se trouve le bouton. */
  readonly lien: string;
}

/** Rapport « Pages » de la Search Console (propriété de domaine) : « Valider la correction » s'y clique. */
export const LIEN_RAPPORT_PAGES =
  "https://search.google.com/search-console/index?resource_id=sc-domain%3Aaxion-ia.com";

export const FENETRE_JOURS = 14;
export const SEUIL_BAISSE = 0.3;
/** Le point « avant » doit dater d'au plus 7 jours avant la correction. */
export const AGE_MAX_AVANT_JOURS = 7;
/** En dessous, une baisse ne prouve rien (petits nombres). */
export const AVANT_MIN = 5;
const JOUR_MS = 86_400_000;

function ms(jour: string): number {
  return Date.parse(`${jour}T00:00:00Z`);
}

type Point = SerieMotif["points"][number];

const pointAvant = (pts: ReadonlyArray<Point>, c: number): Point | undefined =>
  pts.filter((p) => ms(p.jour) <= c && ms(p.jour) >= c - AGE_MAX_AVANT_JOURS * JOUR_MS).at(-1);
const pointApres = (pts: ReadonlyArray<Point>, c: number): Point | undefined =>
  pts.filter((p) => ms(p.jour) > c && ms(p.jour) <= c + FENETRE_JOURS * JOUR_MS).at(-1);

function totalEnBaisse(total: SerieMotif, jourAvant: string, jourApres: string): boolean {
  const de = total.points.find((p) => p.jour === jourAvant)?.adresses;
  const a = total.points.find((p) => p.jour === jourApres)?.adresses;
  if (de === undefined || a === undefined || de <= 0) return false;
  return (de - a) / de >= SEUIL_BAISSE;
}

/**
 * Motif listé si, APRÈS une correction enregistrée, le nombre d'adresses a baissé d'au moins 30 %
 * entre le dernier point au jour de la correction (ou 7 jours avant au plus) et le dernier point de
 * la fenêtre de 14 jours qui la suit. Les corrections sont essayées de la plus récente à la plus
 * ancienne : une correction d'hier, encore sans effet, ne masque pas la baisse de la précédente.
 * Sans correction enregistrée : jamais listé. Jamais non plus sous `AVANT_MIN` adresses, ni quand le
 * total inspecté (`total`, « indexé » compris) a lui aussi fortement baissé entre les deux mêmes points :
 * c'est alors l'inspection qui ralentit, pas la correction qui agit.
 */
export function motifsAValider(
  series: ReadonlyArray<SerieMotif>,
  corrections: ReadonlyArray<CorrectionMotif>,
  total?: SerieMotif,
): ReadonlyArray<MotifAValider> {
  const res: MotifAValider[] = [];
  for (const serie of series) {
    const dates = corrections
      .filter((x) => x.motif === serie.motif && !Number.isNaN(ms(x.appliqueeLe)))
      .map((x) => ms(x.appliqueeLe))
      .sort((a, b) => b - a);
    const pts = [...serie.points].sort((a, b) => ms(a.jour) - ms(b.jour));
    for (const c of dates) {
      const pAvant = pointAvant(pts, c);
      const pApres = pointApres(pts, c);
      const avant = pAvant?.adresses;
      const apres = pApres?.adresses;
      if (avant === undefined || apres === undefined || avant < AVANT_MIN) continue;
      if (total && totalEnBaisse(total, pAvant!.jour, pApres!.jour)) continue;
      const baisse = (avant - apres) / avant;
      if (baisse < SEUIL_BAISSE) continue;
      res.push({
        motif: serie.motif,
        avant,
        apres,
        baissePct: Math.round(baisse * 100),
        lien: LIEN_RAPPORT_PAGES,
      });
      break;
    }
  }
  return res;
}
