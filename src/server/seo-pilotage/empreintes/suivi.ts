/**
 * Dates de modification RÉELLES (V2-6 a) : suivi des empreintes, branché dans le contrôle de cohérence
 * du plan (V2-1) qui lit DÉJÀ 100 % des pages chaque nuit : aucune requête de plus.
 *
 * Règles (plan K) :
 *  - AMORÇAGE (page jamais vue) : `modifieeLe` = `<lastmod>` déjà annoncé par le plan s'il est passé, sinon
 *    aujourd'hui 00:00 (jour de Paris). JAMAIS `now` à la seconde. `origineDate = amorcage`.
 *  - Empreinte différente ⇒ `empreinteCandidate` + `candidateLe`, RIEN d'autre. Elle est CONFIRMÉE à un relevé
 *    d'un autre jour si la même nouvelle empreinte revient : `empreinte` remplacée, `modifieeLe = candidateLe` (l'HORODATAGE du premier relevé, à la seconde — pas le début du jour : le plan dit « jour du premier relevé », la précision est volontaire et évite les lots « même seconde »),
 *    `origineDate = empreinte`. Une page qui oscille (A/B/A : bloc tournant oublié) n'est jamais datée.
 *  - GARDE GABARIT, comptée PAR JOUR (le contrôle V2-1 tourne en plusieurs passages par nuit) : si plus de
 *    20 % des pages d'un sous-plan (et au moins 30) ou plus de 300 pages en tout confirment un changement
 *    le même JOUR (cumul des passages, relu dans `ContentGenConfig` « seo-empreintes-jour »), on remplace les empreintes SANS toucher `modifieeLe` et on
 *    le signale une fois (« changement de gabarit ignoré : N pages »).
 *    NUIT SAUTÉE : les candidates en attente sont comptées même si un ou plusieurs relevés manquent (voir
 *    `debutAttente`). NUIT INCOMPLÈTE : les pages du sous-plan vues changées au plus tard la nuit où le gabarit
 *    est reconnu, mais confirmées après, sont ignorées aussi (`CumulJour.gabarits`), même sous le seuil.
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
/** Une page que les relevés n'atteignent plus depuis ce délai (sortie du plan) ne compte plus en attente. */
export const ATTENTE_MAX_JOURS = 7;
const MS_JOUR = 24 * 3_600_000;
/** Clé de `CumulJour.gabarits` quand le seuil global est dépassé. */
const TOUS_LES_SOUS_PLANS = "*";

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

/** `contentGenConfig` porte le cumul du jour ; absent (tests, appel isolé), la garde ne voit que l'appel. */
type PrismaEmpreintes = Pick<PrismaClient, "seoPageEmpreinte"> &
  Partial<Pick<PrismaClient, "contentGenConfig">>;

export const CLE_CUMUL_JOUR = "seo-empreintes-jour";

/** Confirmations DÉJÀ traitées (datées ou ignorées) par les passages précédents du même jour. */
interface CumulJour {
  readonly jour: string;
  readonly total: number;
  readonly confirmees: Readonly<Record<string, number>>;
  /** Dernier jour (AAAA-MM-JJ) où un changement de gabarit a été reconnu, par sous-plan. Gardé d'un jour à l'autre. */
  readonly gabarits: Readonly<Record<string, string>>;
}

async function lireCumul(prisma: PrismaEmpreintes, jour: string): Promise<CumulJour> {
  const vide: CumulJour = { jour, total: 0, confirmees: {}, gabarits: {} };
  if (!prisma.contentGenConfig) return vide;
  const ligne = await prisma.contentGenConfig.findUnique({ where: { key: CLE_CUMUL_JOUR } });
  const v = ligne?.value as Partial<CumulJour> | null | undefined;
  const gabarits = v?.gabarits ?? {};
  if (!v || v.jour !== jour) return { ...vide, gabarits }; // jour précédent : on repart de zéro
  return {
    jour,
    total: typeof v.total === "number" ? v.total : 0,
    confirmees: v.confirmees ?? {},
    gabarits,
  };
}

async function ecrireCumul(prisma: PrismaEmpreintes, c: CumulJour): Promise<void> {
  if (!prisma.contentGenConfig) return;
  const value = {
    jour: c.jour,
    total: c.total,
    confirmees: c.confirmees,
    gabarits: c.gabarits,
  };
  await prisma.contentGenConfig.upsert({
    where: { key: CLE_CUMUL_JOUR },
    create: { key: CLE_CUMUL_JOUR, value, description: "V2-6 : cumul du jour de la garde gabarit" },
    update: { value },
  });
}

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

/**
 * Depuis quand une page doit avoir été relevée pour que sa candidate compte : `ATTENTE_MAX_JOURS` avant le
 * DERNIER relevé d'avant ce soir. Partir d'« hier » faisait disparaître du compte toutes les candidates dès
 * qu'une nuit manquait : la garde ne voyait plus le changement de gabarit et chaque page était datée.
 */
