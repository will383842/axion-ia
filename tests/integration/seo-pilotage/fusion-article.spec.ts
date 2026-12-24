/**
 * @vitest-environment node
 * O8-2 sur une vraie base Postgres : fusion, retour arrière complet, et transaction réellement annulée
 * quand une écriture échoue après l'archivage.
 *
 * Opt-in : `FUSION_TEST_DATABASE_URL` doit pointer une base JETABLE, migrations du dépôt appliquées
 * (`prisma migrate deploy`). Sans la variable, le fichier est ignoré.
 */
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import { PrismaClient } from "../../../prisma/generated/client";
import { SITE_URL } from "@/lib/seo";
import { listerRedirectionsServies } from "@/server/seo-redirections/liste";
import { lireDisjoncteur } from "@/server/seo-pilotage/equipe/disjoncteur";
import { tacheRegistreRecettes } from "@/server/seo-pilotage/registre-recettes/tache";
import { tacheMesureEffets } from "@/server/seo-pilotage/actions/mesure-tache";
import {
  annulerRedirection,
  fusionnerArticle,
  validerRedirection,
} from "@/server/seo-pilotage/redirections";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

const URL_BASE = process.env["FUSION_TEST_DATABASE_URL"];
const S = `fusion-${process.pid}`;
const SOURCE = `/fr/blog/${S}-source`;
const CIBLE = `/fr/blog/${S}-cible`;
const T = new Date("2026-12-24T10:00:00.000Z");
const ENV = { SEO_REDIRECTIONS_ENABLED: "true" };
const ORIGINE = {
  status: "published",
  indexationTier: "tier_1_indexable",
  promotedAt: new Date("2026-10-02T08:00:00.456Z"),
  updatedAt: new Date("2026-11-03T08:00:00.123Z"),
} as const;
const CORPS = "<p>Corps intact, avec des accents : é à ç.</p>";

const reponse = (async (u: string | URL | Request) =>
  new Response(`<link rel="canonical" href="${String(u)}">`, {
    status: 200,
    headers: { "content-type": "text/html" },
  })) as typeof fetch;

