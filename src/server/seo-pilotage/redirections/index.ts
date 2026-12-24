/**
 * Redirections 301 « évidentes » (K10) : validation, annulation et lecture. AUCUN mode automatique :
 * `validerRedirection` n'est appelée que par l'action « Valider » d'un administrateur.
 *
 * ÉTEINT PAR DÉFAUT (`SEO_REDIRECTIONS_ENABLED`, site). Jamais de suppression : annuler change l'état.
 * Chaque 301 ouvre une ligne `SeoModification` (type `redirection_301`) sur la page d'ARRIVÉE : le
 * vérificateur O6 la mesure (J+7, J+14, J+28) comme les autres, sans jamais l'annuler lui-même.
 */
import { createHash } from "node:crypto";

import type { PrismaClient } from "../../../../prisma/generated/client";
import { articlesPublies } from "../adaptateur/axion-server-seo-redirections-liste";
import { SITE_URL } from "../adaptateur/axion-lib-seo";
import {
  couplePermis,
  redirectionsSeoActives,
  type RedirectionServie,
} from "../adaptateur/axion-lib-seo-redirections-regles";
import { classer } from "../coherence-plan/analyser";
import { obtenir } from "../coherence-plan/tache";

export const CIBLE_TYPE_REDIRECTION = "redirection_301";
export const PLAFOND_JOUR_301 = 20;
const DETECTEUR = "m";
const CLE_VERROU = "seo_redirections";
const LIMITE_ECRAN = 100;

type Base = Pick<
  PrismaClient,
  | "seoOpportunite"
  | "seoRedirection"
  | "seoModification"
  | "articleTranslation"
  | "$transaction"
  | "$executeRaw"
>;
type Tx = Omit<Base, "$transaction">;

export type MotifRefus =
  | "eteint"
  | "introuvable"
  | "autre_action"
  | "non_permise"
  | "source_vivante"
  | "cible_invalide"
  | "deja_faite"
  | "deja_annulee"
  | "chaine"
  | "plafond";
export type ResultatValidation =
  ({ readonly ok: true } & RedirectionServie) | { readonly ok: false; readonly motif: MotifRefus };

const refus = (motif: MotifRefus): ResultatValidation => ({ ok: false, motif });
const idCible = (source: string): string => createHash("sha256").update(source).digest("hex");
const texte = (v: unknown): string => (typeof v === "string" ? v : "");

