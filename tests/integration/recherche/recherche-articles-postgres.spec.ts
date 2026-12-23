/**
 * @vitest-environment node
 * RECH-1 : la recherche d'articles de `/recherche` sur une vraie base Postgres (accents, mots, champs, filtres).
 *
 * Opt-in : `RECHERCHE_TEST_DATABASE_URL` doit pointer une base JETABLE, migrations du dépôt appliquées.
 * Seuls les articles créés ici (slug préfixé) sont lus puis supprimés. Sans la variable, le fichier est ignoré.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const URL_BASE = process.env["RECHERCHE_TEST_DATABASE_URL"];
const PREFIXE = `rech1-${process.pid}-`;

vi.mock("@/lib/knowledge/search-fts", () => ({
  searchKnowledge: async () => ({ hits: [], total: 0 }),
}));

interface Fiche {
  title: string;
  excerpt?: string;
  metaTitle?: string;
  metaDescription?: string;
  bodyText?: string;
  locale?: "fr" | "en";
  status?: "published" | "draft";
  tier?: "tier_1_indexable" | "tier_2_noindex_follow";
  isNews?: boolean;
  jour?: number;
}

describe.skipIf(!URL_BASE)("recherche d'articles (Postgres)", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let searchSite: typeof import("@/lib/search/site-search").searchSite;

  async function creer(cle: string, f: Fiche) {
    await prisma.article.create({
      data: {
        status: f.status ?? "published",
        indexationTier: f.tier ?? "tier_1_indexable",
        isNews: f.isNews ?? false,
        publishedAt: new Date(Date.UTC(2026, 0, f.jour ?? 1)),
        translations: {
          create: {
            locale: f.locale ?? "fr",
            slug: PREFIXE + cle,
            title: f.title,
            excerpt: f.excerpt ?? null,
            metaTitle: f.metaTitle ?? null,
            metaDescription: f.metaDescription ?? null,
            body: "<p>corps</p>",
            bodyText: f.bodyText ?? null,
          },
        },
      },
    });
  }

  async function chercher(query: string): Promise<string[]> {
    const r = await searchSite({ query, locale: "fr" });
    return r.articles.map((a) => a.slug.replace(PREFIXE, ""));
  }

  async function nettoyer() {
    await prisma.article.deleteMany({
      where: { translations: { some: { slug: { startsWith: PREFIXE } } } },
    });
  }

  beforeAll(async () => {
    process.env["DATABASE_URL"] = URL_BASE;
    ({ prisma } = await import("@/lib/prisma"));
    ({ searchSite } = await import("@/lib/search/site-search"));
    await creer("compta", { title: "La comptabilité d’une PME", jour: 2 });
    await creer("relance", { title: "Relance des impayés : écrire à un client", jour: 3 });
    await creer("resume", { title: "Sujet A", excerpt: "Parlons de trésorerie." });
    await creer("description", { title: "Sujet B", metaDescription: "Le zéphyrin expliqué." });
    await creer("metatitre", { title: "Sujet C", metaTitle: "Girouette et méthode" });
    await creer("texte", { title: "Sujet D", bodyText: "Au milieu du texte : quincaillerie." });
    await creer("facture", { title: "Une facture claire" });
    // Classement : titre, puis résumé, puis texte ; puis nombre de mots ; puis date.
    await creer("rang-texte", { title: "Sujet E", bodyText: "xylophone marimba", jour: 9 });
    await creer("rang-resume", { title: "Sujet F", excerpt: "xylophone", jour: 8 });
    await creer("rang-titre", { title: "Le xylophone", jour: 1 });
    await creer("rang-titre-2mots", { title: "Xylophone et marimba", jour: 1 });
    await creer("rang-titre-recent", { title: "Un xylophone neuf", jour: 7 });
    // Filtres : aucun de ces articles ne doit sortir.
    await creer("brouillon", { title: "ornithorynque", status: "draft" });
    await creer("tier2", { title: "ornithorynque", tier: "tier_2_noindex_follow" });
    await creer("actu", { title: "ornithorynque", isNews: true });
    await creer("anglais", { title: "ornithorynque", locale: "en" });
    await creer("visible", { title: "ornithorynque" });
    for (let i = 0; i < 12; i++) await creer(`limite-${i}`, { title: `Hippocampe ${i}` });
  });

  afterAll(async () => {
    await nettoyer();
    await prisma.$disconnect();
  });

  it("trouve sans accent, sans égard à la casse, et avec accent", async () => {
    expect(await chercher("comptabilite")).toEqual(["compta"]);
    expect(await chercher("COMPTABILITÉ")).toEqual(["compta"]);
  });

  it("trouve plusieurs mots dans le désordre", async () => {
    expect(await chercher("client relance")).toEqual(["relance"]);
  });

  it("trouve un mot présent seulement dans le résumé, la description ou le méta-titre", async () => {
    expect(await chercher("tresorerie")).toEqual(["resume"]);
    expect(await chercher("zephyrin")).toEqual(["description"]);
    expect(await chercher("girouette")).toEqual(["metatitre"]);
  });

  it("trouve un mot présent seulement dans le texte de l'article", async () => {
    expect(await chercher("quincaillerie")).toEqual(["texte"]);
  });

  it("gère le pluriel simple dans les deux sens", async () => {
    expect(await chercher("factures")).toEqual(["facture"]);
    expect(await chercher("quincailleries")).toEqual(["texte"]);
  });

  it("« devis » ne trouve pas « devient », un mot se cherche à partir de son début", async () => {
    await creer("devient", { title: "Ce que devient la profession", jour: 20 });
    await creer("devis", { title: "Sujet G", excerpt: "Préparer un devis." });
    await creer("million", { title: "Un million", jour: 20 });
    expect(await chercher("devis")).toEqual(["devis"]);
    expect(await chercher("lion")).toEqual([]);
  });

  it("dans le texte, trouve les accents et les ligatures", async () => {
    await creer("accents", {
      title: "Sujet H",
      bodyText: "Des Écritures de fin d’été, à Noël, en œuvre.",
    });
    expect(await chercher("ecriture")).toEqual(["accents"]);
    expect(await chercher("noel")).toEqual(["accents"]);
    expect(await chercher("oeuvre")).toEqual(["accents"]);
  });

  it("classe par champ, puis nombre de mots, puis date", async () => {
    expect(await chercher("xylophone marimba")).toEqual([
      "rang-titre-2mots",
      "rang-titre-recent",
      "rang-titre",
      "rang-resume",
      "rang-texte",
    ]);
  });

  it("garde les filtres : publié, tier 1, hors actualité, langue demandée", async () => {
    expect(await chercher("ornithorynque")).toEqual(["visible"]);
  });

  it("limite à 10 articles", async () => {
    expect(await chercher("hippocampe")).toHaveLength(10);
  });

  it("ne renvoie que le titre et le slug", async () => {
    const r = await searchSite({ query: "quincaillerie", locale: "fr" });
    expect(Object.keys(r.articles[0]!).sort()).toEqual(["slug", "title"]);
  });

  it("un mot court se cherche entier", async () => {
    await creer("ia", { title: "L’IA au bureau" });
    await creer("social", { title: "Le dialogue social" });
    const trouves = await chercher("ia");
    expect(trouves).toContain("ia");
    expect(trouves).not.toContain("social");
  });

  it("caractères spéciaux : ni joker ni erreur", async () => {
    expect(await chercher("%%")).toEqual([]);
    expect(await chercher("__")).toEqual([]);
    expect(await chercher("\\\\ \"'")).toEqual([]);
    expect(await chercher("'; DROP TABLE articles; --")).toEqual([]);
    expect(await chercher('"comptabilite" % _ \\')).toEqual(["compta"]);
  });
});
