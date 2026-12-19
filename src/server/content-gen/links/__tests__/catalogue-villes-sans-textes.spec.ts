import { describe, expect, it } from "vitest";
import { routing } from "@/i18n/routing";
import { getVillesCitablesMaillageHydratees } from "@/content/villes";
import { getVillesCitablesMaillage } from "@/content/villes/core";
import { construireCatalogueDynamique } from "../internal-link-catalog";

/**
 * Le catalogue lit les villes depuis `core` (sans les textes, ~24 Mo) : il doit rendre
 * exactement les mêmes villes, dans le même ordre, avec les mêmes URL et libellés
 * que la version hydratée.
 */
describe("catalogue de liens internes : villes sans textes", () => {
  const maintenant = new Date("2026-12-19T00:00:00Z");
  const core = getVillesCitablesMaillage(maintenant);
  const hydratees = getVillesCitablesMaillageHydratees(maintenant);

  it("mêmes villes, même ordre (slug et nameFr)", () => {
    expect(core.length).toBeGreaterThan(0);
    expect(core.map((v) => [v.slug, v.nameFr])).toEqual(hydratees.map((v) => [v.slug, v.nameFr]));
  });

  it("même catalogue dynamique (topics, URL, mots-clés)", () => {
    const routes = Object.keys(routing.pathnames);
    const a = construireCatalogueDynamique({ routes, villes: core, articles: [] });
    const b = construireCatalogueDynamique({ routes, villes: hydratees, articles: [] });
    expect(a).toEqual(b);
    expect(a.some((e) => e.url.startsWith("/audit/par-ville/"))).toBe(true);
  });
});
