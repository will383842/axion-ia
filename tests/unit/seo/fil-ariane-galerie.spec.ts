// @vitest-environment node
/**
 * N8 — Galerie : le fil est visible aussi sans filtre, et aucun `item` ne porte
 * de `?` sauf s'il égale la canonique de la page.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { filGalerie } from "@/app/[locale]/galerie/fil-ariane";

const SITE = "https://axion-ia.com";
const PAGE = readFileSync(join(process.cwd(), "src/app/[locale]/galerie/page.tsx"), "utf8");

describe("filGalerie", () => {
  it("sans filtre : Accueil > Banque d'images, sans « ? »", () => {
    const fil = filGalerie({
      locale: "fr",
      siteUrl: SITE,
      niveau3: null,
      canonique: `${SITE}/fr/galerie`,
    });
    expect(fil.map((n) => n.name)).toEqual(["Accueil", "Banque d'images"]);
    expect(fil.some((n) => n.url.includes("?"))).toBe(false);
  });

  it("sans filtre, page 2 : toujours aucun « ? » (la canonique de la page n'est pas un niveau)", () => {
    const fil = filGalerie({
      locale: "fr",
      siteUrl: SITE,
      niveau3: null,
      canonique: `${SITE}/fr/galerie?page=2`,
    });
    expect(fil).toHaveLength(2);
    expect(fil.some((n) => n.url.includes("?"))).toBe(false);
  });

  it("vue filtrée : le dernier niveau est la canonique, les autres sans « ? »", () => {
    const canonique = `${SITE}/fr/galerie?module=audits`;
    const fil = filGalerie({ locale: "fr", siteUrl: SITE, niveau3: "Audits", canonique });
    expect(fil.map((n) => n.name)).toEqual(["Accueil", "Banque d'images", "Audits"]);
    expect(fil[2]?.url).toBe(canonique);
    expect(fil.slice(0, 2).some((n) => n.url.includes("?"))).toBe(false);
  });

  it("en anglais : libellés Home > Image bank", () => {
    const fil = filGalerie({
      locale: "en",
      siteUrl: SITE,
      niveau3: null,
      canonique: `${SITE}/en/galerie`,
    });
    expect(fil.map((n) => n.name)).toEqual(["Home", "Image bank"]);
  });
});

describe("page /galerie", () => {
  it("le fil visible n'est plus réservé aux vues filtrées", () => {
    expect(PAGE).not.toMatch(/\{niveau3 && \(\s*<nav/);
  });

  it("le JSON-LD et le fil visible viennent de la même fonction", () => {
    expect(PAGE).toMatch(/filGalerie\(/);
    expect(PAGE).not.toMatch(/buildQueryString\(filters\)\}`\s*\}\]/);
  });

  it("la branche de repli du hub (sans section) a aussi son fil visible et son JSON-LD via filGalerie", () => {
    expect(PAGE.match(/filGalerie\(/g)?.length).toBeGreaterThanOrEqual(2);
    expect(PAGE).not.toMatch(/name: "Banque d'images"/);
    expect(PAGE.match(/<nav aria-label=/g)?.length).toBeGreaterThanOrEqual(2);
  });
});
