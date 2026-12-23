/**
 * Lecture unique des motifs d'exclusion Google (V2-3, K5) : UNE fonction pour chaque chiffre affiché.
 *
 * Deux sources, jamais mélangées : `inspection` (ce que le robot a vu, compté chaque jour par `motifs-jour`) et
 * `csv` (le total de Google, déposé à la main). `null` = illisible (table absente ou panne) ou aucun relevé :
 * jamais un zéro. Libellés français = ceux de la Search Console.
 */
import { LIGNES_ENRICHIES } from "../import-gsc/ameliorations";
import type { PrismaClient } from "../../../../prisma/generated/client";
import { CLE_JOURNAL_MOTIFS, type JournalMotifsJour } from "../motifs/compte-jour";
import { libelleMotif } from "../motifs/codes";

export interface PointSerie {
  readonly date: string;
  readonly nombre: number;
}
export interface SerieMotif {
  readonly code: string;
  readonly points: ReadonlyArray<PointSerie>;
}
export interface LigneMotif {
  readonly code: string;
  readonly libelleFr: string;
  /** Vu par le robot (inspection), `null` si aucune inspection ce jour-là. */
  readonly nombre: number | null;
  /** Total de Google (CSV déposé), `null` si aucun export. */
  readonly nombreGoogle: number | null;
  /** Écart avec le relevé précédent du robot, `null` s'il n'y en a pas. */
  readonly variation: number | null;
  readonly nouveau: boolean;
}
export interface VueMotifs {
  readonly inspection: ReadonlyArray<SerieMotif>;
  readonly csv: ReadonlyArray<SerieMotif>;
  readonly aujourdHui: ReadonlyArray<LigneMotif>;
  /** Jour (AAAA-MM-JJ) du dernier relevé du robot, sinon du dernier export. */
  readonly majLe: string;
}

const MS_JOUR = 86_400_000;
const iso = (d: Date): string => d.toISOString().slice(0, 10);

type PrismaLecture = Pick<PrismaClient, "seoMotifJour" | "contentGenConfig">;

export async function lireJournalMotifs(
  prisma: Pick<PrismaClient, "contentGenConfig">,
): Promise<JournalMotifsJour | null> {
  try {
    const l = await prisma.contentGenConfig.findUnique({ where: { key: CLE_JOURNAL_MOTIFS } });
    const v = l?.value;
    if (typeof v !== "object" || v === null || Array.isArray(v)) return null;
    const o = v as Partial<JournalMotifsJour>;
    if (typeof o.jour !== "string" || typeof o.entrees !== "object" || o.entrees === null)
      return null;
    return {
      jour: o.jour,
      majLe: typeof o.majLe === "string" ? o.majLe : o.jour,
      etatInitial: o.etatInitial === true,
      nouveaux: Array.isArray(o.nouveaux) ? o.nouveaux.filter((x) => typeof x === "string") : [],
      hausses: Array.isArray(o.hausses) ? o.hausses : [],
      entrees: {
        nombre: typeof o.entrees.nombre === "number" ? o.entrees.nombre : 0,
        exemples: Array.isArray(o.entrees.exemples) ? o.entrees.exemples : [],
      },
    };
  } catch {
    return null;
  }
}

export async function lireMotifs(o: {
  readonly prisma: PrismaLecture;
  readonly jours?: number;
  readonly maintenant?: Date;
}): Promise<VueMotifs | null> {
  const maintenant = o.maintenant ?? new Date();
  const depuis = new Date(
    `${iso(new Date(maintenant.getTime() - (o.jours ?? 90) * MS_JOUR))}T00:00:00.000Z`,
  );
  let lignes: Array<{ date: Date; source: string; motif: string; nombre: number }>;
  try {
    lignes = await o.prisma.seoMotifJour.findMany({
      // Les compteurs du relevé Bing quotidien ne sont pas des motifs d'exclusion.
      where: {
        date: { gte: depuis },
        famille: "",
        source: { not: "bing_releve" },
        NOT: LIGNES_ENRICHIES,
      },
      orderBy: [{ date: "asc" }, { motif: "asc" }],
      select: { date: true, source: true, motif: true, nombre: true },
    });
  } catch {
    return null;
  }
  if (lignes.length === 0) return null;

  const serie = (source: string): SerieMotif[] => {
    const m = new Map<string, PointSerie[]>();
    for (const l of lignes) {
      if (l.source !== source) continue;
      const p = m.get(l.motif) ?? [];
      p.push({ date: iso(l.date), nombre: l.nombre });
      m.set(l.motif, p);
    }
    return [...m]
      .map(([code, points]) => ({ code, points }))
      .sort((a, b) => a.code.localeCompare(b.code));
  };
  const inspection = serie("inspection");
  const csv = serie("csv");

  const joursInsp = [...new Set(inspection.flatMap((s) => s.points.map((p) => p.date)))].sort();
  const dernier = joursInsp.at(-1) ?? null;
  const avantDernier = joursInsp.at(-2) ?? null;
  const journal = await lireJournalMotifs(o.prisma);
  const nouveaux = new Set(journal && journal.jour === dernier ? journal.nouveaux : []);

  const valeur = (s: SerieMotif | undefined, jour: string | null): number | null =>
    jour === null ? null : (s?.points.find((p) => p.date === jour)?.nombre ?? null);
  // Total de Google : le dernier export de chaque motif (une série CSV n'a pas un point par jour).
  const dernierCsv = (s: SerieMotif | undefined): number | null => s?.points.at(-1)?.nombre ?? null;

  const codes = new Set([
    ...inspection.map((s) => s.code),
    ...csv.map((s) => s.code).filter((c) => c !== "indexe" && c !== "non_indexe"),
  ]);
  const aujourdHui: LigneMotif[] = [...codes]
    .map((code) => {
      const si = inspection.find((s) => s.code === code);
      const n = valeur(si, dernier);
      const avant = valeur(si, avantDernier);
      return {
        code,
        libelleFr: libelleMotif(code),
        nombre: n,
        nombreGoogle: dernierCsv(csv.find((s) => s.code === code)),
        variation: n !== null && avant !== null ? n - avant : null,
        nouveau: nouveaux.has(code),
      };
    })
    .sort(
      (a, b) =>
        (b.nombre ?? b.nombreGoogle ?? 0) - (a.nombre ?? a.nombreGoogle ?? 0) ||
        a.code.localeCompare(b.code),
    );

  const dernierJourCsv =
    csv
      .flatMap((s) => s.points.map((p) => p.date))
      .sort()
      .at(-1) ?? "";
  return { inspection, csv, aujourdHui, majLe: dernier ?? dernierJourCsv };
}
