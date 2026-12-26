/**
 * Redirections 301 « évidentes » (K10) : validation, annulation et lecture. AUCUN mode automatique :
 * `validerRedirection` n'est appelée que par l'action « Valider » d'un administrateur, et
 * `fusionnerArticle` (O8) que par un geste « Fusionner » confirmé.
 *
 * ÉTEINT PAR DÉFAUT (`SEO_REDIRECTIONS_ENABLED`, site). Jamais de suppression : annuler change l'état.
 * Chaque 301 ouvre une ligne `SeoModification` (type `redirection_301`) sur la page d'ARRIVÉE : le
 * vérificateur O6 la mesure (J+7, J+14, J+28) comme les autres, sans jamais l'annuler lui-même.
 *
 * Fusion (O8) : l'article source est archivé dans la même transaction que la 301, jamais supprimé.
 * `SeoModification.avant.article` garde ses valeurs d'origine : annuler la redirection le remet en ligne.
 * Sa propre mesure en cours est fermée : la baisse de ses clics viendrait de la fusion. De même pour la
 * mesure d'une page du registre des recettes (`page_corrigee`) qui part en 301, fusion ou non.
 */
import { createHash } from "node:crypto";

import type { Prisma, PrismaClient } from "../../../../prisma/generated/client";
import { articlesPublies } from "../adaptateur/axion-server-seo-redirections-liste";
import { SITE_URL } from "../adaptateur/axion-lib-seo";
import {
  couplePermis,
  redirectionsSeoActives,
  type RedirectionServie,
} from "../adaptateur/axion-lib-seo-redirections-regles";
import { resolveArticleRoute } from "../adaptateur/axion-server-content-gen-resolve-article-route";
import { TYPE_CIBLE_ARTICLE } from "../actions/journal";
import type { MesureApresStockee } from "../actions/mesure-tache";
import { TYPE_PAGE_CORRIGEE } from "../actions/types-mesures";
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
  | "article"
  | "articleSlugHistory"
  | "$transaction"
  | "$executeRaw"
>;
type Tx = Omit<Base, "$transaction">;

export type MotifRefus =
  | "eteint"
  | "introuvable"
  | "autre_action"
  | "non_permise"
  | "boucle"
  | "source_vivante"
  | "injoignable"
  | "cible_invalide"
  | "deja_faite"
  | "deja_annulee"
  | "chaine"
  | "plafond";
export type MotifRefusFusion = MotifRefus | "source_absente" | "deja_renomme";
type Resultat<M> =
  ({ readonly ok: true } & RedirectionServie) | { readonly ok: false; readonly motif: M };
export type ResultatValidation = Resultat<MotifRefus>;
export type ResultatFusion = Resultat<MotifRefusFusion>;

const refus = <M extends MotifRefusFusion>(motif: M) => ({ ok: false, motif }) as const;
const idCible = (source: string): string => createHash("sha256").update(source).digest("hex");
const texte = (v: unknown): string => (typeof v === "string" ? v : "");

interface Deps {
  readonly prisma: Base;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly fetchImpl?: typeof fetch;
  readonly maintenant?: () => Date;
}

/** L'arrivée, relue maintenant sur le site : 200 et indexable. */
async function arriveeValide(f: typeof fetch, cible: string): Promise<boolean> {
  const url = `${SITE_URL.replace(/\/$/, "")}${cible}`;
  return classer(url, await obtenir(f, url, "GET"), true) === "ok";
}

/**
 * La partie commune d'une 301, à l'intérieur d'une transaction : verrou, contrôles propres à l'appelant,
 * « déjà faite », chaîne, plafond du jour, puis `prendre` (l'écriture conditionnelle de l'appelant), la
 * ligne et le journal. Tout ce qui échoue après `prendre` lève, donc annule tout.
 */
