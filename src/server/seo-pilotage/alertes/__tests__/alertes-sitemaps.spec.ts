import { describe, expect, it } from "vitest";

import { alertesSitemaps, type SitemapLu } from "../detecteurs";

const MAINTENANT = new Date("2026-12-16T10:00:00Z");
const base: SitemapLu = {
  chemin: "https://axion-ia.com/sitemap-index.xml",
  erreurs: 0,
  avertissements: 0,
  enAttente: false,
  derniereLecture: "2026-12-15T10:00:00Z",
};
const un = (o: Partial<SitemapLu>) => alertesSitemaps([{ ...base, ...o }], MAINTENANT);

describe("alertesSitemaps", () => {
  it("plan sain ou source absente : rien", () => {
    expect(un({})).toEqual([]);
    expect(alertesSitemaps(null, MAINTENANT)).toEqual([]);
  });
  it("erreurs > 0 : alerte", () => {
    const [a] = un({ erreurs: 2 });
    expect(a?.niveau).toBe("alerte");
    expect(a?.quoi).toContain("2 erreur(s)");
  });
  it("avertissements seuls : info", () => {
    const [a] = un({ avertissements: 3 });
    expect(a?.niveau).toBe("info");
  });
  it("en attente depuis plus de 48 h : alerte ; à 47 h : rien", () => {
    expect(un({ enAttente: true, derniereLecture: "2026-12-14T09:00:00Z" })[0]?.niveau).toBe(
      "alerte",
    );
    expect(un({ enAttente: true, derniereLecture: "2026-12-14T11:00:00Z" })).toEqual([]);
  });
  it("pas relu depuis plus de 7 jours : alerte", () => {
    expect(un({ derniereLecture: "2026-12-08T09:00:00Z" })[0]?.niveau).toBe("alerte");
    expect(un({ derniereLecture: "2026-12-10T10:00:00Z" })).toEqual([]);
  });
  it("une seule alerte par plan, clé sans le jour", () => {
    const r = un({ erreurs: 1, avertissements: 2, derniereLecture: "2026-11-01T00:00:00Z" });
    expect(r).toHaveLength(1);
    expect(r[0]?.cle).toBe("sitemap:https://axion-ia.com/sitemap-index.xml");
    expect(r[0]?.cle).not.toContain("2026");
  });
  it("date illisible ou absente : aucune fausse alerte", () => {
    expect(un({ derniereLecture: "pas une date", enAttente: true })).toEqual([]);
    expect(un({ derniereLecture: null, enAttente: false })).toEqual([]);
  });
  it("plan en attente jamais lu : alerte", () => {
    const r = un({ derniereLecture: null, enAttente: true });
    expect(r[0]?.niveau).toBe("alerte");
    expect(r[0]?.quoi).toContain("jamais lu");
  });
  it("compteurs null : rien", () => {
    expect(un({ erreurs: null, avertissements: null })).toEqual([]);
  });
});
