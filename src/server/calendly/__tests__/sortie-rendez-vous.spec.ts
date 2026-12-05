// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import {
  adresseDeReprise,
  adresseDeRepriseDuType,
  routePriveeDuSegment,
} from "../sortie-rendez-vous";

describe("reprendre un rendez-vous mène au bon parcours", () => {
  it("un apporteur reprend /appel/apporteur", () => {
    expect(adresseDeRepriseDuType("apporteur")).toBe("/appel/apporteur");
  });
  it("les autres liens privés reprennent leur parcours", () => {
    expect(adresseDeRepriseDuType("salon")).toBe("/appel/salon-gofab");
  });
  it("le client ne change pas", () => {
    for (const t of ["diagnostic", "echange_projet", "autre", null, undefined]) {
      expect(adresseDeRepriseDuType(t)).toBe("/appel");
    }
  });
  it("un segment d'URL inconnu ou public retombe sur /appel", () => {
    expect(routePriveeDuSegment("apporteur")).toBe("apporteur");
    expect(routePriveeDuSegment("diagnostic")).toBeNull();
    expect(adresseDeReprise(routePriveeDuSegment("<script>"))).toBe("/appel");
  });
});

const lire = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

describe("les pages d'annulation et de report n'envoient plus un apporteur vers /appel", () => {
  it("annuler : aucun lien /appel en dur ne subsiste", () => {
    const src = lire("src/app/[locale]/appel/annuler/page.tsx").replace(/\/\*[\s\S]*?\*\//g, "");
    expect(src).not.toMatch(/href="\/appel"/);
    // Seul « Ce rendez-vous n'existe plus » (ligne disparue, type inconnu) garde /appel.
    expect(src.match(/href: "\/appel"/g) ?? []).toHaveLength(1);
    expect(src).toContain("adresseDeReprise(route)");
  });
  it("reporter : les sorties après annulation suivent le type", () => {
    const src = lire("src/app/[locale]/appel/reporter/page.tsx").replace(/\/\*[\s\S]*?\*\//g, "");
    const dejaAnnule = src.slice(src.indexOf("function DejaAnnule"));
    expect(dejaAnnule.split("function EchecPrecedent")[0]).not.toMatch(/href: "\/appel"/);
  });
});
