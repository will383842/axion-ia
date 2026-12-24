/** SEO-REFONTE-1 : contrôle SEO d'une page passée en version 2027. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { REFONTE } from "@/lib/refonte/pages";
import { comparerPages, controlerPage, lireEtatSeo, noterAuPlan } from "../controle";

const URL_PAGE = "https://axion-ia.com/fr/tarifs";
const page = (tete: string, corps = "<h1>Tarifs</h1>") =>
  `<html><head><title>Tarifs</title><meta name="description" content="d">${tete}</head><body>${corps}</body></html>`;
const canonique = `<link rel="canonical" href="${URL_PAGE}">`;
const ld = (t: string) => `<script type="application/ld+json">{"@type":"${t}"}</script>`;
const plan = { present: true, lastmod: "2026-12-01" };

describe("contrôle d'une page", () => {
  it("page conforme : aucun défaut", () => {
    expect(controlerPage(URL_PAGE, page(canonique + ld("BreadcrumbList")), plan)).toEqual([]);
  });

  it("canonique absente ou ailleurs, noindex, JSON-LD absent ou cassé, h1, plan, lastmod", () => {
    expect(
      controlerPage(
        URL_PAGE,
        page(
          '<meta name="robots" content="noindex"><link rel="canonical" href="https://axion-ia.com/fr"><script type="application/ld+json">{</script>',
          "<h1>a</h1><h1>b</h1>",
        ),
        { present: false, lastmod: null },
      ),
    ).toEqual(["canonique", "noindex", "jsonld_illisible", "fil_ariane", "h1", "hors_plan"]);
    expect(
      controlerPage(URL_PAGE, page(canonique + ld("BreadcrumbList")), {
        present: true,
        lastmod: null,
      }),
    ).toEqual(["sans_lastmod"]);
  });

  it("l'accueil n'a pas besoin de fil d'Ariane", () => {
    const u = "https://axion-ia.com/fr";
    const html = page(`<link rel="canonical" href="${u}">` + ld("WebPage"));
    expect(controlerPage(u, html, plan)).toEqual([]);
  });
});

describe("chaque clé de la refonte est contrôlée ou exclue avec une raison", () => {
  const liste = JSON.parse(
    readFileSync(join(process.cwd(), "scripts/seo/refonte-pages.json"), "utf8"),
  ) as { pages: Record<string, { chemin?: string; motif?: string; exclu?: string }> };

  it("aucune clé oubliée, aucune clé périmée", () => {
    expect(Object.keys(liste.pages).sort()).toEqual(Object.keys(REFONTE.pages).sort());
    for (const [cle, p] of Object.entries(liste.pages))
      expect(p.chemin ?? p.motif ?? p.exclu, cle).toBeTruthy();
  });
});

describe("comparaison avant / après", () => {
  const AVANT = "http://avant.test";
  const APRES = "http://apres.test";
  const ldj = (o: unknown) => `<script type="application/ld+json">${JSON.stringify(o)}</script>`;
  const graphe = ldj({
    "@graph": [{ "@type": "Service", offers: { "@type": "Offer" } }, { "@type": "BreadcrumbList" }],
  });
  const etat = (base: string, ldBloc: string, canon = "/fr/tarifs", lastmod = "2026-12-01") =>
    lireEtatSeo(
      base,
      { statut: 200, html: page(`<link rel="canonical" href="${base}${canon}">` + ldBloc) },
      { present: true, lastmod },
    );
  const entree = (avant: ReturnType<typeof etat> | null, apres: ReturnType<typeof etat>) => ({
    cle: "tarifs",
    url: URL_PAGE,
    avant,
    apres,
  });

  it("type JSON-LD perdu, même imbriqué : page à purger et à signaler", () => {
    const apres = etat(APRES, ldj([{ "@type": "Service" }, { "@type": ["BreadcrumbList"] }]));
    const r = comparerPages([entree(etat(AVANT, graphe), apres)]);
    expect(r.ecarts).toEqual([{ cle: "tarifs", url: URL_PAGE, typesPerdus: ["Offer"] }]);
    expect(r.aPurgerEtSignaler).toEqual([URL_PAGE]);
  });

  it("canonique changée", () => {
    const r = comparerPages([entree(etat(AVANT, graphe), etat(APRES, graphe, "/fr/prix"))]);
    expect(r.ecarts).toEqual([
      { cle: "tarifs", url: URL_PAGE, canonique: { avant: "/fr/tarifs", apres: "/fr/prix" } },
    ]);
    expect(r.aPurgerEtSignaler).toEqual([URL_PAGE]);
  });

  it("date au plan changée", () => {
    const apres = etat(APRES, graphe, "/fr/tarifs", "2026-12-20");
    const r = comparerPages([entree(etat(AVANT, graphe), apres)]);
    expect(r.ecarts[0]?.lastmod).toEqual({ avant: "2026-12-01", apres: "2026-12-20" });
    expect(r.aPurgerEtSignaler).toEqual([URL_PAGE]);
  });

  it("page inchangée, absente de la liste (l'hôte des deux bases est ignoré)", () => {
    const r = comparerPages([entree(etat(AVANT, graphe), etat(APRES, graphe))]);
    expect(r).toEqual({ ecarts: [], nonComparees: [], aPurgerEtSignaler: [] });
  });

  it("page sans version « avant » : dite non comparée, pas rangée avec les inchangées", () => {
    const absente = lireEtatSeo(
      AVANT,
      { statut: 404, html: "" },
      { present: false, lastmod: null },
    );
    for (const avant of [null, absente]) {
      const r = comparerPages([entree(avant, etat(APRES, graphe))]);
      expect(r.nonComparees).toEqual([
        { cle: "tarifs", url: URL_PAGE, motif: avant ? "avant : HTTP 404" : "avant : non lue" },
      ]);
      expect(r.aPurgerEtSignaler).toEqual([]);
    }
  });

  it("page servie avant et plus après : écart de statut, à purger", () => {
    const apres = lireEtatSeo(APRES, { statut: 404, html: "" }, { present: false, lastmod: null });
    const r = comparerPages([entree(etat(AVANT, graphe), apres)]);
    expect(r.ecarts).toEqual([{ cle: "tarifs", url: URL_PAGE, statutApres: 404 }]);
    expect(r.aPurgerEtSignaler).toEqual([URL_PAGE]);
  });

  it("erreur serveur d'un côté : non comparée, jamais « inchangée »", () => {
    const panne = lireEtatSeo(APRES, { statut: 503, html: "" }, { present: true, lastmod: null });
    const r = comparerPages([entree(etat(AVANT, graphe), panne)]);
    expect(r.nonComparees[0]?.motif).toBe("après : HTTP 503");
    expect(r.aPurgerEtSignaler).toEqual([]);
  });
});

describe("date d'une page présente dans plusieurs plans", () => {
  const A = "2026-12-01T00:00:00.000Z";
  const B = "2026-12-10";
  it.each([
    ["plan de pages puis plan d'images sans date", [A, null], A],
    ["plan d'images d'abord", [null, A], A],
    ["deux dates : la plus récente, dans les deux ordres", [B, A], B],
    ["deux dates, ordre inverse", [A, B], B],
    ["date illisible : elle n'écrase pas une date lisible", [A, "bientôt"], A],
    ["jamais datée", [null, null], null],
  ])("%s", (_nom, dates, attendu) => {
    const plan = new Map<string, string | null>();
    for (const d of dates) noterAuPlan(plan, "/fr/services/a", d);
    expect(plan.get("/fr/services/a")).toBe(attendu);
    expect(plan.has("/fr/services/a")).toBe(true);
  });
});