export async function validerRedirection(
  deps: {
    readonly prisma: Base;
    readonly env?: Readonly<Record<string, string | undefined>>;
    readonly fetchImpl?: typeof fetch;
    readonly maintenant?: () => Date;
  },
  correctionId: string,
  auteur: string,
): Promise<ResultatValidation> {
  if (!redirectionsSeoActives(deps.env)) return refus("eteint");
  const { prisma } = deps;
  const f = deps.fetchImpl ?? fetch;
  const maintenant = (deps.maintenant ?? (() => new Date()))();
  const ou = { id: correctionId, detecteur: DETECTEUR, etat: "ouverte" };

  const proposition = await prisma.seoOpportunite.findFirst({ where: ou });
  if (!proposition) return refus("introuvable");
  const d = (proposition.details ?? {}) as Record<string, unknown>;
  if (d["action"] !== "redirection_301") return refus("autre_action");
  const source = texte(d["chemin"]);
  const cible = texte(d["cibleProposee"]);
  if (!couplePermis(source, cible)) return refus("non_permise");

  // État RÉEL, relu maintenant : la proposition peut dater d'une semaine.
  const site = SITE_URL.replace(/\/$/, "");
  const [avant, arrivee] = await Promise.all([
    obtenir(f, `${site}${source}`, "GET"),
    obtenir(f, `${site}${cible}`, "GET"),
  ]);
  if (avant.statut !== 404) return refus("source_vivante");
  if (classer(`${site}${cible}`, arrivee, true) !== "ok") return refus("cible_invalide");

  return prisma.$transaction(async (transaction) => {
    const tx = transaction as unknown as Tx;
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${CLE_VERROU}))`;
    const publies = await articlesPublies(tx, [source, cible]);
    if (publies.tous.has(source)) return refus("source_vivante");
    if (!publies.blog.has(cible)) return refus("cible_invalide");

    const voisines = await tx.seoRedirection.findMany({
      where: { OR: [{ source: { in: [source, cible] } }, { cible: source }] },
      select: { source: true, cible: true, etat: true },
    });
    const deja = voisines.find((l) => l.source === source);
    if (deja) return refus(deja.etat === "active" ? "deja_faite" : "deja_annulee");
    if (voisines.some((l) => l.etat === "active" && (l.source === cible || l.cible === source)))
      return refus("chaine");

    const debutJour = new Date(`${maintenant.toISOString().slice(0, 10)}T00:00:00.000Z`);
    const duJour = await tx.seoRedirection.count({ where: { creeLe: { gte: debutJour } } });
    if (duJour >= PLAFOND_JOUR_301) return refus("plafond");

    const prise = await tx.seoOpportunite.updateMany({ where: ou, data: { etat: "traitee" } });
    if (prise.count !== 1) return refus("introuvable");
    const motif = texte(d["motif"]).slice(0, 300) || "introuvable_404";
    await tx.seoRedirection.create({
      data: { source, cible, motif, auteur, etat: "active", creeLe: maintenant },
    });
    await tx.seoModification.create({
      data: {
        cibleType: CIBLE_TYPE_REDIRECTION,
        cibleId: idCible(source),
        url: cible,
        champ: "redirection_301",
        avant: { source, cible: null },
        apres: { source, cible },
        etat: "appliquee",
        origine: "redirection_301",
        raison: motif,
        appliqueeLe: maintenant,
        decidePar: auteur,
      },
    });
    return { ok: true, source, cible } as const;
  });
}

/** Annule une 301 : l'adresse répond de nouveau comme avant. Rend sa source, `null` si déjà annulée. */
export async function annulerRedirection(
  prisma: Base,
  id: string,
  auteur: string,
  maintenant: Date = new Date(),
): Promise<string | null> {
  return prisma.$transaction(async (transaction) => {
    const tx = transaction as unknown as Tx;
    const prise = await tx.seoRedirection.updateMany({
      where: { id, etat: "active" },
      data: { etat: "annulee", annuleeLe: maintenant, annuleePar: auteur },
    });
    if (prise.count !== 1) return null;
    const ligne = await tx.seoRedirection.findUnique({ where: { id }, select: { source: true } });
    if (!ligne) return null;
    await tx.seoModification.updateMany({
      where: {
        cibleType: CIBLE_TYPE_REDIRECTION,
        cibleId: idCible(ligne.source),
        etat: { in: ["appliquee", "mesuree"] },
      },
      data: { etat: "annulee", annuleeLe: maintenant, annulePar: auteur },
    });
    return ligne.source;
  });
}

export interface RedirectionEcran extends RedirectionServie {
  readonly id: string;
  readonly creeLe: string;
  /** Dernier verdict du vérificateur O6 ; `null` = pas encore mesurée. */
  readonly mesure: { readonly etat: string; readonly jour: number } | null;
}

export async function lireRedirectionsEcran(
  prisma: Pick<PrismaClient, "seoRedirection" | "seoModification">,
): Promise<RedirectionEcran[]> {
  const actives = await prisma.seoRedirection.findMany({
    where: { etat: "active" },
    orderBy: { creeLe: "desc" },
    take: LIMITE_ECRAN,
  });
  if (actives.length === 0) return [];
  const mesures = await prisma.seoModification.findMany({
    where: {
      cibleType: CIBLE_TYPE_REDIRECTION,
      cibleId: { in: actives.map((l) => idCible(l.source)) },
    },
    select: { cibleId: true, mesureApres: true },
  });
  const verdicts = new Map(
    mesures.map((m) => [
      m.cibleId,
      (m.mesureApres as { verificateur?: { etat?: unknown; jour?: unknown } } | null)?.verificateur,
    ]),
  );
  return actives.map((l) => {
    const v = verdicts.get(idCible(l.source));
    return {
      id: l.id,
      source: l.source,
      cible: l.cible,
      creeLe: l.creeLe.toISOString().slice(0, 10),
      mesure:
        typeof v?.etat === "string" && typeof v.jour === "number"
          ? { etat: v.etat, jour: v.jour }
          : null,
    };
  });
}
