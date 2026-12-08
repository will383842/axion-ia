/**
 * Dates de modification RÉELLES (V2-6 a) : suivi des empreintes, branché dans le contrôle de cohérence
 * du plan (V2-1) qui lit DÉJÀ 100 % des pages chaque nuit : aucune requête de plus.
 *
 * Règles (plan K) :
 *  - AMORÇAGE (page jamais vue) : `modifieeLe` = `<lastmod>` déjà annoncé par le plan s'il est passé, sinon
 *    aujourd'hui 00:00 (jour de Paris). JAMAIS `now` à la seconde. `origineDate = amorcage`.
 *  - Empreinte différente ⇒ `empreinteCandidate` + `candidateLe`, RIEN d'autre. Elle est CONFIRMÉE à un relevé
 *    d'un autre jour si la même nouvelle empreinte revient : `empreinte` remplacée, `modifieeLe = candidateLe`,
 *    `origineDate = empreinte`. Une page qui oscille (A/B/A : bloc tournant oublié) n'est jamais datée.
 *  - GARDE GABARIT : si plus de 20 % des pages d'un sous-plan (et au moins 30) ou plus de 300 pages en tout
 *    confirment un changement le même passage, on remplace les empreintes SANS toucher `modifieeLe` et on
 *    le signale une fois (« changement de gabarit ignoré : N pages »).
 *  - `verifieeLe` : `updateMany` par lots de 500.
 *
 * Table absente (fenêtre « deux conteneurs ») : « table_absente », le contrôle du plan continue.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { estTableAbsente } from "../interrupteur";

export const TAILLE_LOT = 500;
export const GABARIT_PART_SOUS_PLAN = 0.2;
export const GABARIT_MIN_PAGES = 30;
export const GABARIT_MAX_TOTAL = 300;

export function empreintesActif(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["SEO_EMPREINTES_ENABLED"] === "true";
}

export interface Releve {
  /** Chemin + requête de la page (clé unique). */
  readonly chemin: string;
  readonly sousPlan: string;
  readonly empreinte: string;
  /** `<lastmod>` annoncé par le plan pour cette page (ISO), s'il y en a un. */
  readonly lastmodAnnonce: string | null;
}

export interface BilanSuivi {
  readonly issue: "fait";
  readonly amorcees: number;
  readonly candidates: number;
  readonly confirmees: number;
  readonly retablies: number;
  /** Pages dont le changement a été ignoré (gabarit) et sous-plans concernés. */
  readonly gabarit: { readonly pages: number; readonly sousPlans: ReadonlyArray<string> } | null;
}
export type IssueSuivi = BilanSuivi | { readonly issue: "saute"; readonly motif: string };

type PrismaEmpreintes = Pick<PrismaClient, "seoPageEmpreinte">;

const lots = <T>(l: ReadonlyArray<T>, n: number): T[][] => {
  const out: T[][] = [];
  for (let i = 0; i < l.length; i += n) out.push(l.slice(i, i + n));
  return out;
};

/** Date d'amorçage : le `lastmod` annoncé s'il est lisible et passé, sinon le début du jour. */
export function dateAmorcage(lastmod: string | null, jour: Date, maintenant: Date): Date {
  if (lastmod) {
    const t = Date.parse(lastmod);
    if (!Number.isNaN(t) && t <= maintenant.getTime()) return new Date(t);
  }
  return jour;
}

