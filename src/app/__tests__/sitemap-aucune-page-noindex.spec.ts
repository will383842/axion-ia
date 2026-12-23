/**
 * Un plan du site ne liste que des pages indexables (audit Search Console du 05/12/2026 :
 * 48 adresses `noindex` déclarées dans les plans, et des `/telecharger` offerts comme pages).
 */
import { describe, expect, it } from "vitest";

import { VILLES_PUBLIABLES_CAP } from "@/generated/villes-publiables";

import { estIndexableAuPlan } from "../sitemap";

describe("estIndexableAuPlan", () => {
  it("refuse les téléchargements de la galerie, dans les deux locales", () => {
    expect(estIndexableAuPlan("https://axion-ia.com/fr/galerie/mon-image/telecharger")).toBe(false);
    expect(estIndexableAuPlan("https://axion-ia.com/en/gallery/my-image/download")).toBe(false);
  });

  it("refuse les pages service × ville (noindex par décision du 18/11/2026)", () => {
    expect(estIndexableAuPlan("https://axion-ia.com/fr/audit/par-ville/lyon")).toBe(false);
    expect(estIndexableAuPlan("https://axion-ia.com/fr/formations/par-ville/lyon")).toBe(false);
  });

  it("drapeau de la porte éteint : aucune page par-ville n'est indexable", () => {
    expect(estIndexableAuPlan("https://axion-ia.com/fr/audit/par-ville/lyon", {})).toBe(false);
  });

  it("drapeau allumé : une ville publiable reste au plan (pas de retrait à tort)", () => {
    const ville = VILLES_PUBLIABLES_CAP[0];
    if (!ville) return;
    const env = { VILLES_PORTE_QUALITE_ACTIVE: "true" };
    expect(estIndexableAuPlan(`https://axion-ia.com/fr/audit/par-ville/${ville}`, env)).toBe(true);
  });

  it("refuse une ville ou une région hors liste indexable", () => {
    expect(
      estIndexableAuPlan("https://axion-ia.com/fr/implantations/bretagne/commune-inconnue"),
    ).toBe(false);
  });

  it("garde les pages indexables", () => {
    expect(estIndexableAuPlan("https://axion-ia.com/fr/galerie/mon-image")).toBe(true);
    expect(
      estIndexableAuPlan("https://axion-ia.com/fr/implantations/auvergne-rhone-alpes/lyon"),
    ).toBe(true);
    expect(estIndexableAuPlan("https://axion-ia.com/fr/a-propos")).toBe(true);
  });
});
