// Banc des GESTES de la console « Visibilité » : un serveur à lui, sur une COPIE de la base d'e2e et une
// base Redis à lui. Ces essais changent le mode du pilotage, l'arrêt d'urgence, l'essai O8 et la file des
// réécritures : sur la base commune, ils feraient rougir les fichiers joués en même temps.
//
// Rien ne sort de la machine : `hors-ligne.cjs` refuse tout, `faux-exterieur.cjs` joue le site et les
// moteurs. Aucun worker ne tourne : une tâche payante posée dans la file y reste, l'essai la compte.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { Queue } from "bullmq";
import { Redis } from "ioredis";

import { PrismaClient } from "../../../prisma/generated/client/index.js";
import { copierBase } from "./copie-base";
import { baseLocaleDeTest } from "./visibilite-donnees";
import { envServeurAllume, lancerServeur, type ServeurAllume } from "./visibilite-serveur";

const SUFFIXE = "_gestes_e2e";
/** Base Redis du banc : la suite utilise la 0. */
const REDIS_BANC = 9;
const JOUR = 86_400_000;
const hash = (t: string): string => createHash("sha256").update(t).digest("hex");
const id = (n: number): string => `00000000-0000-4000-8000-0000005390${String(n).padStart(2, "0")}`;

export const THEME = "Thème des gestes d'essai";
export const ID_THEME = id(99);
/** Articles visés par une proposition de titre (un seul geste par article : verrou de 28 jours). */
export const TITRE_AVANT = "Ancien titre de la page";

function psql(url: string, requete: string): void {
  execFileSync("psql", [url, "-v", "ON_ERROR_STOP=1", "-q", "-c", requete], {
    stdio: ["ignore", "ignore", "pipe"],
  });
}

function sansParametres(url: string, base?: string): string {
  const u = new URL(url);
  u.search = ""; // `?schema=public` est un paramètre Prisma, pas libpq
  if (base !== undefined) u.pathname = `/${base}`;
  return u.toString();
}

export interface Banc {
  readonly prisma: PrismaClient;
  readonly redis: Redis;
  readonly file: Queue;
  /** Nombre d'appels reçus par les faux moteurs de recherche depuis le début. */
  envoisAuxMoteurs(): number;
  arreter(): Promise<void>;
}

export function bancPossible(): boolean {
  return (
    baseLocaleDeTest() &&
    /^redis:\/\/(localhost|127\.0\.0\.1)[:/]/.test(`${process.env["REDIS_URL"] ?? ""}/`) &&
    existsSync(join(process.cwd(), ".next", "BUILD_ID"))
  );
}

/** Copie la base, démarre le serveur. À n'appeler que si `bancPossible()`. */
export async function ouvrirBanc(prefixeAdmin: string, port: number): Promise<Banc> {
  const source = process.env["DATABASE_URL"] as string;
  const nom = `${new URL(source).pathname.slice(1)}${SUFFIXE}`;
  const cible = sansParametres(source, nom);
  if (!baseLocaleDeTest(cible)) throw new Error("copie hors base de test : refus");
  psql(sansParametres(source), `DROP DATABASE IF EXISTS "${nom}" WITH (FORCE)`);
  psql(sansParametres(source), `CREATE DATABASE "${nom}"`);
  const dossier = mkdtempSync(join(tmpdir(), "visib-gestes-"));
  copierBase(sansParametres(source), cible, dossier);

  const journal = join(dossier, "exterieur.log");
  writeFileSync(journal, "");
  const redisUrl = new URL(process.env["REDIS_URL"] as string);
  redisUrl.pathname = `/${REDIS_BANC}`;
  const redis = new Redis(redisUrl.toString(), { maxRetriesPerRequest: null });
  await redis.flushdb();

  const env = envServeurAllume(process.env, port);
  const faux = join(process.cwd(), "tests", "e2e", "fixtures", "faux-exterieur.cjs");
  const serveur: ServeurAllume = await lancerServeur(prefixeAdmin, port, {
    ...env,
    NODE_OPTIONS: `${env["NODE_OPTIONS"]} --require "${faux}"`,
    DATABASE_URL: `${cible}?schema=public`,
    DIRECT_URL: `${cible}?schema=public`,
    REDIS_URL: redisUrl.toString(),
    BULLMQ_DISABLED: "false",
    E2E_JOURNAL_EXTERIEUR: journal,
    INDEXNOW_KEY: "e2e0000000000000000000000000e2e0",
    // Le faux site répond : les redirections se jouent en entier, sans toucher le site réel.
    SEO_REDIRECTIONS_ENABLED: "true",
    SEO_CORRECTIONS_AUTO_ENABLED: "true",
    SEO_IMPORT_GSC_ENABLED: "true",
    SEO_ARTICLES_VILLE_ENABLED: "true",
    MAJ_ARTICLES_ACTIVE: "true",
    MAJ_ARTICLES_OPPORTUNITES: "true",
  });
  const prisma = new PrismaClient({ datasourceUrl: `${cible}?schema=public` });
  const file = new Queue("maj-articles", { connection: redis });
  return {
    prisma,
    redis,
    file,
    envoisAuxMoteurs: () => readFileSync(journal, "utf8").split("\n").filter(Boolean).length,
    arreter: async () => {
      await serveur.arreter();
      await file.close();
      await redis.flushdb();
      await redis.quit();
      await prisma.$disconnect();
      psql(sansParametres(source), `DROP DATABASE IF EXISTS "${nom}" WITH (FORCE)`);
      rmSync(dossier, { recursive: true, force: true });
    },
  };
}

