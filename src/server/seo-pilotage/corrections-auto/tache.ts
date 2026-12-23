/**
 * Corrections automatiques (K10-auto), exécutées par le worker sans PR de code. ÉTEINTES PAR DÉFAUT :
 * `SEO_CORRECTIONS_AUTO_ENABLED="true"` ET `CONTENT_PILOTAGE_SEO="true"`.
 *
 * UNE seule correction aujourd'hui : retirer du plan du site une adresse CASSÉE. Conditions, toutes :
 * proposition « retirer_du_plan » ouverte depuis 24 h, motif objectif (404, redirection, noindex),
 * confirmée par le contrôle du plan de moins de 2 jours, aucun clic sur 90 jours, jamais l'accueil,
 * pas d'arrêt d'urgence, au plus `PLAFOND_JOUR` par jour.
 *
 * Retour arrière : « Écarter » la proposition à l'écran (remise au plan au passage suivant), ou
 * éteindre l'interrupteur (tout revient). Chaque geste est journalisé dans `SeoModification`.
 * La 301 « évidente » n'est PAS faite ici : elle demande une table de redirections lue par le proxy.
 */
import { createHash } from "node:crypto";

import type { PrismaClient } from "../../../../prisma/generated/client";
import { CLE_CONFIG_COHERENCE } from "../coherence-plan/tache";
import { buildStub, estTableAbsente, pilotageSeoActif } from "../interrupteur";
import {
  CLE_PLAN_RETRAITS,
  correctionsAutoActives,
  lireRetraits,
  type RetraitPlan,
} from "@/lib/seo/plan-retraits";

export const DECIDE_PAR_K10 = "k10_auto";
export const CIBLE_TYPE_PLAN = "plan_du_site";
export const CHAMP_RETRAIT = "retrait_du_plan";
/** Plafond de canari (14 premiers jours) ; le plan autorise 20 ensuite. */
export const PLAFOND_JOUR = 5;
export const JOURS_SANS_CLIC = 90;
const AGE_MIN_MS = 24 * 3600 * 1000;
const FRAICHEUR_CONTROLE_MS = 2 * 24 * 3600 * 1000;
const MOTIFS_OBJECTIFS = new Set(["introuvable_404", "redirection", "noindex"]);
const ECARTS_CONFIRMANTS = new Set(["redirection", "noindex_entete", "noindex_meta"]);
/** « statut_non_200 » couvre aussi 5xx, 403 et 429 (panne passagère) : seuls ces codes confirment. */
const STATUTS_DISPARUS = new Set(["404", "410"]);
/** Seuls ces plans passent par le filtre de `app/sitemap.ts` : ailleurs, le retrait serait sans effet. */
const PLAN_FILTRE = /^\/sitemap(\/[^/]+|-blog|-presse)\.xml$/;
const JAMAIS = new Set(["/", "/fr", "/fr/"]);

export interface DepsCorrectionsAuto {
  readonly prisma: Pick<
    PrismaClient,
    "contentGenConfig" | "seoOpportunite" | "seoModification" | "gscPageJour" | "$transaction"
  >;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly maintenant?: () => Date;
}

export type IssueCorrectionsAuto =
  | { readonly issue: "saute"; readonly motif: string }
  | { readonly issue: "fait"; readonly retirees: number; readonly remises: number };

const pathDe = (u: string): string => {
  try {
    return new URL(u).pathname;
  } catch {
    return u;
  }
};

