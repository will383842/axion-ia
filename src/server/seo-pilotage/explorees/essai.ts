/**
 * O8-3 : démarrer, décider, arrêter. L'état vit dans `ContentGenConfig` (clé `seo:o8-essai`), sans
 * migration ; chaque écriture relit l'état dans une transaction, sous un verrou consultatif.
 *
 * Rien n'est automatique et rien ici n'appelle l'IA : chaque fonction répond à UN clic d'administrateur.
 * Rien ne vient du formulaire, sauf l'identifiant : la cible d'une fusion est celle figée au départ.
 *
 * ÉTEINT PAR DÉFAUT : sans `SEO_EXPLOREES_ENABLED="true"` exact, refus avant toute lecture.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { redirectionsSeoActives } from "../adaptateur/axion-lib-seo-redirections-regles";
import { hashTexte } from "../actions/journal";
import type { Communes } from "../articles-ville/releve";
import {
  estSecondEnvoi,
  noterPremierSucces,
  type Geste,
  type RedisDoubleClic,
} from "../double-clic";
import { fusionnerArticle, type MotifRefusFusion } from "../redirections";
import { communesDuSite } from "./communes";
import {
  A_TRAITER_MIN,
  avecRedirections,
  calendrierEssai,
  ESSAIS_GARDES,
  lireEssais,
  tirerEssai,
  type ArticleEssai,
  type EssaiO8,
  type GesteEssai,
  type ResultatFige,
} from "./modele";
import { chargerExplorees, exploreesActif } from "./releve";

export const CLE_ESSAI = "seo:o8-essai";
const CLE_VERROU = "seo_o8_essai";

type Env = Readonly<Record<string, string | undefined>>;
type Lecteur = Pick<PrismaClient, "contentGenConfig" | "seoRedirection">;
type Tx = Lecteur & Pick<PrismaClient, "articleTranslation" | "$executeRaw">;
type Base = Tx & Pick<PrismaClient, "$transaction">;

export interface DepsGeste<P = Base> {
  readonly prisma: P;
  readonly env?: Env;
  readonly maintenant?: () => Date;
}

type RefusEssai = "eteint" | "illisible" | "aucun_essai";
type RefusGeste = RefusEssai | "gestes_fermes" | "refuse" | "deja_decide";

const heure = (d: { readonly maintenant?: () => Date }): Date =>
  (d.maintenant ?? (() => new Date()))();

const DOUBLE_CLIC_MS = 60_000;

/** Deux envois du même administrateur à moins d'une minute : un double clic. */
const doubleClic = (le: string, par: string, auteur: string, maintenant: Date): boolean =>
  par === auteur && Math.abs(maintenant.getTime() - Date.parse(le)) < DOUBLE_CLIC_MS;

/** Le dernier essai, fusions lues dans les redirections. `null` : aucun essai. */
export async function lireDernierEssai(
  prisma: Lecteur,
): Promise<{ readonly essais: EssaiO8[]; readonly dernier: EssaiO8 | null } | "illisible"> {
  const ligne = await prisma.contentGenConfig.findUnique({ where: { key: CLE_ESSAI } });
  const essais = lireEssais(ligne?.value);
  if (!essais) return "illisible";
  const e = essais.at(-1);
  if (!e) return { essais, dernier: null };
  const sources = e.articles.filter((a) => a.action === "fusionner").map((a) => a.chemin);
  const redirections = sources.length
    ? await prisma.seoRedirection.findMany({
        where: { source: { in: sources } },
        select: { source: true, etat: true, creeLe: true, auteur: true },
      })
    : [];
  return { essais, dernier: avecRedirections(e, redirections) };
}

async function ecrire(tx: Tx, essais: ReadonlyArray<EssaiO8>, auteur: string): Promise<void> {
  const value = { essais: essais.slice(-ESSAIS_GARDES) } as never;
  await tx.contentGenConfig.upsert({
    where: { key: CLE_ESSAI },
    create: {
      key: CLE_ESSAI,
      value,
      description: "Essai O8 (articles explorés)",
      updatedBy: auteur,
    },
    update: { value, updatedBy: auteur },
  });
}

