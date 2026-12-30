/**
 * @vitest-environment node
 * O8-3 sur une vraie base Postgres : verrou réel des écritures simultanées, et parcours complet
 * (relevé, départ, enrichir, fusionner, annuler).
 *
 * Opt-in : `FUSION_TEST_DATABASE_URL` doit pointer une base JETABLE, migrations du dépôt appliquées.
 */
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import { PrismaClient } from "../../../prisma/generated/client";
import {
  CLE_ESSAI,
  demarrerEssai,
  ecarterArticle,
  fusionnerDansEssai,
  lireDernierEssai,
  marquerEnrichi,
} from "@/server/seo-pilotage/explorees/essai";
import { chargerEssai } from "@/server/seo-pilotage/explorees/lecture";
import { fusionnerArticle, annulerRedirection } from "@/server/seo-pilotage/redirections";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

const URL_BASE = process.env["FUSION_TEST_DATABASE_URL"];
const S = `essai-${process.pid}`;
const T = new Date("2026-12-24T10:00:00.000Z");
const ENV = { SEO_EXPLOREES_ENABLED: "true", SEO_REDIRECTIONS_ENABLED: "true" };
const vieux = new Date("2026-09-01T08:00:00.000Z");

const reponse = (async (u: string | URL | Request) =>
  new Response(`<link rel="canonical" href="${String(u)}">`, {
    status: 200,
    headers: { "content-type": "text/html" },
  })) as typeof fetch;

