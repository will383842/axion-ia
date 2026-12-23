import { describe, expect, it, vi } from "vitest";
import { lireMotifsAValider } from "../valider-correction";
import { motifsAValider } from "../motifs-a-valider";

const ENV = { SEO_VALIDER_CORRECTION_ENABLED: "true" };
const jour = (j: string): Date => new Date(`${j}T00:00:00Z`);
const c = (appliqueeLe: string) => ({ motif: "m", appliqueeLe });

describe("motifsAValider : mineurs de la relecture", () => {
  it("point « avant » vieux de plus de 7 jours : ignoré", () => {
    const serie = {
      motif: "m",
      points: [
        { jour: "2030-01-01", adresses: 100 },
        { jour: "2030-03-05", adresses: 10 },
      ],
    };
    expect(motifsAValider([serie], [c("2030-03-01")])).toEqual([]);
  });
  it("une correction d'hier ne masque pas la baisse due à la précédente", () => {
    const serie = {
      motif: "m",
      points: [
        { jour: "2030-01-01", adresses: 100 },
        { jour: "2030-01-10", adresses: 40 },
        { jour: "2030-01-11", adresses: 40 },
      ],
    };
    const r = motifsAValider([serie], [c("2030-01-01"), c("2030-01-10")]);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ avant: 100, apres: 40 });
  });
});

function prismaFictif() {
  return {
    seoMotifJour: {
      // Le motif tombe à zéro le 10 : la tâche n'écrit alors plus de ligne pour lui.
      findMany: vi.fn().mockResolvedValue([
        { source: "inspection", date: jour("2030-01-01"), motif: "introuvable_404", nombre: 8 },
        { source: "inspection", date: jour("2030-01-01"), motif: "indexe", nombre: 90 },
        { source: "inspection", date: jour("2030-01-10"), motif: "indexe", nombre: 98 },
      ]),
    },
    contentGenConfig: { findUnique: vi.fn().mockResolvedValue(null) },
    seoModification: {
      findMany: vi
        .fn()
        .mockResolvedValue([
          { url: "https://axion-ia.com/fr/blog/fictif", appliqueeLe: jour("2030-01-02") },
        ]),
    },
    seoUrlConnue: {
      findMany: vi.fn().mockResolvedValue([
        {
          chemin: "/fr/blog/fictif",
          dernierCode: "indexe",
          codePrecedent: "introuvable_404",
          codeChangeLe: jour("2030-01-09"),
        },
      ]),
    },
  };
}

describe("lireMotifsAValider", () => {
  const maintenant = jour("2030-01-12");
  it("drapeau éteint : null, aucune lecture", async () => {
    const p = prismaFictif();
    expect(await lireMotifsAValider(p as never, { maintenant, env: {} })).toBeNull();
    expect(p.seoMotifJour.findMany).not.toHaveBeenCalled();
    expect(p.seoModification.findMany).not.toHaveBeenCalled();
  });
  it("motif de l'adresse corrigée, tombé à zéro : listé avec son libellé et le lien", async () => {
    const r = await lireMotifsAValider(prismaFictif() as never, { maintenant, env: ENV });
    expect(r).toMatchObject({
      etat: "lu",
      motifs: [{ libelle: "Introuvable (404)", avant: 8, apres: 0 }],
    });
  });
  it("lecture en panne : « indisponible », jamais une liste vide", async () => {
    const p = prismaFictif();
    p.seoMotifJour.findMany.mockRejectedValue(new Error("panne"));
    expect(await lireMotifsAValider(p as never, { maintenant, env: ENV })).toEqual({
      etat: "indisponible",
    });
  });
});

describe("A1 : total inspecté, « indexé » compris", () => {
  it("l'inspection ralentit (tout baisse) : rien n'est proposé", async () => {
    const p = prismaFictif();
    p.seoMotifJour.findMany.mockResolvedValue([
      { source: "inspection", date: jour("2030-01-01"), motif: "introuvable_404", nombre: 8 },
      { source: "inspection", date: jour("2030-01-01"), motif: "indexe", nombre: 90 },
      { source: "inspection", date: jour("2030-01-10"), motif: "indexe", nombre: 20 },
    ]);
    expect(
      await lireMotifsAValider(p as never, { maintenant: jour("2030-01-12"), env: ENV }),
    ).toEqual({ etat: "lu", motifs: [] });
  });
});
