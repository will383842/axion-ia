/**
 * Espace formateur v2027, lot B (rémunération, séances, sessions) : feuille servie seulement clé allumée, éteinte = rien
 * de rendu, feuille sans hex, toutes les règles sous `.p27 .ef-mn`, aucun `<main>` ajouté, pages câblées.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const pageNouvelle = vi.fn<(id: string, locale: string) => Promise<boolean>>();
vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: (...a: [string, string]) => pageNouvelle(...a),
}));

import { HabillageFormateurB } from "@/app/[locale]/espace-formateur/_habillage-b";

const RACINE = resolve(__dirname, "../../..");
const lire = (f: string) => readFileSync(resolve(RACINE, f), "utf8");
const css = lire("public/refonte/pages/espace-formateur-b.css");
const PAGES = [
  "remuneration/page.tsx",
  "seances/page.tsx",
  "seances/[id]/page.tsx",
  "sessions/page.tsx",
  "sessions/[id]/page.tsx",
];

describe("espace formateur v2027, lot B", () => {
  beforeEach(() => pageNouvelle.mockReset());

  it("clé éteinte : rien n'est rendu", async () => {
    pageNouvelle.mockResolvedValue(false);
    const el = await HabillageFormateurB();
    expect(el).toBeNull();
    expect(pageNouvelle).toHaveBeenCalledWith("espace-formateur", "fr");
  });

  it("clé allumée : la feuille du lot B est rendue", async () => {
    pageNouvelle.mockResolvedValue(true);
    const el = await HabillageFormateurB();
    expect(renderToStaticMarkup(el)).toMatch(/espace-formateur-b|\.p27 \.ef-mn/);
  });

  it("feuille : aucun hex, aucune couleur en dur, toutes les règles sous .p27 .ef-mn", () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
    const sansCommentaires = css.replace(/\/\*[\s\S]*?\*\//g, "");
    const selecteurs = [...sansCommentaires.matchAll(/(?:^|})\s*([^{}@]+)\{/g)].map((m) =>
      m[1]!.trim(),
    );
    expect(selecteurs.length).toBeGreaterThan(10);
    for (const bloc of selecteurs) {
      for (const s of bloc.split(",")) expect(s.trim()).toMatch(/^\.p27 \.ef-mn/);
    }
  });

  it("texte courant : 16 px au téléphone, 15 px au plus sur ordinateur", () => {
    expect(css).toMatch(/\.text-sm\s*\{\s*font-size:\s*1rem/);
    expect(css).toMatch(
      /@media \(min-width: 900px\)[\s\S]*\.text-sm\s*\{\s*font-size:\s*0\.9375rem/,
    );
  });

  it("les cinq pages posent la feuille, aucune n'ajoute de <main>", () => {
    for (const p of PAGES) {
      const src = lire(`src/app/[locale]/espace-formateur/${p}`);
      expect(src).toContain("<HabillageFormateurB />");
      expect(src).not.toMatch(/<main[\s>]/);
    }
    expect(lire("src/app/[locale]/espace-formateur/_habillage-b.tsx")).not.toMatch(
      /<main[\s>]|["']use client["']/,
    );
  });
});
