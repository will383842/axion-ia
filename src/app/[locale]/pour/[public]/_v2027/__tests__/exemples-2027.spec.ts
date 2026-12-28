import { describe, expect, it, vi } from "vitest";

import { casPublieParSlug } from "@/lib/cas-concrets/publication";

import { lienResolu } from "../../../../../../../tests/unit/refonte/outils/liens";
import { PAGES_POUR } from "../contenu-2027";
import { EXEMPLES } from "../exemples-2027";

vi.mock("server-only", () => ({}));

/** Seules pages hors cas concrets admises : `lienResolu` accepte tout sous un dossier `[slug]`. */
const PAGES_FIXES = new Set(["/fr/ce-que-l-ia-fait/tableaux-de-bord-sans-excel"]);
const fiches = new Set(PAGES_POUR.flatMap((p) => p.taches.map((t) => t.fiche)));

describe("pages Pour v2027 : bouton « Voir l'exemple »", () => {
  it("chaque exemple mène à une page publiée", () => {
    for (const [fiche, href] of Object.entries(EXEMPLES)) {
      const cas = /^\/fr\/cas-concrets\/([a-z0-9-]+)$/.exec(href)?.[1];
      if (cas) expect(casPublieParSlug(cas), `${fiche} → ${href}`).not.toBeNull();
      else {
        expect(PAGES_FIXES.has(href), `${fiche} → ${href}`).toBe(true);
        expect(lienResolu(href.replace(/^\/fr/, "")), `${fiche} → ${href}`).toBe(true);
      }
    }
  });

  it("aucune entrée orpheline, aucun exemple répété pour deux tâches", () => {
    for (const fiche of Object.keys(EXEMPLES)) expect(fiches.has(fiche), fiche).toBe(true);
    expect(new Set(Object.values(EXEMPLES)).size).toBe(Object.keys(EXEMPLES).length);
  });

  it("chaque page montre au moins un exemple", () => {
    for (const p of PAGES_POUR)
      expect(
        p.taches.some((t) => t.fiche in EXEMPLES),
        p.slug,
      ).toBe(true);
  });
});