// ── Décor ────────────────────────────────────────────────────────────────────────────────────────

/** Règle un interrupteur stocké en base (`mode` du pilotage, arrêt d'urgence…). */
export async function regler(prisma: PrismaClient, key: string, value: object): Promise<void> {
  await prisma.contentGenConfig.upsert({
    where: { key },
    create: { key, value },
    update: { value },
  });
}

async function poserArticle(
  prisma: PrismaClient,
  n: number,
  slug: string,
  titre: string,
  corps: string,
): Promise<string> {
  const publie = new Date("2026-09-01T08:00:00Z");
  await prisma.article.create({
    data: {
      id: id(n),
      status: "published",
      publishedAt: publie,
      indexationTier: "tier_1_indexable",
      categoryId: ID_THEME,
      qualityScore: 90,
      translations: {
        create: { locale: "fr", title: titre, slug, body: corps, metaTitle: TITRE_AVANT },
      },
    },
  });
  return id(n);
}

/** Un texte sans phrase commune avec les autres. */
const corps = (graine: string): string =>
  `<p>${Array.from({ length: 120 }, (_, i) => `${graine}${i}`).join(" ")}</p>`;

export async function poserTheme(prisma: PrismaClient): Promise<void> {
  await prisma.category.create({
    data: { id: ID_THEME, slug: "e2e-gestes", nameFr: THEME, nameEn: "E2E" },
  });
}

/** Une proposition de titre à valider ; rend son identifiant et celui de l'article. */
export async function poserProposition(
  prisma: PrismaClient,
  n: number,
  etat: "proposee" | "appliquee" = "proposee",
): Promise<{ id: string; articleId: string; propose: string; page: string }> {
  const slug = `e2e-geste-titre-${n}`;
  const articleId = await poserArticle(prisma, n, slug, `Page à titrer ${n}`, corps(`titre${n}x`));
  const propose = `Nouveau titre plus clair ${"abcdefghij"[n % 10]}`;
  const page = `/fr/blog/${slug}`;
  if (etat === "appliquee") {
    await prisma.articleTranslation.updateMany({
      where: { articleId },
      data: { metaTitle: propose },
    });
  }
  const m = await prisma.seoModification.create({
    data: {
      cibleType: "article",
      cibleId: articleId,
      url: page,
      champ: "metaTitle",
      avant: { valeur: TITRE_AVANT, slug },
      apres: { valeur: propose },
      hashAvant: hash(TITRE_AVANT),
      origine: "e2e",
      raison: "essai",
      etat,
      ...(etat === "appliquee" ? { hashApres: hash(propose), appliqueeLe: new Date() } : {}),
    },
  });
  return { id: m.id, articleId, propose, page };
}

export const titreEnBase = async (prisma: PrismaClient, articleId: string) =>
  (await prisma.articleTranslation.findFirstOrThrow({ where: { articleId } })).metaTitle;

/** Quatre articles à enrichir, deux à fusionner vers une page gardée par Google, dans un même thème. */
export async function poserExplorees(prisma: PrismaClient): Promise<{ cible: string }> {
  const il_y_a = (j: number): Date => new Date(Date.now() - j * JOUR);
  const refuse = { verdict: "NEUTRAL", couverture: "Crawled - currently not indexed" };
  const titres = ["Horlogerie marine", "Culture du safran", "Reliure ancienne", "Tissage du lin"];
  const lignes: Array<{ chemin: string; refusee: boolean }> = [];
  for (const [i, titre] of titres.entries()) {
    const slug = `e2e-o8-${titre.toLowerCase().replace(/[^a-z]+/g, "-")}`;
    await poserArticle(prisma, 40 + i, slug, titre, corps(`o8${"abcd"[i]}`));
    lignes.push({ chemin: `/fr/blog/${slug}`, refusee: true });
  }
  const commun = corps("poterie");
  await poserArticle(prisma, 50, "e2e-o8-poterie-guide", "Poterie en grès", commun);
  lignes.push({ chemin: "/fr/blog/e2e-o8-poterie-guide", refusee: false });
  for (const [i, nom] of ["emaux", "four"].entries()) {
    await poserArticle(prisma, 51 + i, `e2e-o8-poterie-${nom}`, `Poterie ${nom}`, commun);
    lignes.push({ chemin: `/fr/blog/e2e-o8-poterie-${nom}`, refusee: true });
  }
  await prisma.gscInspection.createMany({
    data: lignes.flatMap((l) =>
      [60, 5].map((j) => ({
        chemin: l.chemin,
        inspecteLe: il_y_a(j),
        ...(l.refusee ? refuse : { verdict: "PASS", couverture: "Submitted and indexed" }),
      })),
    ),
  });
  return { cible: "/fr/blog/e2e-o8-poterie-guide" };
}

