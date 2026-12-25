/**
 * Corrections automatiques (K10-auto), exécutées par le worker sans PR de code. ÉTEINTES PAR DÉFAUT :
 * `SEO_CORRECTIONS_AUTO_ENABLED="true"` ET `CONTENT_PILOTAGE_SEO="true"`.
 *
 * UNE seule correction aujourd'hui : retirer du plan du site une adresse CASSÉE. Conditions, toutes :
 * proposition « retirer_du_plan » ouverte de la DERNIÈRE semaine, vieille d'au moins 24 h ; le MÊME
 * motif (404 ou 410, 301 ou 308, noindex) vu par DEUX contrôles du plan terminés à deux jours
 * différents, puis par une relecture juste avant le retrait ; pas de bond du nombre d'écarts ;
 * clics connus et nuls sur 90 jours ; jamais l'accueil ; mode
 * `auto_borne`, disjoncteur fermé, pas d'arrêt d'urgence ; au plus `PLAFOND_JOUR` par jour.
 *
 * Retour arrière : « Remettre au plan » ou « Écarter » à l'écran, remise automatique après deux
 * lectures saines à deux jours différents, ou éteindre l'interrupteur (tout revient). Un retrait non
 * reconfirmé depuis 3 jours est ignoré par le plan. Chaque geste est journalisé dans `SeoModification`.
 * La 301 « évidente » n'est PAS faite ici : elle demande une table de redirections lue par le proxy.
 */
import { createHash } from "node:crypto";

import type { PrismaClient } from "../../../../prisma/generated/client";
import { classer, ECARTS_MAX, type Ecart } from "../coherence-plan/analyser";
import { CLE_CONFIG_COHERENCE, obtenir, type EtatCoherence } from "../coherence-plan/tache";
import { lireDisjoncteur } from "../equipe/disjoncteur";
import { buildStub, estTableAbsente, lireModePilotage, pilotageSeoActif } from "../interrupteur";
import {
  CLE_PLAN_RETRAITS,
  correctionsAutoActives,
  lireRetraits,
  retraitsConfirmes,
  type RetraitPlan,
} from "../adaptateur/axion-lib-seo-plan-retraits";
import { SITE_URL } from "../adaptateur/axion-lib-seo";

export const DECIDE_PAR_K10 = "k10_auto";
export const CIBLE_TYPE_PLAN = "plan_du_site";
export const CHAMP_RETRAIT = "retrait_du_plan";
const DOUBLE_CLIC_MS = 60_000;
/** Plafond de canari (14 premiers jours) ; le plan autorise 20 ensuite. */
export const PLAFOND_JOUR = 5;
export const JOURS_SANS_CLIC = 90;
/** Google publie ses clics avec 2 à 3 jours de retard ; au-delà de 10 jours, le relevé est en panne. */
const JOURS_CLICS_RECENTS = 10;
export const CLE_PLAN_LECTURE = "seo:plan-retraits-lecture";
const CLE_VERROU = "seo_plan_retraits";
const AGE_MIN_MS = 24 * 3600 * 1000;
const FRAICHEUR_CONTROLE_MS = 2 * 24 * 3600 * 1000;
const ECART_LECTURES_MAX_MS = 4 * 24 * 3600 * 1000;
const SEMAINE_MAX_MS = 8 * 24 * 3600 * 1000;
const MOTIFS_OBJECTIFS = new Set(["introuvable_404", "redirection", "noindex"]);
/** Seuls ces plans passent par le filtre de `app/sitemap.ts` : ailleurs, le retrait serait sans effet. */
const PLAN_FILTRE = /^\/sitemap(\/[^/]+|-blog|-presse)\.xml$/;
const JAMAIS = new Set(["/", "/fr", "/fr/"]);

