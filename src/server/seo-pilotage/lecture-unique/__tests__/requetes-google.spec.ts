import { describe, expect, it, vi } from "vitest";

import { lireRequetesParPage, type LecteurRequetesGoogle } from "../requetes-google";
import { recalculerKeywordTracking, type BaseRecalcul } from "../../recalcul";

const MAINTENANT = new Date("2026-12-08T10:00:00Z");

function jour(i: number): Date {
  // 28 jours finissant la veille.
  return new Date(Date.UTC(2026, 11, 7 - i));
}

interface Ligne {
  chemin: string;
  requeteId: number;
  clics: number;
  impressions: number;
  positionSum: number;
}

/** Faux Prisma : mêmes lignes servies à `groupBy` (module canonique) et `findMany` (recalcul). */
function fauxPrisma(lignes: Ligne[], jours = 28) {
  const runs = Array.from({ length: jours }, (_, i) => ({ jour: jour(i) }));
  const textes = new Map<number, string>(
    Array.from({ length: 40 }, (_, i) => [i + 1, `requête ${i + 1}`] as [number, string]),
  );
  const keywordUpsert = vi.fn();
  const base = {
    gscImportRun: { findMany: vi.fn().mockResolvedValue(runs) },
    gscRequete: {
      findMany: vi.fn(async ({ where }: { where: { id: { in: number[] } } }) =>
        where.id.in.filter((id) => textes.has(id)).map((id) => ({ id, texte: textes.get(id)! })),
      ),
    },
    gscPageRequeteJour: {
      groupBy: vi.fn(async () => {
        const m = new Map<string, Ligne>();
        for (const l of lignes) {
          const k = `${l.chemin}|${l.requeteId}`;
          const c = m.get(k) ?? { ...l, clics: 0, impressions: 0, positionSum: 0 };
          c.clics += l.clics;
          c.impressions += l.impressions;
          c.positionSum += l.positionSum;
          m.set(k, c);
        }
        return [...m.values()]
          .filter((c) => c.impressions > 0)
          .sort((a, b) => b.clics - a.clics || b.impressions - a.impressions)
          .map((c) => ({
            chemin: c.chemin,
            requeteId: c.requeteId,
            _sum: { clics: c.clics, impressions: c.impressions, positionSum: c.positionSum },
          }));
      }),
      findMany: vi.fn(async () => lignes),
    },
    article: {
      findMany: vi.fn().mockResolvedValue([
        {
          id: "a1",
          isNews: false,
          templateVariant: null,
          translations: [{ slug: "mon-article" }],
        },
      ]),
    },
    keywordTracking: {
      findUnique: vi.fn().mockResolvedValue(null),
      upsert: keywordUpsert,
    },
  };
  return { base, keywordUpsert };
}

const lignesPage = (chemin: string, n: number): Ligne[] =>
  Array.from({ length: n }, (_, i) => ({
    chemin,
    requeteId: i + 1,
    clics: 30 - i,
    impressions: 100 + i,
    positionSum: (3 + i) * (100 + i),
  }));

describe("lireRequetesParPage", () => {
  it("rend le top 10 de chaque page, position pondérée, trié clics puis impressions", async () => {
    const { base } = fauxPrisma(lignesPage("/fr/blog/x", 15));
    const r = await lireRequetesParPage(base as unknown as LecteurRequetesGoogle, {
      maintenant: () => MAINTENANT,
    });
    expect(r).not.toBeNull();
    expect(r).toHaveLength(10);
    expect(r![0]).toEqual({
      requete: "requête 1",
      chemin: "/fr/blog/x",
      position: 3,
      impressions: 100,
      clics: 30,
    });
    expect(r!.map((x) => x.clics)).toEqual([...r!.map((x) => x.clics)].sort((a, b) => b - a));
  });

  it("historique incomplet (un jour manque) : null, jamais une liste vide", async () => {
    const { base } = fauxPrisma(lignesPage("/fr/blog/x", 3), 27);
    const r = await lireRequetesParPage(base as unknown as LecteurRequetesGoogle, {
      maintenant: () => MAINTENANT,
    });
    expect(r).toBeNull();
    expect(base.gscPageRequeteJour.groupBy).not.toHaveBeenCalled();
  });

  it("une requête au texte purgé est ignorée, jamais reconstruite", async () => {
    const lignes: Ligne[] = [
      { chemin: "/fr/a", requeteId: 999, clics: 5, impressions: 10, positionSum: 20 },
      ...lignesPage("/fr/a", 1),
    ];
    const { base } = fauxPrisma(lignes);
    const r = await lireRequetesParPage(base as unknown as LecteurRequetesGoogle, {
      maintenant: () => MAINTENANT,
    });
    expect(r!.map((x) => x.requete)).toEqual(["requête 1"]);
  });

  it("même top 10 que le recalcul (ancienne copie KeywordTracking) pour la même page", async () => {
    const { base, keywordUpsert } = fauxPrisma(lignesPage("/fr/blog/mon-article", 15));
    const source = await lireRequetesParPage(base as unknown as LecteurRequetesGoogle, {
      maintenant: () => MAINTENANT,
    });
    await recalculerKeywordTracking(base as unknown as BaseRecalcul, {
      maintenant: () => MAINTENANT,
    });
    const copie = keywordUpsert.mock.calls.map((c) => c[0].create);
    const dePage = source!.filter((s) => s.chemin === "/fr/blog/mon-article");
    expect(copie.length).toBeGreaterThan(0);
    expect(new Set(copie.map((c) => c.keyword))).toEqual(new Set(dePage.map((s) => s.requete)));
    for (const c of copie) {
      const s = dePage.find((x) => x.requete === c.keyword)!;
      expect(c.position).toBeCloseTo(s.position);
      expect(c.impressions).toBe(s.impressions);
      expect(c.clicks).toBe(s.clics);
    }
  });
});
