/**
 * Lecture du bloc « Corrections d'indexation proposées » (onglet Équipe › À valider) : lecture SEULE.
 * `null` = illisible (table absente ou panne) : jamais « aucune » à la place d'un « je ne sais pas ».
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { ACTIONS, type ActionProposee } from "./consignes";
import { DETECTEUR_MOTIFS } from "./tache";
import { redirectionsSeoActives } from "../adaptateur/axion-lib-seo-redirections-regles";
import { exploreesActif } from "../explorees/releve";
import { lireRedirectionsEcran, type RedirectionEcran } from "../redirections";
import {
  CLE_PLAN_RETRAITS,
  correctionsAutoActives,
  lireRetraits,
} from "../adaptateur/axion-lib-seo-plan-retraits";

export interface CorrectionLue {
  readonly id: string;
  readonly action: ActionProposee;
  readonly motif: string;
  readonly famille: string;
  readonly chemin: string;
  readonly preuves: ReadonlyArray<string>;
  readonly cibleProposee: string | null;
  readonly sources: ReadonlyArray<string>;
  readonly decision: boolean;
  readonly priorite: number;
}
export interface VueCorrections {
  readonly ouvertes: ReadonlyArray<CorrectionLue>;
  /** Adresses dont le motif a disparu depuis une proposition validée : à valider dans la Search Console (lecture seule). */
  readonly aRevalider: ReadonlyArray<string>;
  /** Adresses retirées du plan par K10-auto, encore retirées. */
  readonly retirees: ReadonlyArray<{ readonly chemin: string; readonly le: string }>;
  /** Redirections 301 en place. Absent = interrupteur éteint ; `null` = illisible. */
  readonly redirections?: ReadonlyArray<RedirectionEcran> | null;
}

const LIMITE = 100;
const REVALIDER_MAX = 20;

const texte = (v: unknown): string => (typeof v === "string" ? v : "");
const liste = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];

function lire(id: string, priorite: number, d: unknown): CorrectionLue | null {
  if (typeof d !== "object" || d === null || Array.isArray(d)) return null;
  const o = d as Record<string, unknown>;
  const action = (ACTIONS as ReadonlyArray<string>).includes(texte(o["action"]))
    ? (o["action"] as ActionProposee)
    : null;
  if (!action) return null;
  return {
    id,
    action,
    motif: texte(o["motif"]),
    famille: texte(o["famille"]),
    chemin: texte(o["chemin"]),
    preuves: liste(o["preuves"]),
    cibleProposee: texte(o["cibleProposee"]) || null,
    sources: liste(o["sources"]),
    decision: o["decision"] === true,
    priorite,
  };
}

/**
 * O8 allumé : le bloc « Articles que Google a lus sans les garder » propose déjà la même chose, avec un
 * choix. Articles du blog seulement : les autres familles n'ont pas d'autre endroit où apparaître.
 */
const estCouverteParO8 = (c: CorrectionLue): boolean =>
  c.action === "enrichir_ou_fusionner" && c.chemin.startsWith("/fr/blog/");

export async function lireCorrections(
  prisma: Pick<PrismaClient, "seoOpportunite" | "seoUrlConnue"> &
    Partial<Pick<PrismaClient, "contentGenConfig" | "seoRedirection" | "seoModification">>,
  env: Readonly<Record<string, string | undefined>> = process.env,
): Promise<VueCorrections | null> {
  try {
    const derniere = await prisma.seoOpportunite.findFirst({
      where: { detecteur: DETECTEUR_MOTIFS },
      orderBy: { semaine: "desc" },
      select: { semaine: true },
    });
    const ouvertes: CorrectionLue[] = [];
    const o8 = exploreesActif(env);
    if (derniere) {
      const l = await prisma.seoOpportunite.findMany({
        where: { detecteur: DETECTEUR_MOTIFS, etat: "ouverte", semaine: derniere.semaine },
        orderBy: { priorite: "desc" },
        take: LIMITE,
        select: { id: true, priorite: true, details: true },
      });
      for (const x of l) {
        const c = lire(x.id, x.priorite, x.details);
        if (c && !(o8 && estCouverteParO8(c))) ouvertes.push(c);
      }
    }
    // K10-auto : les retraits se lisent dans leur liste, quel que soit l'état de la proposition.
    let retirees: VueCorrections["retirees"] = [];
    if (correctionsAutoActives(env) && prisma.contentGenConfig) {
      const config = await prisma.contentGenConfig.findUnique({
        where: { key: CLE_PLAN_RETRAITS },
      });
      retirees = lireRetraits(config?.value).map((r) => ({ chemin: r.chemin, le: String(r.le) }));
    }
    const validees = await prisma.seoOpportunite.findMany({
      where: { detecteur: DETECTEUR_MOTIFS, etat: "traitee" },
      orderBy: { misAJourLe: "desc" },
      take: LIMITE,
      select: { details: true },
    });
    const chemins = [
      ...new Set(
        validees
          .map((v) => texte((v.details as Record<string, unknown> | null)?.["chemin"]))
          .filter((c) => c.startsWith("/")),
      ),
    ];
    let aRevalider: string[] = [];
    if (chemins.length > 0) {
      const ok = await prisma.seoUrlConnue.findMany({
        where: { chemin: { in: chemins }, dernierCode: "indexe" },
        orderBy: { chemin: "asc" },
        take: REVALIDER_MAX,
        select: { chemin: true },
      });
      aRevalider = ok.map((x) => x.chemin);
    }
    if (!redirectionsSeoActives(env)) return { ouvertes, aRevalider, retirees };
    const { seoRedirection, seoModification } = prisma;
    const redirections =
      seoRedirection && seoModification
        ? await lireRedirectionsEcran({ seoRedirection, seoModification }).catch(() => null)
        : null;
    return { ouvertes, aRevalider, retirees, redirections };
  } catch {
    return null;
  }
}