export interface DepsCorrectionsAuto {
  readonly prisma: Pick<
    PrismaClient,
    | "contentGenConfig"
    | "seoOpportunite"
    | "seoModification"
    | "gscPageJour"
    | "$transaction"
    | "$queryRaw"
  >;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly maintenant?: () => Date;
  readonly fetchImpl?: typeof fetch;
  /** Défaut : `lireDisjoncteur`. */
  readonly disjoncte?: (() => Promise<boolean>) | undefined;
  /** Défaut : revalidation interne (origine puis edge). */
  readonly revalider?: (plans: ReadonlyArray<string>) => Promise<void>;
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

/**
 * Motif de retrait confirmé par un écart, ou `null`. Une redirection temporaire (302, 303, 307) ou
 * une panne passagère (5xx, 403, 429) ne confirme rien.
 */
function motifConfirme(motif: string, detail: string | undefined): string | null {
  if (motif === "statut_non_200" && (detail === "404" || detail === "410"))
    return "introuvable_404";
  if (motif === "redirection" && (detail === "301" || detail === "308")) return "redirection";
  if (motif === "noindex_entete" || motif === "noindex_meta") return "noindex";
  return null;
}

type Tx = Pick<
  PrismaClient,
  "contentGenConfig" | "seoModification" | "seoOpportunite" | "$executeRaw"
>;

/** Verrou de la liste des retraits, puis relecture DANS la transaction. */
export async function lireRetraitsVerrouilles(tx: Tx): Promise<RetraitPlan[]> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${CLE_VERROU}))`;
  const ligne = await tx.contentGenConfig.findUnique({ where: { key: CLE_PLAN_RETRAITS } });
  return lireRetraits(ligne?.value);
}

export async function ecrireRetraits(tx: Tx, retraits: RetraitPlan[]): Promise<void> {
  const value = { retraits: retraits.map((r) => ({ ...r })) };
  await tx.contentGenConfig.upsert({
    where: { key: CLE_PLAN_RETRAITS },
    update: { value },
    create: {
      key: CLE_PLAN_RETRAITS,
      value,
      description: "Adresses retirées du plan du site (K10-auto)",
    },
  });
}

export async function journaliserRemise(
  tx: Tx,
  chemin: string,
  annulePar: string,
  maintenant: Date,
): Promise<void> {
  await tx.seoModification.updateMany({
    where: { url: chemin, champ: CHAMP_RETRAIT, etat: "appliquee" },
    data: { etat: "annulee", annuleeLe: maintenant, annulePar },
  });
}

/**
 * « Remettre au plan » à l'écran : indépendant de l'état de la proposition, qui passe « écartée » pour
 * que l'adresse ne soit plus jamais retirée. Rend le sous-plan à revalider, `null` si pas retirée.
 */
export async function remettreAuPlan(
  prisma: Pick<PrismaClient, "$transaction">,
  chemin: string,
  maintenant: Date = new Date(),
): Promise<string | null> {
  return prisma.$transaction(async (tx) => {
    const t = tx as unknown as Tx;
    const liste = await lireRetraitsVerrouilles(t);
    const r = liste.find((x) => x.chemin === chemin);
    if (!r) {
      // Second envoi d'un double clic : la remise vient d'être faite à l'écran, on rend son résultat.
      const faite = await t.seoModification.findFirst({
        where: {
          url: chemin,
          champ: CHAMP_RETRAIT,
          etat: "annulee",
          annulePar: "ecran",
          annuleeLe: { gt: new Date(maintenant.getTime() - DOUBLE_CLIC_MS) },
        },
        select: { id: true },
      });
      return faite ? "/sitemap.xml" : null;
    }
    await ecrireRetraits(
      t,
      liste.filter((x) => x.chemin !== chemin),
    );
    await journaliserRemise(t, chemin, "ecran", maintenant);
    await t.seoOpportunite.updateMany({
      where: { detecteur: "m", cible: r.cible },
      data: { etat: "ecartee" },
    });
    return r.plan ?? "/sitemap.xml";
  });
}

/** Relit une adresse : avant son retrait, puis chaque jour (retirée, elle échappe au contrôle du plan). */
async function relire(f: typeof fetch, r: RetraitPlan): Promise<"saine" | "cassee" | "inconnue"> {
  const url = `${SITE_URL.replace(/\/$/, "")}${r.chemin}`;
  const o = await obtenir(f, url, "GET");
  const motif = classer(url, o, true);
  if (motif === "ok") return "saine";
  const confirme = motifConfirme(motif, String(o.statut));
  return confirme !== null && (!r.motif || confirme === r.motif) ? "cassee" : "inconnue";
}

interface Lecture {
  readonly leJour: string;
  readonly casses: Record<string, string>;
  readonly total: number;
}

function lireLectures(valeur: unknown): Lecture[] {
  const brut = (valeur as { lectures?: unknown } | null | undefined)?.lectures;
  return Array.isArray(brut)
    ? brut.filter((l): l is Lecture => typeof (l as Lecture | null)?.leJour === "string")
    : [];
}

/** Le nombre d'écarts bondit (panne, gabarit cassé) : le contrôle n'est pas digne de confiance. */
function ecartsEnBond(total: number, reference: number[]): boolean {
  if (total >= ECARTS_MAX) return true;
  if (reference.length === 0) return false;
  const tri = [...reference].sort((a, b) => a - b);
  const mediane = tri[Math.floor(tri.length / 2)]!;
  return total > 2 * mediane && total >= mediane + 10;
}

async function revaliderParDefaut(plans: ReadonlyArray<string>): Promise<void> {
  const { revalidateContent } =
    await import("../adaptateur/axion-server-content-gen-shared-revalidate-content");
  await revalidateContent({ paths: plans });
}

export async function tacheCorrectionsAuto(
  deps: DepsCorrectionsAuto,
): Promise<IssueCorrectionsAuto> {
  const env = deps.env ?? process.env;
  if (!correctionsAutoActives(env) || !pilotageSeoActif(env))
    return { issue: "saute", motif: "eteint" };
  if (buildStub(env)) return { issue: "saute", motif: "stub" };
  const maintenant = (deps.maintenant ?? (() => new Date()))();
  const aujourdhui = maintenant.toISOString().slice(0, 10);
  const { prisma } = deps;
  const f = deps.fetchImpl ?? fetch;
  const lire = async (key: string): Promise<unknown> =>
    (await prisma.contentGenConfig.findUnique({ where: { key } }))?.value;
  const plans = new Set<string>();
  const planDe = (r: RetraitPlan): void => {
    if (r.plan) plans.add(r.plan);
  };

  try {
    const lignes = await prisma.seoOpportunite.findMany({
      where: { detecteur: "m" },
      select: { cible: true, etat: true, semaine: true, creeLe: true, details: true },
    });
    const ecartees = new Set(lignes.filter((l) => l.etat === "ecartee").map((l) => l.cible));

    // Retours arrière d'abord : permis même sous arrêt d'urgence ou disjoncteur.
    let remises = 0;
    const lectures = new Map<string, "saine" | "cassee" | "inconnue">();
    const avant = lireRetraits(await lire(CLE_PLAN_RETRAITS));
    for (const r of avant) {
      if (!ecartees.has(r.cible)) lectures.set(r.chemin, await relire(f, r));
    }
    if (avant.length > 0) {
      await prisma.$transaction(async (tx) => {
        remises = 0;
        const t = tx as unknown as Tx;
        const liste: RetraitPlan[] = [];
        for (const r of await lireRetraitsVerrouilles(t)) {
          const lu = lectures.get(r.chemin);
          const { saineLe, ...sansSaine } = r;
          const retour = ecartees.has(r.cible)
            ? "ecran"
            : lu === "saine" && saineLe && saineLe < aujourdhui
              ? DECIDE_PAR_K10
              : // Périmé et toujours pas reconfirmé : le plan l'ignore déjà, la liste doit le dire aussi.
                lu === "inconnue" && retraitsConfirmes([r], maintenant).length === 0
                ? DECIDE_PAR_K10
                : null;
          if (retour) {
            await journaliserRemise(t, r.chemin, retour, maintenant);
            planDe(r);
            remises += 1;
          } else if (lu === "saine") {
            liste.push({ ...r, saineLe: saineLe ?? aujourdhui });
          } else if (lu === "cassee") {
            // Un retrait périmé qui se reconfirme redevient actif : le plan est à régénérer.
            if (retraitsConfirmes([r], maintenant).length === 0) planDe(r);
            liste.push({ ...sansSaine, confirmeLe: maintenant.toISOString() });
          } else liste.push(lu === undefined ? r : sansSaine);
        }
        await ecrireRetraits(t, liste);
      });
    }

    let retirees = 0;
    const fini = async (): Promise<IssueCorrectionsAuto> => {
      if (plans.size > 0) await (deps.revalider ?? revaliderParDefaut)([...plans]);
      return { issue: "fait", remises, retirees };
    };

    const controle = (await lire(CLE_CONFIG_COHERENCE)) as
      Partial<EtatCoherence> | null | undefined;
    const leJour = String(controle?.leJour);
    const age = maintenant.getTime() - Date.parse(leJour);
    if (controle?.termine !== true || !(age <= FRAICHEUR_CONTROLE_MS)) return await fini();

    const ecarts: ReadonlyArray<Ecart> = controle.ecarts ?? [];
    const casses: Record<string, string> = {};
    const planDuChemin = new Map<string, string>();
    for (const e of ecarts) {
      const motif = motifConfirme(e.motif, e.detail);
      // Le retrait se fait par chemin : l'écart d'une adresse à paramètres ne dit rien de la page nue.
      if (!motif || e.url.includes("?") || !PLAN_FILTRE.test(e.sousPlan ?? "")) continue;
      casses[pathDe(e.url)] = motif;
      planDuChemin.set(pathDe(e.url), e.sousPlan!);
    }
    const passees = lireLectures(await lire(CLE_PLAN_LECTURE)).filter((l) => l.leJour < leJour);
    const precedente = passees.at(-1);
    const historique = (controle.historique ?? [])
      .filter((h) => h.leJour !== leJour && !h.incomplet)
      .map((h) => h.ecarts);
    if (
      ecartsEnBond(
        ecarts.length,
        historique.length > 0 ? historique : precedente ? [precedente.total] : [],
      )
    )
      return await fini();
    const value = {
      lectures: [
        ...(precedente ? [{ ...precedente }] : []),
        { leJour, casses, total: ecarts.length },
      ],
    };
    await prisma.contentGenConfig.upsert({
      where: { key: CLE_PLAN_LECTURE },
      update: { value },
      create: {
        key: CLE_PLAN_LECTURE,
        value,
        description: "Deux derniers contrôles du plan lus par K10-auto",
      },
    });
    if (!precedente || Date.parse(leJour) - Date.parse(precedente.leJour) > ECART_LECTURES_MAX_MS)
      return await fini();

    const arret = (await lire("kill_switch")) as { active?: unknown } | null | undefined;
    if (arret?.active === true) return await fini();
    if ((await lireModePilotage(prisma)) !== "auto_borne") return await fini();

    const derniere = Math.max(0, ...lignes.map((l) => l.semaine.getTime()));
    if (maintenant.getTime() - derniere > SEMAINE_MAX_MS) return await fini();
    const dejaRetires = new Set(lireRetraits(await lire(CLE_PLAN_RETRAITS)).map((r) => r.chemin));
    const candidats = lignes.flatMap((l) => {
      const d = l.details as Record<string, unknown> | null;
      const chemin = d?.["chemin"];
      const motif = String(d?.["motif"]);
      return l.etat === "ouverte" &&
        l.semaine.getTime() === derniere &&
        !ecartees.has(l.cible) &&
        d?.["action"] === "retirer_du_plan" &&
        d["decision"] !== true &&
        MOTIFS_OBJECTIFS.has(motif) &&
        typeof chemin === "string" &&
        !JAMAIS.has(chemin) &&
        !dejaRetires.has(chemin) &&
        casses[chemin] === motif &&
        precedente.casses[chemin] === motif &&
        maintenant.getTime() - l.creeLe.getTime() >= AGE_MIN_MS
        ? [{ chemin, cible: l.cible, motif }]
        : [];
    });
    if (candidats.length === 0) return await fini();
    const disjoncte =
      deps.disjoncte ??
      (async () => (await lireDisjoncteur({ prisma, maintenant, env })).declenche);
    if (await disjoncte()) return await fini();

    // Aucun jour récent en base : les clics sont inconnus, pas nuls. Aucun retrait.
    const jourRecent = await prisma.gscPageJour.findFirst({
      where: { date: { gte: new Date(maintenant.getTime() - JOURS_CLICS_RECENTS * 864e5) } },
      select: { id: true },
    });
    if (!jourRecent) return await fini();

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

    const debutJour = new Date(`${aujourdhui}T00:00:00.000Z`);
    for (const c of candidats) {
      if (cliquees.has(c.chemin)) continue;
      if (retirees >= PLAFOND_JOUR) break;
      // Relue juste avant : elle a pu être réparée depuis le contrôle de la nuit.
      const lu = await relire(f, { ...c, le: maintenant.toISOString() });
      if (lu !== "cassee") continue;
      const plan = planDuChemin.get(c.chemin)!;
      const fait = await prisma.$transaction(async (tx) => {
        const t = tx as unknown as Tx;
        const liste = await lireRetraitsVerrouilles(t);
        const duJour = await t.seoModification.count({
          where: { decidePar: DECIDE_PAR_K10, appliqueeLe: { gte: debutJour } },
        });
        // Une proposition écartée entre la lecture et ici ne doit plus être appliquée.
        const ecartee = await t.seoOpportunite.count({
          where: { detecteur: "m", cible: c.cible, etat: "ecartee" },
        });
        if (duJour >= PLAFOND_JOUR || ecartee > 0 || liste.some((r) => r.chemin === c.chemin))
          return false;
        await t.seoModification.create({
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
            recette: "retirer_du_plan",
            appliqueeLe: maintenant,
            decidePar: DECIDE_PAR_K10,
          },
        });
        const le = maintenant.toISOString();
        await ecrireRetraits(t, [
          ...liste,
          { chemin: c.chemin, cible: c.cible, le, motif: c.motif, plan, confirmeLe: le },
        ]);
        return true;
      });
      if (fait) {
        retirees += 1;
        plans.add(plan);
      }
    }
    return await fini();
  } catch (e) {
    if (estTableAbsente(e)) return { issue: "saute", motif: "table_absente" };
    throw e;
  }
}