describe.skipIf(!URL_BASE)("fusion d'article (Postgres)", () => {
  const db = new PrismaClient({ datasources: { db: { url: URL_BASE ?? "" } } });
  let id = "";

  const creer = async (slug: string) =>
    (
      await db.article.create({
        data: {
          ...ORIGINE,
          translations: { create: { locale: "fr", slug, title: slug, body: CORPS } },
        },
      })
    ).id;
  const nettoyer = async () => {
    await db.$executeRawUnsafe(`DROP TRIGGER IF EXISTS panne ON seo_modifications`);
    await db.seoRedirection.deleteMany({ where: { source: { startsWith: `/fr/blog/${S}` } } });
    await db.seoModification.deleteMany({ where: { url: { in: [SOURCE, CIBLE] } } });
    await db.article.deleteMany({ where: { translations: { some: { slug: { startsWith: S } } } } });
  };
  const lire = () =>
    db.article.findUniqueOrThrow({ where: { id }, include: { translations: true } });
  const fusionner = () =>
    fusionnerArticle(
      { prisma: db, env: ENV, fetchImpl: reponse, maintenant: () => T },
      { articleId: id, cible: CIBLE },
      "u1",
    );
  const idRedirection = async () =>
    (await db.seoRedirection.findUniqueOrThrow({ where: { source: SOURCE } })).id;

  beforeEach(async () => {
    await nettoyer();
    id = await creer(`${S}-source`);
    await creer(`${S}-cible`);
  });
  afterAll(async () => {
    await nettoyer();
    await db.$disconnect();
  });

  it("fusion puis annulation : les quatre valeurs d'origine, au millième près", async () => {
    expect(SITE_URL).toBeTruthy();
    expect(await fusionner()).toEqual({ ok: true, source: SOURCE, cible: CIBLE });
    const fusionne = await lire();
    expect(fusionne).toMatchObject({
      status: "archived",
      indexationTier: "tier_3_noindex_nofollow",
      updatedAt: T,
    });
    expect(fusionne.translations[0]!.body).toBe(CORPS);
    expect(await listerRedirectionsServies(db)).toContainEqual({ source: SOURCE, cible: CIBLE });

    expect(await annulerRedirection(db, await idRedirection(), "u2")).toEqual({
      source: SOURCE,
      article: "rendu",
    });
    const rendu = await lire();
    expect(rendu).toMatchObject(ORIGINE);
    expect(rendu.translations[0]!.body).toBe(CORPS);
    expect(await listerRedirectionsServies(db)).not.toContainEqual({
      source: SOURCE,
      cible: CIBLE,
    });
  });

  it("source qui répond 200 : validerRedirection refuse toujours", async () => {
    const o = await db.seoOpportunite.create({
      data: {
        semaine: T,
        cible: SOURCE,
        detecteur: "m",
        etat: "ouverte",
        details: { action: "redirection_301", chemin: SOURCE, cibleProposee: CIBLE },
      },
    });
    try {
      expect(
        await validerRedirection({ prisma: db, env: ENV, fetchImpl: reponse }, o.id, "u1"),
      ).toEqual({ ok: false, motif: "source_vivante" });
    } finally {
      await db.seoOpportunite.delete({ where: { id: o.id } });
    }
  });

  it("journal en échec : transaction annulée, article publié, aucune 301", async () => {
    await db.$executeRawUnsafe(
      `CREATE OR REPLACE FUNCTION panne_fusion() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'panne'; END $$ LANGUAGE plpgsql`,
    );
    await db.$executeRawUnsafe(
      `CREATE TRIGGER panne BEFORE INSERT ON seo_modifications FOR EACH ROW EXECUTE FUNCTION panne_fusion()`,
    );
    await expect(fusionner()).rejects.toThrow(/panne/);
    expect(await lire()).toMatchObject(ORIGINE);
    expect(await db.seoRedirection.findUnique({ where: { source: SOURCE } })).toBeNull();
  });

  it("chaîne : l'article reste publié", async () => {
    await db.seoRedirection.create({
      data: { source: CIBLE, cible: `/fr/blog/${S}-autre`, motif: "test", auteur: "u0" },
    });
    expect(await fusionner()).toEqual({ ok: false, motif: "chaine" });
    expect(await lire()).toMatchObject(ORIGINE);
  });

  it("cinq clics ensemble : une seule fusion", async () => {
    const r = await Promise.all(Array.from({ length: 5 }, fusionner));
    expect(r.filter((x) => x.ok)).toHaveLength(1);
    expect(await db.seoModification.count({ where: { url: CIBLE } })).toBe(1);
  });

  it("la mesure ouverte de la source est fermée, la proposition en attente expire", async () => {
    const ligne = (etat: string) =>
      db.seoModification.create({
        data: {
          cibleType: "article",
          cibleId: id,
          url: SOURCE,
          champ: `test_${etat}`,
          etat,
          origine: "test",
          appliqueeLe: etat === "proposee" ? null : T,
        },
      });
    // Index partiel : une seule ligne proposée ou appliquée par article, d'où « mesuree » ici.
    const ouverte = await ligne("mesuree");
    const proposee = await ligne("proposee");
    await fusionner();
    expect(await db.seoModification.findUniqueOrThrow({ where: { id: ouverte.id } })).toMatchObject(
      {
        etat: "mesuree",
        verdict: "non_concluant",
        mesureApres: { final: true, verdict: "non_concluant", fermee: "fusion" },
      },
    );
    expect((await db.seoModification.findUniqueOrThrow({ where: { id: proposee.id } })).etat).toBe(
      "expiree",
    );
    expect(await db.seoModification.findFirst({ where: { url: CIBLE } })).toMatchObject({
      recette: "fusion_article",
      indicateur: "clics",
    });
  });

  it("registre des recettes : une ligne par page malgré deux passages, fermée par la fusion, comptée une fois", async () => {
    const entree = {
      cause: "absente_du_plan",
      pages: [SOURCE, CIBLE],
      pr: 5001,
      misEnLigneLe: "2026-12-01",
    };
    const passer = (registre: unknown = [entree]) =>
      tacheRegistreRecettes({
        prisma: db,
        registre,
        env: { SEO_REGISTRE_RECETTES_ENABLED: "true" },
        maintenant: () => T,
      });
    const lignes = () =>
      db.seoModification.findMany({
        where: { cibleType: "page_corrigee", url: { in: [SOURCE, CIBLE] } },
        orderBy: { url: "asc" },
      });
    await Promise.all([passer(), passer(), passer()]);
    expect(await lignes()).toHaveLength(2);

    await fusionner();
    const apres = new Map((await lignes()).map((l) => [l.url, l]));
    expect(apres.get(SOURCE)).toMatchObject({
      verdict: "non_concluant",
      mesureApres: { final: true, fermee: "fusion" },
    });
    expect(apres.get(CIBLE)).toMatchObject({ verdict: null, mesureApres: null });
    // Une autre cause sur la page partie en 301 : pas de mesure neuve.
    expect(
      await passer([{ ...entree, pages: [SOURCE], cause: "page_orpheline", pr: 5002 }]),
    ).toMatchObject({ creees: 0, enMesure: 1 });

    const disjoncte = async () => {
      const r = await lireDisjoncteur({
        prisma: db,
        maintenant: T,
        plafonds: null,
        env: {},
        alerter: async () => {},
      });
      await db.contentGenConfig.deleteMany({ where: { key: "seo_equipe_disjoncteur" } });
      return r;
    };
    const perte = {
      mesureApres: { final: true, verdict: "degradation_confirmee", mesureeLe: T.toISOString() },
    };
    const ou = { cibleType: "page_corrigee", url: { in: [SOURCE, CIBLE] } };
    await db.seoModification.updateMany({ where: ou, data: perte });
    expect(await disjoncte()).toEqual({ declenche: false });
    await db.seoModification.updateMany({ where: { ...ou, url: CIBLE }, data: { prNumero: 5002 } });
    expect(await disjoncte()).toEqual({ declenche: true, raison: "nuisibles" });
  });

  it("mesure du worker à la seconde de la fusion : la fermeture n'est jamais écrasée", async () => {
    const m = await db.seoModification.create({
      data: {
        cibleType: "article",
        cibleId: id,
        url: SOURCE,
        champ: "metaTitle",
        etat: "appliquee",
        origine: "test",
        appliqueeLe: new Date(T.getTime() - 40 * 864e5),
      },
    });
    let relacher = (): void => {};
    let prete = (): void => {};
    const attente = new Promise<void>((r) => (relacher = r));
    const fermee = new Promise<void>((r) => (prete = r));
    // Le worker a déjà lu la ligne (ouverte) quand la fusion la ferme, sans avoir encore validé.
    let fusion: Promise<unknown> = Promise.resolve();
    const worker = tacheMesureEffets({
      prisma: db,
      maintenant: () => T,
      cheminsRegistre: [],
      env: {},
      reexploration: async (_c, depuis) => {
        fusion = db.$transaction(async (tx) => {
          await tx.seoModification.update({
            where: { id: m.id },
            data: { verdict: "non_concluant", mesureApres: { final: true, fermee: "fusion" } },
          });
          prete();
          await attente;
        });
        await fermee;
        setTimeout(relacher, 500); // l'écriture du worker attend le verrou, puis relit la condition
        return depuis;
      },
    });
    expect((await worker).issue).toBe("fait");
    await fusion;
    expect(await db.seoModification.findUniqueOrThrow({ where: { id: m.id } })).toMatchObject({
      verdict: "non_concluant",
      mesureApres: { final: true, fermee: "fusion" },
    });
  });

  it("article modifié en restant archivé : l'annulation le dit", async () => {
    await fusionner();
    await db.article.update({ where: { id }, data: { qualityScore: 50 } });
    expect(await annulerRedirection(db, await idRedirection(), "u2")).toEqual({
      source: SOURCE,
      article: "reste_archive",
    });
    expect((await lire()).status).toBe("archived");
  });

  it("article remis en ligne entre-temps : intact après annulation", async () => {
    await fusionner();
    await db.article.update({
      where: { id },
      data: { status: "published", indexationTier: "tier_2_noindex_follow" },
    });
    const avant = await lire();
    await annulerRedirection(db, await idRedirection(), "u2");
    expect(await lire()).toEqual(avant);
  });
});
