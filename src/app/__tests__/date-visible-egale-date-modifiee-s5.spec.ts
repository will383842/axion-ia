/**
 * S5 (audit SEO/GEO du 22/12/2026) — la date que la page MONTRE est celle que son JSON-LD déclare.
 *
 * Relevé de l'audit : `/fr/accessibilite` affichait le 6 mai 2026 et déclarait le 16 octobre ;
 * les articles du centre d'aide affichaient le 19 décembre et déclaraient le 8 juin ;
 * l'Observatoire 2027 affichait le 19 décembre et déclarait le 1er juillet.
 *
 * Une seule source par page : `src/content/dates-editoriales-pages.ts`, rendue par
 * `DATES_EDITORIALES` (`src/lib/seo/fraicheur.ts`).
 *
 * Mutation qui rougit : retaper une date dans une de ces pages, retirer une entrée du registre,
 * ou rebrancher le `dateModified` sur la date du manifeste git.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { MAJ_AIDE } from "@/app/[locale]/centre-aide/_v2027/contenu-2027";
import { MAJ_OBSERVATOIRE_2027 } from "@/app/[locale]/observatoire-ia/_v2027/contenu-2027";
import { jsonLdObservatoire2027 } from "@/app/[locale]/observatoire-ia/_v2027/jsonld-2027";
import {
  DATE_MAJ_ACCESSIBILITE,
  DATE_MAJ_ARTICLES_AIDE,
  DATE_MAJ_OBSERVATOIRE_2027,
} from "@/content/dates-editoriales-pages";
import { REFONTE } from "@/lib/refonte/pages";
import { buildWebPageJsonLd } from "@/lib/seo";
import { DATES_EDITORIALES, dateRoute } from "@/lib/seo/fraicheur";

const lire = (rel: string) => readFileSync(join(process.cwd(), rel), "utf8");
const jour = (iso: string) => new Date(iso).toISOString().slice(0, 10);

describe("S5 — déclaration d'accessibilité", () => {
  const page = lire("src/app/[locale]/accessibilite/page.tsx");

  it("le JSON-LD WebPage déclare la date montrée, en français comme en anglais", () => {
    expect(jour(dateRoute("/accessibilite"))).toBe(DATE_MAJ_ACCESSIBILITE);
    for (const [locale, path] of [
      ["fr", "/accessibilite"],
      ["en", "/accessibility"],
    ] as const) {
      const noeud = buildWebPageJsonLd({ locale, path, name: "x" }) as { dateModified?: string };
      expect(jour(noeud.dateModified ?? ""), path).toBe(DATE_MAJ_ACCESSIBILITE);
    }
  });

  it("les deux rendus de la page lisent la constante, aucune date retapée dans un attribut", () => {
    expect(page).toContain("dateIso={DATE_MAJ_ACCESSIBILITE}");
    expect(page).toContain("<time dateTime={DATE_MAJ_ACCESSIBILITE}>");
    expect(page).not.toMatch(/dateTime="\d{4}-\d{2}-\d{2}"|dateIso="\d{4}/);
  });

  it("le libellé affiché est bien l'écriture de cette date", () => {
    const lisible = new Date(`${DATE_MAJ_ACCESSIBILITE}T12:00:00Z`).toLocaleDateString("fr-FR", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
    expect(page).toContain(`"${lisible}"`);
  });
});

describe("S5 — articles du centre d'aide (version 2027)", () => {
  const corps = lire("src/app/[locale]/centre-aide/_v2027/CorpsAide.tsx");

  it("la date montrée et la date déclarée ont la même source", () => {
    expect(MAJ_AIDE.iso).toBe(DATE_MAJ_ARTICLES_AIDE);
    expect(jour(dateRoute("/centre-aide/[slug]"))).toBe(MAJ_AIDE.iso);
    expect(corps).toContain('updatedAt: dateRoute("/centre-aide/[slug]")');
    expect(corps).not.toContain("updatedAt: SITE_EDITORIAL_DATE");
    expect(corps).toContain("<time dateTime={MAJ_AIDE.iso}>{MAJ_AIDE.lisible}</time>");
  });

  it("le libellé court affiché est l'écriture de cette date", () => {
    const lisible = new Date(`${MAJ_AIDE.iso}T12:00:00Z`).toLocaleDateString("fr-FR", {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
    expect(MAJ_AIDE.lisible).toBe(lisible);
  });
});

describe("S5 — Observatoire (version 2027)", () => {
  it("WebPage et Dataset déclarent la date du <time> de la page", () => {
    expect(MAJ_OBSERVATOIRE_2027).toBe(DATE_MAJ_OBSERVATOIRE_2027);
    const noeuds = jsonLdObservatoire2027(0) as Array<{ "@type"?: string; dateModified?: string }>;
    const dates = noeuds
      .filter((n) => n["@type"] === "WebPage" || n["@type"] === "Dataset")
      .map((n) => jour(n.dateModified ?? ""));
    expect(dates).toEqual([MAJ_OBSERVATOIRE_2027, MAJ_OBSERVATOIRE_2027]);
    expect(lire("src/app/[locale]/observatoire-ia/_v2027/Corps.tsx")).toContain(
      "<time dateTime={MAJ_OBSERVATOIRE_2027}>",
    );
  });

  it("le plan du site ne suit cette date que lorsque la version 2027 est en ligne", () => {
    const enLigne =
      (REFONTE.pages as Readonly<Record<string, string>>)["observatoire"] === "nouvelle";
    expect(Object.prototype.hasOwnProperty.call(DATES_EDITORIALES, "/observatoire-ia")).toBe(
      enLigne,
    );
    if (enLigne) expect(jour(dateRoute("/observatoire-ia"))).toBe(MAJ_OBSERVATOIRE_2027);
  });
});