export async function appliquerReleves(
  prisma: PrismaEmpreintes,
  releves: ReadonlyArray<Releve>,
  o: { readonly jour: Date; readonly maintenant: Date },
): Promise<IssueSuivi> {
  try {
    const parChemin = new Map<string, Releve>();
    for (const r of releves) parChemin.set(r.chemin, r);
    const liste = [...parChemin.values()];

    const existants = new Map<
      string,
      {
        chemin: string;
        empreinte: string;
        empreinteCandidate: string | null;
        candidateLe: Date | null;
      }
    >();
    for (const lot of lots(liste, TAILLE_LOT)) {
      const rows = await prisma.seoPageEmpreinte.findMany({
        where: { chemin: { in: lot.map((r) => r.chemin) } },
        select: { chemin: true, empreinte: true, empreinteCandidate: true, candidateLe: true },
      });
      for (const e of rows) existants.set(e.chemin, e);
    }

    const aCreer: Releve[] = [];
    const aConfirmer: Array<{ r: Releve; candidateLe: Date }> = [];
    const aProposer: Releve[] = [];
    const aRetablir: Releve[] = [];
    for (const r of liste) {
      const e = existants.get(r.chemin);
      if (!e) {
        aCreer.push(r);
      } else if (e.empreinte === r.empreinte) {
        if (e.empreinteCandidate !== null) aRetablir.push(r); // oscillation A/B/A : jamais datée
      } else if (
        e.empreinteCandidate === r.empreinte &&
        e.candidateLe !== null &&
        e.candidateLe.getTime() < o.jour.getTime()
      ) {
        aConfirmer.push({ r, candidateLe: e.candidateLe });
      } else if (e.empreinteCandidate !== r.empreinte) {
        aProposer.push(r);
      }
    }

    // Garde gabarit : sur les confirmations de CE passage.
    const vusParSousPlan = new Map<string, number>();
    for (const r of liste)
      vusParSousPlan.set(r.sousPlan, (vusParSousPlan.get(r.sousPlan) ?? 0) + 1);
    const confirmeesParSousPlan = new Map<string, number>();
    for (const { r } of aConfirmer) {
      confirmeesParSousPlan.set(r.sousPlan, (confirmeesParSousPlan.get(r.sousPlan) ?? 0) + 1);
    }
    const sousPlansGabarit = new Set<string>();
    for (const [sp, n] of confirmeesParSousPlan) {
      const vues = vusParSousPlan.get(sp) ?? 0;
      if (vues >= GABARIT_MIN_PAGES && n / vues > GABARIT_PART_SOUS_PLAN) sousPlansGabarit.add(sp);
    }
    const toutIgnorer = aConfirmer.length > GABARIT_MAX_TOTAL;
    const ignorees: Array<{ r: Releve }> = [];
    const vraies: Array<{ r: Releve; candidateLe: Date }> = [];
    for (const c of aConfirmer) {
      if (toutIgnorer || sousPlansGabarit.has(c.r.sousPlan)) ignorees.push(c);
      else vraies.push(c);
    }

    // Écritures.
    for (const lot of lots(aCreer, TAILLE_LOT)) {
      await prisma.seoPageEmpreinte.createMany({
        data: lot.map((r) => ({
          chemin: r.chemin,
          sousPlan: r.sousPlan,
          empreinte: r.empreinte,
          modifieeLe: dateAmorcage(r.lastmodAnnonce, o.jour, o.maintenant),
          origineDate: "amorcage",
          verifieeLe: o.jour,
        })),
        skipDuplicates: true,
      });
    }
    for (const r of aProposer) {
      await prisma.seoPageEmpreinte.update({
        where: { chemin: r.chemin },
        data: { empreinteCandidate: r.empreinte, candidateLe: o.maintenant },
      });
    }
    for (const { r, candidateLe } of vraies) {
      await prisma.seoPageEmpreinte.update({
        where: { chemin: r.chemin },
        data: {
          empreinte: r.empreinte,
          empreinteCandidate: null,
          candidateLe: null,
          modifieeLe: candidateLe,
          origineDate: "empreinte",
        },
      });
    }
    for (const { r } of ignorees) {
      await prisma.seoPageEmpreinte.update({
        where: { chemin: r.chemin },
        data: { empreinte: r.empreinte, empreinteCandidate: null, candidateLe: null },
      });
    }
    for (const r of aRetablir) {
      await prisma.seoPageEmpreinte.update({
        where: { chemin: r.chemin },
        data: { empreinteCandidate: null, candidateLe: null },
      });
    }
    for (const lot of lots(liste, TAILLE_LOT)) {
      await prisma.seoPageEmpreinte.updateMany({
        where: { chemin: { in: lot.map((r) => r.chemin) }, verifieeLe: { lt: o.jour } },
        data: { verifieeLe: o.jour },
      });
    }

    return {
      issue: "fait",
      amorcees: aCreer.length,
      candidates: aProposer.length,
      confirmees: vraies.length,
      retablies: aRetablir.length,
      gabarit:
        ignorees.length > 0
          ? {
              pages: ignorees.length,
              sousPlans: [...new Set(ignorees.map(({ r }) => r.sousPlan))].slice(0, 5),
            }
          : null,
    };
  } catch (e) {
    if (estTableAbsente(e)) return { issue: "saute", motif: "table_absente" };
    throw e;
  }
}
