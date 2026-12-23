/** K5 (V2-3) : lecture unique des motifs (90 jours, deux sources). */
import { describe, it, expect } from "vitest";
import { lireMotifs, lireJournalMotifs } from "../motifs";

const J = (s: string) => new Date(`${s}T00:00:00Z`);
const NOW = new Date("2026-12-10T10:00:00Z");

function prismaDe(
  lignes: Array<{ date: Date; source: string; motif: string; nombre: number }>,
  journal?: unknown,
) {
  return {
    seoMotifJour: {
      findMany: async () => lignes.map((l) => ({ ...l, famille: "" })),
    },
    contentGenConfig: {
      findUnique: async () => (journal === undefined ? null : { value: journal }),
    },
  } as never;
}

describe("lireMotifs", () => {
  it("séries par source, libellés français, variation et badge « nouveau »", async () => {
    const r = await lireMotifs({
      prisma: prismaDe(
        [
          { date: J("2026-12-09"), source: "inspection", motif: "noindex", nombre: 10 },
          { date: J("2026-12-10"), source: "inspection", motif: "noindex", nombre: 14 },
          { date: J("2026-12-10"), source: "inspection", motif: "soft_404", nombre: 2 },
          { date: J("2026-12-10"), source: "csv", motif: "noindex", nombre: 20 },
          { date: J("2026-12-10"), source: "csv", motif: "indexe", nombre: 500 },
          { date: J("2026-12-10"), source: "csv", motif: "non_indexe", nombre: 80 },
        ],
        { jour: "2026-12-10", nouveaux: ["soft_404"], entrees: { nombre: 0, exemples: [] } },
      ),
      maintenant: NOW,
    });
    expect(r).not.toBeNull();
    const ligne = r!.aujourdHui.find((x) => x.code === "noindex")!;
    expect(ligne.libelleFr).toBe("Exclue par la balise « noindex »");
    expect(ligne.nombre).toBe(14);
    expect(ligne.nombreGoogle).toBe(20);
    expect(ligne.variation).toBe(4);
    expect(ligne.nouveau).toBe(false);
    expect(r!.aujourdHui.find((x) => x.code === "soft_404")!.nouveau).toBe(true);
    expect(r!.csv.map((s) => s.code).sort()).toEqual(["indexe", "non_indexe", "noindex"].sort());
    expect(r!.inspection.find((s) => s.code === "noindex")!.points).toHaveLength(2);
    expect(r!.majLe).toBe("2026-12-10");
  });

  it("source illisible (table absente) ⇒ null, jamais zéro", async () => {
    const prisma = {
      seoMotifJour: {
        findMany: async () => {
          throw { code: "P2021" };
        },
      },
      contentGenConfig: { findUnique: async () => null },
    } as never;
    expect(await lireMotifs({ prisma, maintenant: NOW })).toBeNull();
  });

  it("aucune ligne ⇒ null (pas encore de relevé)", async () => {
    expect(await lireMotifs({ prisma: prismaDe([]), maintenant: NOW })).toBeNull();
  });
});

describe("lireJournalMotifs", () => {
  it("rend le journal du jour tel que la tâche l'a écrit, sinon null", async () => {
    const j = {
      jour: "2026-12-10",
      majLe: "x",
      etatInitial: false,
      nouveaux: [],
      hausses: [],
      entrees: { nombre: 3, exemples: ["/fr/a"] },
    };
    expect((await lireJournalMotifs(prismaDe([], j)))?.entrees.nombre).toBe(3);
    expect(await lireJournalMotifs(prismaDe([]))).toBeNull();
    expect(await lireJournalMotifs(prismaDe([], "n'importe quoi"))).toBeNull();
  });
});

describe("lireMotifs et le relevé Bing quotidien", () => {
  it("les compteurs Bing sont exclus de la lecture", async () => {
    let where: unknown;
    await lireMotifs({
      prisma: {
        seoMotifJour: {
          findMany: async (a: { where: unknown }) => {
            where = a.where;
            return [];
          },
        },
      } as never,
      maintenant: NOW,
    });
    expect(where).toMatchObject({ source: { not: "bing_releve" } });
  });
});