/** Une correction d'indexation proposée (détecteur « m »). */
export async function poserCorrection(
  prisma: PrismaClient,
  nom: string,
  details: { action: string; chemin: string; cibleProposee?: string },
): Promise<string> {
  const l = await prisma.seoOpportunite.create({
    data: {
      semaine: new Date("2026-12-21T00:00:00Z"),
      detecteur: "m",
      cible: `${nom} ${details.chemin}`,
      details: { motif: "introuvable_404", famille: "blog", preuves: [], sources: [], ...details },
    },
  });
  return l.id;
}

/** Une piste « Jamais affichée » en base, avec sa route et son état attendu dans l'inventaire. */
export async function poserJamaisAffichee(
  prisma: PrismaClient,
  chemin: string,
  voulue: boolean,
): Promise<void> {
  await prisma.siteRoute.deleteMany({ where: { pathRendered: chemin } });
  await prisma.siteRoute.create({
    data: {
      pathPattern: chemin,
      pathRendered: chemin,
      type: "static",
      status: "live",
      source: "e2e",
      isIndexable: voulue,
    },
  });
  const etatAttendu = voulue ? "indexable" : "noindex_voulu";
  await prisma.seoUrlConnue.upsert({
    where: { adresse: `https://axion-ia.com${chemin}` },
    create: { adresse: `https://axion-ia.com${chemin}`, chemin, etatAttendu },
    update: { etatAttendu },
  });
  await prisma.seoOpportunite.create({
    data: {
      semaine: new Date("2026-12-21T00:00:00Z"),
      detecteur: "f",
      cible: chemin,
      priorite: 0.5,
      details: { action: "inspection", motif: "Aucune impression en 90 j" },
    },
  });
}

const LUNDI = new Date("2026-12-21T00:00:00Z");
const LUNDI_PASSE = new Date("2026-12-14T00:00:00Z");
export const SIGNALEMENT = "/fr/blog/e2e-a-fusionner";
/** Page relevée deux lundis de suite, sous deux types différents. */
export const PAGE_REPRISE = "/fr/blog/e2e-reprise";

/** Plus de pistes que la limite de l'écran, un signalement, et des lignes d'une semaine passée. */
export async function poserPistes(prisma: PrismaClient): Promise<void> {
  const piste = (semaine: Date, detecteur: string, cible: string, priorite: number) => ({
    semaine,
    detecteur,
    cible,
    priorite,
    details: detecteur.includes("-") ? { kind: "fusion", motif: "essai" } : { motif: "essai" },
  });
  await prisma.seoOpportunite.createMany({
    data: [
      ...Array.from({ length: 120 }, (_, i) => piste(LUNDI, "a", `/fr/blog/e2e-piste-${i}`, 3)),
      piste(LUNDI, "d-fusion", SIGNALEMENT, 0),
      piste(LUNDI, "a", PAGE_REPRISE, 9),
      piste(LUNDI_PASSE, "e", PAGE_REPRISE, 8),
      piste(LUNDI_PASSE, "d-fusion", "/fr/blog/e2e-vieux-signalement", 0),
    ],
  });
}

/** Deux textes d'article publiés : un article en ligne, un autre supprimé depuis. Aucune adresse gardée. */
export async function poserTextesPublies(
  prisma: PrismaClient,
): Promise<{ articleId: string; disparu: string; titre: string; page: string }> {
  const titre = "Un article relu par une personne";
  const articleId = await poserArticle(prisma, 70, "e2e-texte-publie", titre, corps("texte"));
  const disparu = id(71);
  for (const cibleId of [articleId, disparu]) {
    await prisma.seoModification.create({
      data: {
        cibleType: "article",
        cibleId,
        champ: "body",
        origine: "e2e",
        etat: "appliquee",
        appliqueeLe: new Date(),
      },
    });
  }
  return { articleId, disparu, titre, page: "/fr/blog/e2e-texte-publie" };
}

export async function poserArticleVille(prisma: PrismaClient): Promise<void> {
  await poserArticle(prisma, 72, "e2e-ia-versailles", "L'IA à Versailles", corps("versailles"));
}

/** Panne franche de la base : toute écriture dans `table` échoue, comme un disque plein. */
export async function panneEcriture(
  prisma: PrismaClient,
  table: "seo_modifications" | "seo_opportunites" | "content_gen_config" | "seo_imports_gsc",
  active: boolean,
): Promise<void> {
  await prisma.$executeRawUnsafe(
    `CREATE OR REPLACE FUNCTION e2e_panne() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'panne e2e'; END $$`,
  );
  await prisma.$executeRawUnsafe(`DROP TRIGGER IF EXISTS e2e_panne ON ${table}`);
  if (active) {
    await prisma.$executeRawUnsafe(
      `CREATE TRIGGER e2e_panne BEFORE INSERT OR UPDATE ON ${table} FOR EACH ROW EXECUTE FUNCTION e2e_panne()`,
    );
  }
}