export async function tacheCorrectionsAuto(
  deps: DepsCorrectionsAuto,
): Promise<IssueCorrectionsAuto> {
  const env = deps.env ?? process.env;
  if (!correctionsAutoActives(env) || !pilotageSeoActif(env))
    return { issue: "saute", motif: "eteint" };
  if (buildStub(env)) return { issue: "saute", motif: "stub" };
  const maintenant = (deps.maintenant ?? (() => new Date()))();
  const { prisma } = deps;
  const lire = async (key: string): Promise<unknown> =>
    (await prisma.contentGenConfig.findUnique({ where: { key } }))?.value;

  try {
    const lignes = await prisma.seoOpportunite.findMany({
      where: { detecteur: "m" },
      select: { cible: true, etat: true, creeLe: true, details: true },
    });
    const ecartees = new Set(lignes.filter((l) => l.etat === "ecartee").map((l) => l.cible));
    let retraits = lireRetraits(await lire(CLE_PLAN_RETRAITS));

    const ecrire = (tx: DepsCorrectionsAuto["prisma"], valeur: RetraitPlan[]) => {
      const value = { retraits: valeur.map((r) => ({ ...r })) };
      return tx.contentGenConfig.upsert({
        where: { key: CLE_PLAN_RETRAITS },
        update: { value },
        create: {
          key: CLE_PLAN_RETRAITS,
          value,
          description: "Adresses retirées du plan du site (K10-auto)",
        },
      });
    };

    // Retours arrière d'abord : permis même sous arrêt d'urgence.
    let remises = 0;
    for (const r of retraits.filter((x) => ecartees.has(x.cible))) {
      const reste = retraits.filter((x) => x.chemin !== r.chemin);
      await prisma.$transaction(async (tx) => {
        await ecrire(tx as never, reste);
        await tx.seoModification.updateMany({
          where: { url: r.chemin, champ: CHAMP_RETRAIT, etat: "appliquee" },
          data: { etat: "annulee", annuleeLe: maintenant, annulePar: "ecran" },
        });
      });
      retraits = reste;
      remises += 1;
    }

    const fini = { issue: "fait" as const, remises };
    const arret = (await lire("kill_switch")) as { active?: unknown } | null | undefined;
    if (arret?.active === true) return { ...fini, retirees: 0 };

    const controle = (await lire(CLE_CONFIG_COHERENCE)) as
      | {
          termine?: unknown;
          leJour?: unknown;
          ecarts?: Array<{ url: string; motif: string; detail?: string; sousPlan?: string }>;
        }
      | null
      | undefined;
    const age = maintenant.getTime() - Date.parse(String(controle?.leJour));
    if (controle?.termine !== true || !(age <= FRAICHEUR_CONTROLE_MS))
      return { ...fini, retirees: 0 };
    const casses = new Set(
      (controle.ecarts ?? [])
        .filter(
          (e) =>
            PLAN_FILTRE.test(e.sousPlan ?? "") &&
            (ECARTS_CONFIRMANTS.has(e.motif) ||
              (e.motif === "statut_non_200" && STATUTS_DISPARUS.has(String(e.detail)))),
        )
        .map((e) => pathDe(e.url)),
    );

    const debutJour = new Date(`${maintenant.toISOString().slice(0, 10)}T00:00:00.000Z`);
    const dejaAujourdhui = await prisma.seoModification.count({
      where: { decidePar: DECIDE_PAR_K10, appliqueeLe: { gte: debutJour } },
    });
    const retires = new Set(retraits.map((r) => r.chemin));
    const candidats = lignes.flatMap((l) => {
      const d = l.details as Record<string, unknown> | null;
      const chemin = d?.["chemin"];
      return l.etat === "ouverte" &&
        !ecartees.has(l.cible) &&
        d?.["action"] === "retirer_du_plan" &&
        d["decision"] !== true &&
        MOTIFS_OBJECTIFS.has(String(d["motif"])) &&
        typeof chemin === "string" &&
        !JAMAIS.has(chemin) &&
        !retires.has(chemin) &&
        casses.has(chemin) &&
        maintenant.getTime() - l.creeLe.getTime() >= AGE_MIN_MS
        ? [{ chemin, cible: l.cible, motif: String(d["motif"]) }]
        : [];
    });
    if (candidats.length === 0) return { ...fini, retirees: 0 };

    // Présence d'au moins un clic, pas un total (aucun second calcul des clics).
    const cliquees = new Set(
      (
        await prisma.gscPageJour.findMany({
          where: {
            chemin: { in: candidats.map((c) => c.chemin) },
            date: { gte: new Date(maintenant.getTime() - JOURS_SANS_CLIC * 864e5) },
            clics: { gt: 0 },
          },
          distinct: ["chemin"],
          select: { chemin: true },
        })
      ).map((l) => l.chemin),
    );

    let retirees = 0;
    for (const c of candidats) {
      if (retirees + dejaAujourdhui >= PLAFOND_JOUR) break;
      if (cliquees.has(c.chemin) || retraits.some((r) => r.chemin === c.chemin)) continue;
      const suivant = [
        ...retraits,
        { chemin: c.chemin, cible: c.cible, le: maintenant.toISOString() },
      ];
      await prisma.$transaction(async (tx) => {
        await tx.seoModification.create({
          data: {
            cibleType: CIBLE_TYPE_PLAN,
            cibleId: createHash("sha256").update(c.chemin).digest("hex"),
            url: c.chemin,
            champ: CHAMP_RETRAIT,
            avant: { auPlan: true },
            apres: { auPlan: false },
            etat: "appliquee",
            origine: DECIDE_PAR_K10,
            raison: c.motif,
            appliqueeLe: maintenant,
            decidePar: DECIDE_PAR_K10,
          },
        });
        await ecrire(tx as never, suivant);
      });
      retraits = suivant;
      retirees += 1;
    }
    return { ...fini, retirees };
  } catch (e) {
    if (estTableAbsente(e)) return { issue: "saute", motif: "table_absente" };
    throw e;
  }
}
