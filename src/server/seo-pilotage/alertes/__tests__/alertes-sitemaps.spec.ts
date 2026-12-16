import { describe, expect, it } from "vitest";

import { REPETITION_SITEMAP_ATTENTE_S, alertesSitemaps, type SitemapLu } from "../detecteurs";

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
  const vu = (iso: string) => ({ [base.chemin]: iso });
  it("en attente depuis plus de 48 h (depuis la soumission) : alerte ; à 47 h : rien", () => {
    const r = alertesSitemaps(
      [{ ...base, enAttente: true }],
      MAINTENANT,
      vu("2026-12-14T09:00:00Z"),
    );
    expect(r[0]?.niveau).toBe("alerte");
    expect(r[0]?.quoi).toContain("en attente depuis plus de 48 h");
    expect(
      alertesSitemaps([{ ...base, enAttente: true }], MAINTENANT, vu("2026-12-14T11:00:00Z")),
    ).toEqual([]);
  });
  it("plan en attente : anti-répétition propre de 14 jours ; autres problèmes : défaut", () => {
    const r = alertesSitemaps(
      [{ ...base, enAttente: true }],
      MAINTENANT,
      vu("2026-12-14T09:00:00Z"),
    );
    expect(r[0]?.repetitionS).toBe(14 * 24 * 3600);
    expect(REPETITION_SITEMAP_ATTENTE_S).toBe(14 * 24 * 3600);
    expect(un({ erreurs: 2 })[0]?.repetitionS).toBe(7 * 24 * 3600);
  });
  it("l'attente se date par la soumission, pas par la dernière lecture", () => {
    // Lue il y a 5 jours mais vue en attente seulement depuis 1 h : rien.
    expect(
      alertesSitemaps(
        [{ ...base, enAttente: true, derniereLecture: "2026-12-11T10:00:00Z" }],
        MAINTENANT,
        vu("2026-12-16T09:00:00Z"),
      ),
    ).toEqual([]);
  });
  it("en attente sans date de soumission connue : rien", () => {
    expect(alertesSitemaps([{ ...base, enAttente: true }], MAINTENANT)).toEqual([]);
  });
  it("pas relu depuis plus de 14 jours : alerte ; à 13 jours : rien", () => {
    expect(un({ derniereLecture: "2026-12-01T09:00:00Z" })[0]?.niveau).toBe("alerte");
    expect(un({ derniereLecture: "2026-12-03T10:00:00Z" })).toEqual([]);
    expect(un({ derniereLecture: "2026-12-08T09:00:00Z" })).toEqual([]); // 8 jours : plus d'alerte
  });
  it("une seule alerte par plan, clé SANS le jour (même problème = même clé d'un jour à l'autre)", () => {
    const f = (m: Date) =>
      alertesSitemaps(
        [{ ...base, erreurs: 1, avertissements: 2, derniereLecture: "2026-11-01T00:00:00Z" }],
        m,
      );
    const r = f(MAINTENANT);
    expect(r).toHaveLength(1);
    expect(r[0]?.cle).not.toMatch(/\d{4}-\d{2}-\d{2}/);
    expect(f(new Date("2026-12-17T10:00:00Z"))[0]?.cle).toBe(r[0]?.cle);
  });
  it("un problème d'une autre nature a une autre clé", () => {
    expect(un({ erreurs: 1 })[0]?.cle).not.toBe(
      un({ derniereLecture: "2026-11-01T00:00:00Z" })[0]?.cle,
    );
  });
  it("date illisible ou absente : aucune fausse alerte", () => {
    expect(un({ derniereLecture: "pas une date", enAttente: true })).toEqual([]);
    expect(un({ derniereLecture: null, enAttente: true })).toEqual([]);
    expect(alertesSitemaps([{ ...base, enAttente: true }], MAINTENANT, vu("pas une date"))).toEqual(
      [],
    );
  });
  it("compteurs null : rien", () => {
    expect(un({ erreurs: null, avertissements: null })).toEqual([]);
  });
});
