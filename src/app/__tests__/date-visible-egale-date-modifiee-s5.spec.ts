/**
 * S5 (audit SEO/GEO du 22/12/2026) — la date que la page MONTRE vient d'une seule source,
 * `src/content/dates-editoriales-pages.ts`.
 *
 * Observatoire 2027 : le `dateModified` du JSON-LD lit cette même date (il en déclarait une autre).
 * Accessibilité et centre d'aide : seule la date montrée est verrouillée ici ; leur `dateModified`
 * dépend de `DATES_EDITORIALES` (`src/lib/seo/fraicheur.ts`), branché dans une PR à part.
 *
 * Mutation qui rougit : retaper une date dans une de ces pages, ou rebrancher le `dateModified`
 * de l'Observatoire sur la date du manifeste git.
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

const lire = (rel: string) => readFileSync(join(process.cwd(), rel), "utf8");
const jour = (iso: string) => new Date(iso).toISOString().slice(0, 10);

describe("S5 — déclaration d'accessibilité", () => {
  const page = lire("src/app/[locale]/accessibilite/page.tsx");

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
  it("la date montrée vient de la source unique", () => {
    expect(MAJ_AIDE.iso).toBe(DATE_MAJ_ARTICLES_AIDE);
    expect(lire("src/app/[locale]/centre-aide/_v2027/CorpsAide.tsx")).toContain(
      "<time dateTime={MAJ_AIDE.iso}>{MAJ_AIDE.lisible}</time>",
    );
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
});