describe.skipIf(!URL_BASE)("essai O8 (Postgres)", () => {
  const db = new PrismaClient({ datasources: { db: { url: URL_BASE ?? "" } } });
  let theme = "";
  const deps = (jours = 0) => ({
    prisma: db,
    env: ENV,
    maintenant: () => new Date(T.getTime() + jours * 864e5),
    communes: async () => new Map(),
  });

  const creer = async (nom: string, corps: string, couverture: string) => {
    const a = await db.article.create({
      data: {
        status: "published",
        indexationTier: "tier_1_indexable",
        publishedAt: vieux,
        categoryId: theme,
        translations: {
          create: { locale: "fr", slug: `${S}-${nom}`, title: `${nom} ${S}`, body: corps },
        },
      },
    });
    await db.gscInspection.create({
      data: {
        chemin: `/fr/blog/${S}-${nom}`,
        inspecteLe: new Date("2026-10-01T08:00:00Z"),
        verdict: couverture === "Submitted and indexed" ? "PASS" : "NEUTRAL",
        couverture,
      },
    });
    return a.id;
  };
  const nettoyer = async () => {
    await db.contentGenConfig.deleteMany({ where: { key: CLE_ESSAI } });
    await db.seoRedirection.deleteMany({ where: { source: { contains: "/essai-" } } });
    await db.seoModification.deleteMany({ where: { url: { contains: "/essai-" } } });
    await db.gscInspection.deleteMany({ where: { chemin: { contains: "/essai-" } } });
    await db.article.deleteMany({
      where: { translations: { some: { slug: { startsWith: "essai-" } } } },
    });
    await db.category.deleteMany({ where: { slug: { startsWith: "essai-" } } });
  };
  const mots = (graine: string, n = 60) =>
    `<p>${Array.from({ length: n }, (_, i) => `${graine}${i}`).join(" ")}</p>`;

  beforeEach(async () => {
    await nettoyer();
    theme = (await db.category.create({ data: { slug: S, nameFr: "Thème", nameEn: "Theme" } })).id;
    await creer("pilier", mots("commun"), "Submitted and indexed");
    for (const n of ["alpha", "bravo", "charlie", "delta"])
      await creer(n, mots(n), "Crawled - currently not indexed");
    await creer("copie", mots("commun"), "Crawled - currently not indexed");
  }, 30_000);
  afterAll(async () => {
    await nettoyer();
    await db.$disconnect();
  });

  it("un administrateur clique cinq fois d'un coup : un seul essai, aucun refus affiché", async () => {
    const r = await Promise.all(
      Array.from({ length: 5 }, () => demarrerEssai(deps(), theme, "u1")),
    );
    // Même auteur à moins d'une minute : un double clic, qui rend le résultat du premier envoi.
    expect(r).toEqual(Array.from({ length: 5 }, () => "demarre"));
    const lu = await lireDernierEssai(db);
    if (lu === "illisible") throw new Error("illisible");
    expect(lu.essais).toHaveLength(1);
  }, 30_000);

  it("cinq démarrages simultanés : un seul essai", async () => {
    const r = await Promise.all(
      Array.from({ length: 5 }, (_, i) => demarrerEssai(deps(), theme, `u${i + 1}`)),
    );
    expect(r.filter((x) => x === "demarre")).toHaveLength(1);
    expect(r.filter((x) => x === "deja_en_cours")).toHaveLength(4);
    const lu = await lireDernierEssai(db);
    if (lu === "illisible") throw new Error("illisible");
    expect(lu.essais).toHaveLength(1);
    expect(lu.dernier!.articles.map((a) => [a.action, a.groupe]).sort()).toEqual([
      ["enrichir", "temoin"],
      ["enrichir", "temoin"],
      ["enrichir", "traite"],
      ["enrichir", "traite"],
      ["fusionner", "traite"],
    ]);
  }, 30_000);

  it("gestes simultanés : aucun n'est perdu ; fusion, annulation, tout se relit", async () => {
    expect(await demarrerEssai(deps(), theme, "u1")).toBe("demarre");
    const lire = async () => {
      const lu = await lireDernierEssai(db);
      if (lu === "illisible" || !lu.dernier) throw new Error("illisible");
      return lu.dernier.articles.filter((a) => a.groupe === "traite");
    };
    const traites = await lire();
    const [e1, e2] = traites.filter((a) => a.action === "enrichir");
    const f = traites.find((a) => a.action === "fusionner")!;
    expect(f.cible?.chemin).toBe(`/fr/blog/${S}-pilier`);
    expect(await marquerEnrichi(deps(1), e1!.articleId, "u1")).toBe("texte_inchange");
    await db.articleTranslation.updateMany({
      where: { articleId: e1!.articleId },
      data: { body: mots("neuf", 200) },
    });

    const fusionner: typeof fusionnerArticle = (d, e, a) =>
      fusionnerArticle({ ...d, fetchImpl: reponse }, e, a);
    const r = await Promise.all([
      marquerEnrichi(deps(1), e1!.articleId, "u1"),
      ecarterArticle(deps(1), e2!.articleId, "u1"),
      fusionnerDansEssai({ ...deps(1), fusionner }, f.articleId, "u1"),
      fusionnerDansEssai({ ...deps(1), fusionner }, f.articleId, "u1"),
    ]);
    expect(r.slice(0, 2)).toEqual(["enrichi", "ecarte"]);
    // Deux clics : une seule fusion, et aucun des deux ne se lit comme un échec.
    expect(r.slice(2)).toEqual([
      { issue: "fusionne", source: f.chemin, cible: f.cible!.chemin },
      { issue: "fusionne", source: f.chemin, cible: f.cible!.chemin },
    ]);
    expect((await lire()).map((a) => a.geste?.etat).sort()).toEqual([
      "ecarte",
      "enrichi",
      "fusionne",
    ]);
    expect((await db.article.findUniqueOrThrow({ where: { id: f.articleId } })).status).toBe(
      "archived",
    );

    const vu = await chargerEssai(db, ENV, new Date(T.getTime() + 30 * 864e5));
    if (!vu || vu === "aucun") throw new Error("illisible");
    expect(vu.resultat).toMatchObject({
      verdict: "trop_peu",
      enrichis: { n: 1, indexes: 0, nonRevues: 1, sortis: 0 },
      temoins: { n: 2, sortis: 0 },
      ecartes: 1,
      fusions: { faites: 1, arriveesIndexees: 1 },
    });

    // Après J+35, deux ouvertures ensemble : un seul résultat figé, que l'annulation ne change plus.
    const tard = new Date(T.getTime() + 40 * 864e5);
    const [a, b] = await Promise.all([chargerEssai(db, ENV, tard), chargerEssai(db, ENV, tard)]);
    expect(a).toMatchObject({
      resultat: { definitif: true, figeLe: tard, fusions: { faites: 1 } },
    });
    expect((b as typeof vu).resultat).toEqual((a as typeof vu).resultat);

    const { id } = await db.seoRedirection.findUniqueOrThrow({ where: { source: f.chemin } });
    expect(await annulerRedirection(db, id, "u2")).toEqual({ source: f.chemin, article: "rendu" });
    expect((await lire()).find((a) => a.articleId === f.articleId)!.geste).toBeUndefined();
    const plusTard = await chargerEssai(db, ENV, new Date(tard.getTime() + 20 * 864e5));
    expect((plusTard as typeof vu).resultat).toEqual((a as typeof vu).resultat);
  }, 30_000);
});