/** Transaction sous verrou : ce que `f` lit ne peut pas changer avant ce qu'elle écrit. */
function sousVerrou<T>(prisma: Base, f: (tx: Tx) => Promise<T>): Promise<T> {
  return prisma.$transaction(async (transaction) => {
    const tx = transaction as unknown as Tx;
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${CLE_VERROU}))`;
    return f(tx);
  });
}

export type IssueDemarrage =
  RefusEssai | "demarre" | "deja_en_cours" | "releve_indisponible" | "trop_peu";

/** Recalcule tout côté serveur, fige la liste et tire les témoins. Rien ne change sur le site. */
export async function demarrerEssai(
  deps: DepsGeste<PrismaClient> & {
    readonly charger?: typeof chargerExplorees;
    readonly communes?: () => Promise<Communes>;
  },
  themeId: string,
  auteur: string,
): Promise<IssueDemarrage> {
  const env = deps.env ?? process.env;
  if (!exploreesActif(env)) return "eteint";
  const maintenant = heure(deps);
  // Le calcul (quelques secondes) se fait avant la transaction ; l'état, lui, est relu dedans.
  const communes = await (deps.communes ?? communesDuSite)();
  const releve = await (deps.charger ?? chargerExplorees)(deps.prisma, env, communes, maintenant);
  if (!releve) return "releve_indisponible";
  const duTheme = releve.articles.filter((a) => a.themeId === themeId);
  if (duTheme.filter((a) => a.action !== "laisser").length < A_TRAITER_MIN) return "trop_peu";
  const nouveau = tirerEssai(duTheme, {
    themeId,
    themeNom: releve.themes.find((t) => t.id === themeId)?.nom ?? themeId,
    demarreLe: maintenant.toISOString(),
    demarrePar: auteur,
  });
  return sousVerrou(deps.prisma, async (tx) => {
    const lu = await lireDernierEssai(tx);
    if (lu === "illisible") return "illisible";
    const d = lu.dernier;
    if (d && calendrierEssai(d, maintenant).enCours) {
      const meme =
        d.themeId === themeId && doubleClic(d.demarreLe, d.demarrePar, auteur, maintenant);
      return meme ? "demarre" : "deja_en_cours";
    }
    await ecrire(tx, [...lu.essais, nouveau], auteur);
    return "demarre";
  });
}

type Trouve = {
  readonly essais: EssaiO8[];
  readonly essai: EssaiO8;
  readonly article: ArticleEssai;
};

/** L'article d'un geste permis : traité, pas encore décidé, essai ouvert. Sinon, le motif du refus. */
async function trouver(
  prisma: Lecteur,
  articleId: string,
  action: ArticleEssai["action"] | null,
  maintenant: Date,
): Promise<Trouve | RefusGeste> {
  const lu = await lireDernierEssai(prisma);
  if (lu === "illisible") return "illisible";
  const essai = lu.dernier;
  if (!essai) return "aucun_essai";
  const article = essai.articles.find((a) => a.articleId === articleId);
  if (article?.groupe !== "traite" || (action && article.action !== action)) return "refuse";
  if (article.geste) return "deja_decide";
  if (!calendrierEssai(essai, maintenant).gestesOuverts) return "gestes_fermes";
  return { essais: lu.essais, essai, article };
}

/** Note un geste sur le dernier essai STOCKÉ, si c'est bien celui de `demarreLe`. */
async function noter(
  tx: Tx,
  essais: ReadonlyArray<EssaiO8>,
  demarreLe: string,
  articleId: string,
  geste: GesteEssai,
): Promise<void> {
  const e = essais.at(-1);
  if (!e || e.demarreLe !== demarreLe) return;
  const articles = e.articles.map((a) => (a.articleId === articleId ? { ...a, geste } : a));
  await ecrire(tx, [...essais.slice(0, -1), { ...e, articles }], geste.par);
}

async function decider<R extends string>(
  deps: DepsGeste,
  articleId: string,
  auteur: string,
  action: ArticleEssai["action"] | null,
  etat: "enrichi" | "ecarte",
  controler?: (tx: Tx, a: ArticleEssai) => Promise<R | null>,
): Promise<RefusGeste | R | "enrichi" | "ecarte"> {
  if (!exploreesActif(deps.env ?? process.env)) return "eteint";
  const maintenant = heure(deps);
  return sousVerrou(deps.prisma, async (tx) => {
    const t = await trouver(tx, articleId, action, maintenant);
    if (t === "deja_decide") {
      const lu = await lireDernierEssai(tx);
      const g =
        lu === "illisible"
          ? undefined
          : lu.dernier?.articles.find((a) => a.articleId === articleId)?.geste;
      // Le même geste redemandé aussitôt : on rend le résultat du premier envoi, sans rien écrire.
      return g?.etat === etat && doubleClic(g.le, g.par, auteur, maintenant) ? etat : t;
    }
    if (typeof t === "string") return t;
    const refus = await controler?.(tx, t.article);
    if (refus) return refus;
    await noter(tx, t.essais, t.essai.demarreLe, articleId, {
      etat,
      le: maintenant.toISOString(),
      par: auteur,
    });
    return etat;
  });
}

const corpsActuel = (prisma: Pick<PrismaClient, "articleTranslation">, articleId: string) =>
  prisma.articleTranslation.findFirst({
    where: { articleId, locale: "fr" },
    select: { body: true, slug: true },
  });

/** « C'est enrichi » : refusé si le texte est celui du départ. */
export const marquerEnrichi = (deps: DepsGeste, articleId: string, auteur: string) =>
  decider(deps, articleId, auteur, "enrichir", "enrichi", async (tx, a) => {
    const t = await corpsActuel(tx, articleId);
    return t && hashTexte(t.body) !== a.hashCorps ? null : ("texte_inchange" as const);
  });

export const ecarterArticle = (deps: DepsGeste, articleId: string, auteur: string) =>
  decider(deps, articleId, auteur, null, "ecarte");

export type IssueReecriture =
  | { readonly issue: "ok"; readonly slug: string; readonly jobId: string }
  | { readonly issue: RefusGeste };

/** Contrôle seulement : l'appelant enfile. `jobId` fixe : un second clic n'enfile pas deux fois. */
export async function articleAReecrire(
  deps: DepsGeste<Lecteur & Pick<PrismaClient, "articleTranslation">>,
  articleId: string,
): Promise<IssueReecriture> {
  if (!exploreesActif(deps.env ?? process.env)) return { issue: "eteint" };
  const t = await trouver(deps.prisma, articleId, "enrichir", heure(deps));
  if (typeof t === "string") return { issue: t };
  const slug = (await corpsActuel(deps.prisma, articleId))?.slug;
  if (!slug) return { issue: "refuse" };
  return { issue: "ok", slug, jobId: `maj-o8-${Date.parse(t.essai.demarreLe)}-${articleId}` };
}

export type IssueFusion =
  | { readonly issue: "fusionne"; readonly source: string; readonly cible: string }
  | { readonly issue: "refus_fusion"; readonly motif: MotifRefusFusion }
  | { readonly issue: RefusGeste | "redirections_eteintes" };

/**
 * Fusionne vers la cible figée. Fusion et essai s'écrivent en deux temps : si la fusion est déjà en
 * place (essai non écrit, double clic), rien n'est refait et l'essai est mis à jour.
 */
export async function fusionnerDansEssai(
  deps: DepsGeste<PrismaClient> & { readonly fusionner?: typeof fusionnerArticle },
  articleId: string,
  auteur: string,
): Promise<IssueFusion> {
  const env = deps.env ?? process.env;
  if (!exploreesActif(env)) return { issue: "eteint" };
  if (!redirectionsSeoActives(env)) return { issue: "redirections_eteintes" };
  const { prisma } = deps;
  const maintenant = heure(deps);

  const constater = (): Promise<IssueFusion | null> =>
    sousVerrou(prisma, async (tx) => {
      const lu = await lireDernierEssai(tx);
      if (lu === "illisible" || !lu.dernier) return null;
      const a = lu.dernier.articles.find((x) => x.articleId === articleId);
      if (a?.geste?.etat !== "fusionne" || !a.cible) return null;
      await noter(tx, lu.essais, lu.dernier.demarreLe, articleId, a.geste);
      return { issue: "fusionne", source: a.chemin, cible: a.cible.chemin };
    });

  const t = await trouver(prisma, articleId, "fusionner", maintenant);
  if (t === "deja_decide") return (await constater()) ?? { issue: t };
  if (typeof t === "string") return { issue: t };
  const cible = t.article.cible;
  if (!cible) return { issue: "refuse" };

  const r = await (deps.fusionner ?? fusionnerArticle)(
    { prisma, env, maintenant: () => maintenant },
    { articleId, cible: cible.chemin },
    auteur,
  );
  if (!r.ok) {
    const deja = r.motif === "deja_faite" ? await constater() : null;
    return deja ?? { issue: "refus_fusion", motif: r.motif };
  }
  await sousVerrou(prisma, async (tx) => {
    const lu = await lireDernierEssai(tx);
    if (lu === "illisible") return;
    await noter(tx, lu.essais, t.essai.demarreLe, articleId, {
      etat: "fusionne",
      le: maintenant.toISOString(),
      par: auteur,
    });
  });
  return { issue: "fusionne", source: r.source, cible: r.cible };
}

/**
 * Fige le résultat définitif du dernier essai : après J+35, on peut modifier les témoins ou annuler une
 * fusion sans qu'il bouge. Le premier écrit gagne ; rend celui qui est en base. N'agit pas sur le site.
 */
export function figerResultat(
  prisma: Base,
  demarreLe: string,
  resultat: ResultatFige,
): Promise<ResultatFige | null> {
  return sousVerrou(prisma, async (tx) => {
    const lu = await lireDernierEssai(tx);
    const e = lu === "illisible" ? undefined : lu.essais.at(-1);
    if (lu === "illisible" || !e || e.demarreLe !== demarreLe) return null;
    if (e.fige) return e.fige;
    await ecrire(tx, [...lu.essais.slice(0, -1), { ...e, fige: resultat }], "resultat_o8");
    return resultat;
  });
}

/** Ferme les gestes et garde l'historique. Les fusions déjà faites restent annulables. */
export async function arreterEssai(
  deps: DepsGeste & { readonly redis: RedisDoubleClic },
  auteur: string,
): Promise<RefusEssai | "arrete"> {
  if (!exploreesActif(deps.env ?? process.env)) return "eteint";
  const maintenant = heure(deps);
  const { issue, element } = await sousVerrou<{
    issue: RefusEssai | "arrete";
    element?: string;
  }>(deps.prisma, async (tx) => {
    const lu = await lireDernierEssai(tx);
    if (lu === "illisible") return { issue: "illisible" };
    const e = lu.essais.at(-1);
    if (!e) return { issue: "aucun_essai" };
    // L'essai visé : l'arrêt du précédent n'est pas un premier envoi pour celui-ci.
    const element = `${e.themeId}/${e.demarreLe}`;
    if (e.arreteLe) return { issue: "aucun_essai", element };
    await ecrire(
      tx,
      [...lu.essais.slice(0, -1), { ...e, arreteLe: maintenant.toISOString() }],
      auteur,
    );
    return { issue: "arrete", element };
  });
  if (!element) return issue;
  const geste: Geste = { geste: "essai-arreter", element, personne: auteur };
  if (issue === "arrete") await noterPremierSucces(deps.redis, geste);
  else if (await estSecondEnvoi(deps.redis, geste)) return "arrete";
  return issue;
}