async function debutAttente(prisma: PrismaEmpreintes, jour: Date): Promise<Date> {
  const r = await prisma.seoPageEmpreinte.aggregate({
    where: { verifieeLe: { lt: jour } },
    _max: { verifieeLe: true },
  });
  const dernier = r._max.verifieeLe ?? jour;
  return new Date(dernier.getTime() - ATTENTE_MAX_JOURS * MS_JOUR);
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
        verifieeLe: Date;
      }
    >();
    for (const lot of lots(liste, TAILLE_LOT)) {
      const rows = await prisma.seoPageEmpreinte.findMany({
        where: { chemin: { in: lot.map((r) => r.chemin) } },
        select: {
          chemin: true,
          empreinte: true,
          empreinteCandidate: true,
          candidateLe: true,
          verifieeLe: true,
        },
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

    // Garde gabarit : sur le JOUR ENTIER, pas sur la tranche de ce passage. Le contrôle V2-1 lit 100 % des pages
    // en plusieurs passages ; les confirmations POSSIBLES de la nuit = les candidates en attente en base
    // (relues avant d'écrire, donc celles de toutes les tranches) + ce que les passages précédents du jour
    // ont déjà traité (cumul en `ContentGenConfig`).
    const jourTxt = o.jour.toISOString().slice(0, 10);
    const cumulAvant = await lireCumul(prisma, jourTxt);
    const depuis = await debutAttente(prisma, o.jour);
    const enAttente = await prisma.seoPageEmpreinte.groupBy({
      by: ["sousPlan"],
      // Une candidate « morte » (page sortie du plan, plus jamais relevée) ne doit pas gonfler le total et
      // éteindre la datation chaque nuit.
      where: {
        empreinteCandidate: { not: null },
        candidateLe: { lt: o.jour },
        verifieeLe: { gte: depuis },
      },
      _count: { _all: true },
    });
    const lignesParSousPlan = await prisma.seoPageEmpreinte.groupBy({
      by: ["sousPlan"],
      _count: { _all: true },
    });
    const pages: Record<string, number> = {};
    for (const g of lignesParSousPlan) pages[g.sousPlan ?? ""] = g._count._all;
    const possibles: Record<string, number> = { ...cumulAvant.confirmees };
    let totalJour = cumulAvant.total;
    for (const g of enAttente) {
      const sp = g.sousPlan ?? "";
      possibles[sp] = (possibles[sp] ?? 0) + g._count._all;
      totalJour += g._count._all;
    }
    // Page relue ce soir après une très longue absence : hors de `enAttente`, mais elle confirme bien.
    for (const { r } of aConfirmer) {
      if (existants.get(r.chemin)!.verifieeLe.getTime() >= depuis.getTime()) continue;
      possibles[r.sousPlan] = (possibles[r.sousPlan] ?? 0) + 1;
      totalJour += 1;
    }
    const sousPlansGabarit = new Set<string>();
    for (const [sp, n] of Object.entries(possibles)) {
      const nbPages = pages[sp] ?? 0;
      if (nbPages >= GABARIT_MIN_PAGES && n / nbPages > GABARIT_PART_SOUS_PLAN)
        sousPlansGabarit.add(sp);
    }
    const toutIgnorer = totalJour > GABARIT_MAX_TOTAL;
    const gabarits: Record<string, string> = { ...cumulAvant.gabarits };
    for (const sp of sousPlansGabarit) gabarits[sp] = jourTxt;
    if (toutIgnorer) gabarits[TOUS_LES_SOUS_PLANS] = jourTxt;
    /** Changement vu au plus tard le jour où le gabarit du sous-plan a été reconnu : même changement. */
    const queueDeGabarit = (sousPlan: string, candidateLe: Date): boolean =>
      [gabarits[sousPlan], gabarits[TOUS_LES_SOUS_PLANS]].some(
        (j) => j !== undefined && candidateLe.getTime() < Date.parse(j) + MS_JOUR,
      );
    const confirmeesJour: Record<string, number> = { ...cumulAvant.confirmees };
    for (const { r } of aConfirmer)
      confirmeesJour[r.sousPlan] = (confirmeesJour[r.sousPlan] ?? 0) + 1;
    await ecrireCumul(prisma, {
      jour: jourTxt,
      total: cumulAvant.total + aConfirmer.length,
      confirmees: confirmeesJour,
      gabarits,
    });
    const ignorees: Array<{ r: Releve }> = [];
    const vraies: Array<{ r: Releve; candidateLe: Date }> = [];
    for (const c of aConfirmer) {
      if (
        toutIgnorer ||
        sousPlansGabarit.has(c.r.sousPlan) ||
        queueDeGabarit(c.r.sousPlan, c.candidateLe)
      )
        ignorees.push(c);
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