async function creerRedirection<M extends MotifRefusFusion>(
  prisma: Base,
  e: RedirectionServie & { readonly auteur: string; readonly maintenant: Date },
  propre: {
    readonly controler: (tx: Tx) => Promise<M | null>;
    readonly prendre: (tx: Tx) => Promise<
      | { readonly refus: M }
      | {
          readonly motif: string;
          readonly recette: string;
          readonly avant: Prisma.InputJsonObject;
          readonly apres: Prisma.InputJsonObject;
        }
    >;
  },
): Promise<Resultat<M | MotifRefus>> {
  const { source, cible, auteur, maintenant } = e;
  return prisma.$transaction(async (transaction) => {
    const tx = transaction as unknown as Tx;
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${CLE_VERROU}))`;

    // « Déjà faite » passe avant les contrôles : un second clic ne doit pas se lire comme un autre refus.
    const voisines = await tx.seoRedirection.findMany({
      where: { OR: [{ source: { in: [source, cible] } }, { cible: source }] },
      select: { source: true, cible: true, etat: true },
    });
    const deja = voisines.find((l) => l.source === source);
    if (deja) return refus(deja.etat === "active" ? "deja_faite" : "deja_annulee");
    const empechement = await propre.controler(tx);
    if (empechement) return refus(empechement);
    if (voisines.some((l) => l.etat === "active" && (l.source === cible || l.cible === source)))
      return refus("chaine");

    const debutJour = new Date(`${maintenant.toISOString().slice(0, 10)}T00:00:00.000Z`);
    const duJour = await tx.seoRedirection.count({ where: { creeLe: { gte: debutJour } } });
    if (duJour >= PLAFOND_JOUR_301) return refus("plafond");

    const prise = await propre.prendre(tx);
    if ("refus" in prise) return refus(prise.refus);
    const { motif, recette, avant, apres } = prise;
    await fermerSuivies(tx, { cibleType: TYPE_PAGE_CORRIGEE, url: source }, maintenant);
    await tx.seoRedirection.create({
      data: { source, cible, motif, auteur, etat: "active", creeLe: maintenant },
    });
    await tx.seoModification.create({
      data: {
        cibleType: CIBLE_TYPE_REDIRECTION,
        cibleId: idCible(source),
        url: cible,
        champ: "redirection_301",
        avant,
        apres,
        etat: "appliquee",
        origine: "redirection_301",
        raison: motif,
        recette,
        indicateur: "clics",
        appliqueeLe: maintenant,
        decidePar: auteur,
      },
    });
    return { ok: true, source, cible } as const;
  });
}

/** Deux envois du même administrateur à moins d'une minute : un double clic. */
const DOUBLE_CLIC_MS = 60_000;

/** La 301 que le premier envoi d'un double clic vient de créer, sinon `null`. */
async function premierEnvoi(
  { prisma, maintenant }: Deps,
  correctionId: string,
  auteur: string,
): Promise<ResultatValidation | null> {
  const faite = await prisma.seoOpportunite.findFirst({
    where: { id: correctionId, detecteur: DETECTEUR, etat: "traitee" },
  });
  const d = (faite?.details ?? {}) as Record<string, unknown>;
  const source = texte(d["chemin"]);
  const cible = texte(d["cibleProposee"]);
  if (!source || !cible) return null;
  const ligne = await prisma.seoRedirection.findFirst({
    where: { source, cible, auteur, etat: "active" },
  });
  const t = (maintenant ?? (() => new Date()))();
  if (!ligne || Math.abs(t.getTime() - ligne.creeLe.getTime()) >= DOUBLE_CLIC_MS) return null;
  return { ok: true, source, cible };
}

export async function validerRedirection(
  deps: Deps,
  correctionId: string,
  auteur: string,
): Promise<ResultatValidation> {
  const r = await validerUneFois(deps, correctionId, auteur);
  if (r.ok || r.motif === "eteint") return r;
  return (await premierEnvoi(deps, correctionId, auteur)) ?? r;
}

async function validerUneFois(
  deps: Deps,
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
  if (source && source === cible) return refus("boucle");
  if (!couplePermis(source, cible)) return refus("non_permise");

  // État RÉEL, relu maintenant : la proposition peut dater d'une semaine.
  const site = SITE_URL.replace(/\/$/, "");
  const [avant, arriveeOk] = await Promise.all([
    obtenir(f, `${site}${source}`, "GET"),
    arriveeValide(f, cible),
  ]);
  // Pas de réponse du tout : on ne sait rien de l'adresse, on ne prétend pas qu'elle existe.
  if (avant.statut === null) return refus("injoignable");
  if (avant.statut !== 404) return refus("source_vivante");
  if (!arriveeOk) return refus("cible_invalide");

  return creerRedirection<MotifRefus>(
    prisma,
    { source, cible, auteur, maintenant },
    {
      controler: async (tx) => {
        const publies = await articlesPublies(tx, [source, cible]);
        if (publies.tous.has(source)) return "source_vivante";
        return publies.blog.has(cible) ? null : "cible_invalide";
      },
      prendre: async (tx) => {
        const prise = await tx.seoOpportunite.updateMany({ where: ou, data: { etat: "traitee" } });
        if (prise.count !== 1) return { refus: "introuvable" };
        return {
          motif: texte(d["motif"]).slice(0, 300) || "introuvable_404",
          recette: CIBLE_TYPE_REDIRECTION,
          avant: { source, cible: null },
          apres: { source, cible },
        };
      },
    },
  );
}

const SELECT_ARTICLE = {
  id: true,
  status: true,
  indexationTier: true,
  promotedAt: true,
  updatedAt: true,
  isNews: true,
  templateVariant: true,
  translations: { where: { locale: "fr" }, select: { slug: true }, take: 1 },
} as const;

/** L'adresse `/fr/blog/…` d'un article publié, sinon `null` (brouillon, actualité, guide, sans français). */
async function articleSource(tx: Pick<Base, "article">, id: string) {
  const a = await tx.article.findUnique({ where: { id }, select: SELECT_ARTICLE });
  const slug = a?.translations[0]?.slug;
  if (!a || !slug) return null;
  const publie = a.status === "published" && resolveArticleRoute({ ...a, slug }) === "blog";
  return { ...a, chemin: `/fr/blog/${slug}`, publie };
}

/**
 * Ferme ce que le registre suit encore sur l'article fusionné. Laissée ouverte, sa mesure conclurait
 * « dégradation confirmée » (annulation automatique, disjoncteur) à cause de la fusion. Une
 * proposition en attente expire : la valider rouvrirait une mesure. Reste fermé si la fusion s'annule.
 */
async function fermerMesures(tx: Tx, articleId: string, maintenant: Date): Promise<void> {
  const cible = { cibleType: TYPE_CIBLE_ARTICLE, cibleId: articleId };
  await tx.seoModification.updateMany({
    where: { ...cible, etat: "proposee" },
    data: { etat: "expiree" },
  });
  await fermerSuivies(tx, cible, maintenant);
}

/** Ferme sans conclure les mesures encore ouvertes de `cible`. Une mesure finie n'est pas touchée. */
async function fermerSuivies(
  tx: Tx,
  cible: { readonly cibleType: string; readonly cibleId?: string; readonly url?: string },
  maintenant: Date,
): Promise<void> {
  const suivies = await tx.seoModification.findMany({
    where: { ...cible, etat: { in: ["appliquee", "mesuree"] } },
    select: { id: true, mesureApres: true },
  });
  for (const m of suivies) {
    const deja = m.mesureApres as Partial<MesureApresStockee> | null;
    if (deja?.final === true) continue;
    const fermee: MesureApresStockee = {
      ...deja,
      releves: deja?.releves ?? [],
      verdict: "non_concluant",
      final: true,
      fermee: "fusion",
      mesureeLe: maintenant.toISOString(),
    };
    await tx.seoModification.update({
      where: { id: m.id },
      data: { mesureApres: fermee as never, verdict: fermee.verdict },
    });
  }
}

/**
 * Fusionne un article du blog vers un autre (O8) : archivé et mis hors index, jamais supprimé, et son
 * adresse redirigée en 301. Aucune suppression n'est signalée aux moteurs : la 301 le leur dit.
 */
export async function fusionnerArticle(
  deps: Deps,
  e: { readonly articleId: string; readonly cible: string },
  auteur: string,
): Promise<ResultatFusion> {
  if (!redirectionsSeoActives(deps.env)) return refus("eteint");
  const { prisma } = deps;
  const { articleId, cible } = e;
  const maintenant = (deps.maintenant ?? (() => new Date()))();

  // Lue sans condition de statut : un second clic doit répondre « déjà faite ».
  const trouve = await articleSource(prisma, articleId);
  if (!trouve) return refus("source_absente");
  const source = trouve.chemin;
  if (!couplePermis(source, cible)) return refus("non_permise");
  if (!(await arriveeValide(deps.fetchImpl ?? fetch, cible))) return refus("cible_invalide");

  return creerRedirection<MotifRefusFusion>(
    prisma,
    { source, cible, auteur, maintenant },
    {
      controler: async (tx) => {
        // Renommé : ses anciennes adresses perdraient leur redirection vers lui.
        if ((await tx.articleSlugHistory.count({ where: { articleId } })) > 0)
          return "deja_renomme";
        return (await articlesPublies(tx, [cible])).blog.has(cible) ? null : "cible_invalide";
      },
      prendre: async (tx) => {
        const a = await articleSource(tx, articleId);
        if (!a?.publie || a.chemin !== source) return { refus: "source_absente" };
        const prise = await tx.article.updateMany({
          where: { id: articleId, status: "published" },
          data: {
            status: "archived",
            indexationTier: "tier_3_noindex_nofollow",
            updatedAt: maintenant,
          },
        });
        if (prise.count !== 1) return { refus: "source_absente" };
        await fermerMesures(tx, articleId, maintenant);
        const article: ArticleAvant = {
          id: a.id,
          status: a.status,
          indexationTier: a.indexationTier,
          promotedAt: a.promotedAt?.toISOString() ?? null,
          updatedAt: a.updatedAt.toISOString(),
        };
        return {
          motif: "fusion_article",
          recette: "fusion_article",
          avant: { source, cible: null, article: { ...article } },
          apres: { source, cible, article: { updatedAt: maintenant.toISOString() } },
        };
      },
    },
  );
}

type ArticleAvant = {
  readonly id: string;
  readonly status: Prisma.ArticleUncheckedUpdateInput["status"] & string;
  readonly indexationTier: Prisma.ArticleUncheckedUpdateInput["indexationTier"] & string;
  readonly promotedAt: string | null;
  readonly updatedAt: string;
};
const articleDe = <T>(v: unknown): T | undefined => (v as { article?: T } | null)?.article;

/**
 * Rend à un article fusionné ses quatre valeurs d'origine. La condition porte sur l'état laissé par la
 * fusion : un article remis en ligne ou modifié depuis n'est pas touché. `null` : pas une fusion.
 */
async function restaurerArticle(tx: Tx, source: string): Promise<ArticleApresAnnulation | null> {
  const journal = await tx.seoModification.findFirst({
    where: { cibleType: CIBLE_TYPE_REDIRECTION, cibleId: idCible(source) },
    orderBy: { appliqueeLe: "desc" },
    select: { avant: true, apres: true },
  });
  const avant = articleDe<ArticleAvant>(journal?.avant);
  const apres = articleDe<{ readonly updatedAt: string }>(journal?.apres);
  if (!avant || !apres) return null;
  const rendu = await tx.article.updateMany({
    where: { id: avant.id, status: "archived", updatedAt: new Date(apres.updatedAt) },
    data: {
      status: avant.status,
      indexationTier: avant.indexationTier,
      promotedAt: avant.promotedAt ? new Date(avant.promotedAt) : null,
      updatedAt: new Date(avant.updatedAt),
    },
  });
  if (rendu.count === 1) return "rendu";
  const actuel = await tx.article.findUnique({ where: { id: avant.id }, select: { status: true } });
  return actuel?.status === "published" ? "en_ligne" : "reste_archive";
}

/** `reste_archive` : modifié depuis la fusion, donc pas remis en ligne. À DIRE à l'écran. */
export type ArticleApresAnnulation = "rendu" | "en_ligne" | "reste_archive";
export interface Annulation {
  /** Adresse à purger. */
  readonly source: string;
  /** `null` : redirection simple, aucun article en jeu. */
  readonly article: ArticleApresAnnulation | null;
}

/** Ce que le premier envoi d'un double clic vient d'annuler, relu sans rien écrire ; sinon `null`. */
async function premiereAnnulation(
  tx: Tx,
  id: string,
  auteur: string,
  maintenant: Date,
): Promise<Annulation | null> {
  const l = await tx.seoRedirection.findUnique({
    where: { id },
    select: { source: true, etat: true, annuleeLe: true, annuleePar: true },
  });
  if (l?.etat !== "annulee" || l.annuleePar !== auteur || !l.annuleeLe) return null;
  if (Math.abs(maintenant.getTime() - l.annuleeLe.getTime()) >= DOUBLE_CLIC_MS) return null;
  const journal = await tx.seoModification.findFirst({
    where: { cibleType: CIBLE_TYPE_REDIRECTION, cibleId: idCible(l.source) },
    orderBy: { appliqueeLe: "desc" },
    select: { avant: true },
  });
  const avant = articleDe<ArticleAvant>(journal?.avant);
  if (!avant) return { source: l.source, article: null };
  const a = await tx.article.findUnique({ where: { id: avant.id }, select: { status: true } });
  return { source: l.source, article: a?.status === "published" ? "en_ligne" : "reste_archive" };
}

/**
 * Annule une 301 : l'adresse répond de nouveau comme avant, et l'article d'une fusion revient en ligne.
 * `null` si déjà annulée.
 */
export async function annulerRedirection(
  prisma: Base,
  id: string,
  auteur: string,
  maintenant: Date = new Date(),
): Promise<Annulation | null> {
  return prisma.$transaction(async (transaction) => {
    const tx = transaction as unknown as Tx;
    const prise = await tx.seoRedirection.updateMany({
      where: { id, etat: "active" },
      data: { etat: "annulee", annuleeLe: maintenant, annuleePar: auteur },
    });
    if (prise.count !== 1) return premiereAnnulation(tx, id, auteur, maintenant);
    const ligne = await tx.seoRedirection.findUnique({ where: { id }, select: { source: true } });
    if (!ligne) return null;
    const article = await restaurerArticle(tx, ligne.source);
    await tx.seoModification.updateMany({
      where: {
        cibleType: CIBLE_TYPE_REDIRECTION,
        cibleId: idCible(ligne.source),
        etat: { in: ["appliquee", "mesuree"] },
      },
      data: { etat: "annulee", annuleeLe: maintenant, annulePar: auteur },
    });
    return { source: ligne.source, article };
  });
}

export interface RedirectionEcran extends RedirectionServie {
  readonly id: string;
  readonly creeLe: string;
  /** Vrai si l'annuler remet aussi un article en ligne (O8). */
  readonly fusion: boolean;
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
    select: { cibleId: true, mesureApres: true, avant: true },
  });
  const fusions = new Set(mesures.filter((m) => articleDe(m.avant)).map((m) => m.cibleId));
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
      fusion: fusions.has(idCible(l.source)),
      mesure:
        typeof v?.etat === "string" && typeof v.jour === "number"
          ? { etat: v.etat, jour: v.jour }
          : null,
    };
  });
}
