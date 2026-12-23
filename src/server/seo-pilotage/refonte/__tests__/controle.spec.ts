/** SEO-REFONTE-1 : contrôle SEO d'une page passée en version 2027. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { REFONTE } from "@/lib/refonte/pages";
import { controlerPage } from "../controle";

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
