import { describe, expect, it, vi } from "vitest";

import {
  CITEES_MIN,
  calculerEtalonnage,
  cheminDeCitation,
  intervalle,
  phi,
  phraseRapport,
  type PageEtalonnee,
} from "../etalonnage";
import { blocPrecedent, lireCheminsCites } from "../etalonnage-lecture";
import { tacheCitabilite } from "../tache";

/** Jeu inventé : `critereA` sépare parfaitement citées et non citées, `critereB` n'a aucun effet. */
function jeu(nCitees: number, nAutres: number): { pages: PageEtalonnee[]; cites: Set<string> } {
  const pages: PageEtalonnee[] = [];
  const cites = new Set<string>();
  for (let i = 0; i < nCitees + nAutres; i++) {
    const citee = i < nCitees;
    const chemin = `/fr/page-${i}`;
    if (citee) cites.add(chemin);
    const ok: string[] = [];
    if (citee) ok.push("reponseDirecte");
    if (i % 2 === 0) ok.push("faq"); // indépendant de « citée » (alternance)
    pages.push({ chemin, criteresOk: ok });
  }
  return { pages, cites };
}

describe("P-ia-10 · étalonnage (calcul pur)", () => {
  it("phi : séparation parfaite = 1, indépendance = 0, marge vide = null", () => {
    expect(phi(10, 0, 0, 10)).toBe(1);
    expect(phi(5, 5, 5, 5)).toBe(0);
    expect(phi(10, 10, 0, 0)).toBeNull();
  });

  it("intervalle : refuse n ≤ 3, se resserre quand n grandit", () => {
    expect(intervalle(0.5, 3)).toBeNull();
    const petit = intervalle(0.5, 40)!;
    const grand = intervalle(0.5, 400)!;
    expect(grand.haut - grand.bas).toBeLessThan(petit.haut - petit.bas);
  });

  it("jeu synthétique connu : le critère discriminant a un effet, l'autre est sans effet", () => {
    const { pages, cites } = jeu(40, 60);
    const b = calculerEtalonnage(pages, cites, "2026-12");
    expect(b.n).toBe(100);
    expect(b.nCitees).toBe(40);
    const par = Object.fromEntries(b.criteres.map((c) => [c.critere, c]));
    expect(par["reponseDirecte"]!.verdict).toBe("effet");
    expect(par["reponseDirecte"]!.r).toBe(1);
    expect(par["faq"]!.verdict).toBe("sans_effet");
    // Critère jamais rempli : variance nulle, jamais un verdict.
    expect(par["markdown"]!.verdict).toBe("indetermine");
    expect(par["markdown"]!.r).toBeNull();
  });

  it(`moins de ${CITEES_MIN} pages citées : tout est indéterminé`, () => {
    const { pages, cites } = jeu(CITEES_MIN - 1, 100);
    const b = calculerEtalonnage(pages, cites, "2026-12");
    expect(b.criteres.every((c) => c.verdict === "indetermine")).toBe(true);
    expect(phraseRapport(b)).toContain("indéterminé");
    expect(b.proposesAuRetrait).toEqual([]);
  });

  it("un critère sans effet trois mois de suite est proposé au retrait, pas avant", () => {
    const { pages, cites } = jeu(40, 60);
    const m1 = calculerEtalonnage(pages, cites, "2026-10");
    const m2 = calculerEtalonnage(pages, cites, "2026-11", m1);
    expect(m2.proposesAuRetrait).toEqual([]);
    const m3 = calculerEtalonnage(pages, cites, "2026-12", m2);
    expect(m3.proposesAuRetrait).toEqual(["faq"]);
    expect(phraseRapport(m3)).toBe("critère sans effet : faq");
    // Recalcul dans le même mois : pas de double comptage.
    const m3bis = calculerEtalonnage(pages, cites, "2026-12", m3);
    expect(m3bis.proposesAuRetrait).toEqual(["faq"]);
    expect(m3bis.historique["faq"]).toHaveLength(2);
  });

  it("un mois indéterminé casse la série de trois", () => {
    const { pages, cites } = jeu(40, 60);
    const peu = jeu(5, 60);
    const m1 = calculerEtalonnage(pages, cites, "2026-10");
    const m2 = calculerEtalonnage(peu.pages, peu.cites, "2026-11", m1);
    const m3 = calculerEtalonnage(pages, cites, "2026-12", m2);
    expect(m3.proposesAuRetrait).toEqual([]);
  });

  it("cheminDeCitation : retire domaine, requête, ancre et barre finale", () => {
    expect(cheminDeCitation("https://axion-ia.com/fr/tarifs/?a=1#x")).toBe("/fr/tarifs");
    expect(cheminDeCitation("/fr/tarifs")).toBe("/fr/tarifs");
    expect(cheminDeCitation("https://axion-ia.com/")).toBe("/");
  });
});

describe("P-ia-10 · lecture des pages citées", () => {
  it("panel (domaine du site seulement) + exports à citations > 0, sans texte de requête", async () => {
    const prisma = {
      geoPanelReponse: {
        findMany: vi
          .fn()
          .mockResolvedValue([
            { urlsCitees: ["https://axion-ia.com/fr/a", "https://autre.example/fr/b", 3] },
            { urlsCitees: "invalide" },
          ]),
      },
      contentGenConfig: {
        findUnique: vi.fn().mockImplementation(({ where }: { where: { key: string } }) =>
          where.key === "seo:ia-generative-bing"
            ? {
                value: {
                  pages: [
                    { page: "https://axion-ia.com/fr/c", citations: 2 },
                    { page: "https://axion-ia.com/fr/d", citations: 0 },
                    { page: "/fr/e", citations: 1 },
                  ],
                },
              }
            : null,
        ),
      },
    } as never;
    const out = await lireCheminsCites(prisma, new Date("2026-12-16T10:00:00Z"));
    expect([...out].sort()).toEqual(["/fr/a", "/fr/c", "/fr/e"]);
  });

  it("blocPrecedent : valeur illisible = null", () => {
    expect(blocPrecedent(null)).toBeNull();
    expect(blocPrecedent({ etalonnage: { mois: 1 } })).toBeNull();
  });
});

describe("P-ia-10 · branchement dans la tâche mensuelle", () => {
  const HTML = `<html><head><link rel="canonical" href="https://axion-ia.com/fr/a"></head><body><main><h1>T</h1><p>Texte.</p></main></body></html>`;
  function deps(valeurExistante: unknown) {
    const upsert = vi.fn().mockResolvedValue({});
    return {
      upsert,
      prisma: {
        siteRoute: { findMany: vi.fn().mockResolvedValue([{ pathRendered: "/fr/a" }]) },
        geoPanelReponse: { findMany: vi.fn().mockResolvedValue([]) },
        contentGenConfig: {
          upsert,
          findUnique: vi
            .fn()
            .mockImplementation(({ where }: { where: { key: string } }) =>
              where.key === "seo_citabilite" && valeurExistante ? { value: valeurExistante } : null,
            ),
        },
      } as never,
    };
  }
  const base = {
    lireHtml: async () => HTML,
    maintenant: () => new Date("2026-12-14T09:00:00Z"),
    env: { CITABILITE_ENABLED: "true" },
    attendre: async () => undefined,
  };

  it("ajoute un bloc d'étalonnage (indéterminé sous 30 pages citées) aux notes", async () => {
    const { prisma, upsert } = deps(null);
    await tacheCitabilite({ prisma, ...base });
    const v = upsert.mock.calls[0]![0].update.value;
    expect(v.etalonnage.mois).toBe("2026-12");
    expect(v.etalonnage.nCitees).toBe(0);
    expect(
      v.etalonnage.criteres.every((c: { verdict: string }) => c.verdict === "indetermine"),
    ).toBe(true);
    expect(v.pages[0].criteresOk).toBeInstanceOf(Array);
  });

  it("reprend le bloc du mois en cours sans recalculer", async () => {
    const existant = {
      etalonnage: {
        mois: "2026-12",
        n: 9,
        nCitees: 1,
        criteres: [],
        historique: {},
        proposesAuRetrait: [],
      },
    };
    const { prisma, upsert } = deps(existant);
    await tacheCitabilite({ prisma, ...base });
    expect(upsert.mock.calls[0]![0].update.value.etalonnage.n).toBe(9);
  });
});
