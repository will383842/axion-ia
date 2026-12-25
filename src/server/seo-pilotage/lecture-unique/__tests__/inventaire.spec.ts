import { describe, expect, it, vi } from "vitest";

import { lireInventaire } from "../inventaire";

type Groupe = {
  famille: string;
  etatAttendu: string;
  dernierCode: string | null;
  _count: { _all: number };
};
const g = (
  famille: string,
  etatAttendu: string,
  dernierCode: string | null,
  n: number,
): Groupe => ({
  famille,
  etatAttendu,
  dernierCode,
  _count: { _all: n },
});

function prismaFactice(
  groupes: Groupe[],
  surcharge: {
    suivies?: number;
    horsListe?: number;
    maxVu?: Partial<Record<"vuPlanLe" | "vuSiteRouteLe" | "vuGscPerfLe", Date | null>>;
  } = {},
) {
  const groupBy = vi.fn().mockResolvedValue(groupes);
  const count = vi
    .fn()
    .mockImplementation(async (args: { where: { siteRouteId: unknown } }) =>
      args.where.siteRouteId === null ? (surcharge.horsListe ?? 0) : (surcharge.suivies ?? 0),
    );
  const aggregate = vi.fn().mockResolvedValue({
    _max: { vuPlanLe: null, vuSiteRouteLe: null, vuGscPerfLe: null, ...surcharge.maxVu },
  });
  const findMany = vi.fn();
  return {
    prisma: { seoUrlConnue: { groupBy, count, aggregate, findMany } },
    groupBy,
    count,
    findMany,
  };
}

describe("lireInventaire", () => {
  it("compte par famille avec UN groupBy, jamais un findMany + somme en JS", async () => {
    const p = prismaFactice([g("en", "redirection", "redirection", 3)], { suivies: 2 });
    await lireInventaire(p.prisma as never);
    expect(p.groupBy).toHaveBeenCalledTimes(1);
    expect(p.groupBy.mock.calls[0]![0].by).toEqual(["famille", "etatAttendu", "dernierCode"]);
    expect(p.findMany).not.toHaveBeenCalled();
  });

  it("total, suivies, à classer, par famille et écarts", async () => {
    const p = prismaFactice(
      [
        g("en", "redirection", "redirection", 40),
        g("en", "redirection", "introuvable_404", 2),
        g("en", "redirection", null, 8),
        g("siteroute_indexable", "indexable", "indexe", 90),
        g("siteroute_indexable", "indexable", "noindex", 4),
        g("inconnue", "a_classer", null, 6),
        g("inconnue", "a_classer", "indexe", 1),
      ],
      { suivies: 94, horsListe: 12, maxVu: { vuPlanLe: new Date("2026-12-08T00:00:00Z") } },
    );
    const v = await lireInventaire(p.prisma as never);
    expect(v).not.toBeNull();
    expect(v!.total).toBe(151);
    expect(v!.suivies).toBe(94);
    expect(v!.aClasser).toBe(7);
    expect(v!.controlees).toBe(137);
    expect(v!.horsListeInspectees).toBe(12);
    expect(v!.ecartsIndexables).toBe(4);
    const en = v!.parFamille.find((f) => f.famille === "en")!;
    expect(en).toMatchObject({ total: 50, ecarts: 2, parEtatAttendu: { redirection: 50 } });
    const a = v!.parFamille.find((f) => f.famille === "inconnue")!;
    expect(a.ecarts).toBe(0); // à classer : jamais d'écart
    expect(v!.majLe).toBe("2026-12-08");
  });

  it("attente et écart séparés, sans rien perdre : contrôlées = conformes + attente + écarts", async () => {
    const v = await lireInventaire(
      prismaFactice([
        g("au_plan", "indexable", "indexe", 10),
        g("au_plan", "indexable", "explore_non_indexe", 5),
        g("au_plan", "indexable", "inconnue_google", 2),
        g("au_plan", "indexable", "noindex", 3),
        g("telecharger", "bloquee_voulue", "inconnue_google", 7),
        g("telecharger", "bloquee_voulue", "indexe_bloque_robots", 1),
        g("markdown_ferme", "introuvable_voulue", "noindex", 4),
      ]).prisma as never,
    );
    expect(v).toMatchObject({ controlees: 32, attenteIndexables: 7, ecartsIndexables: 3 });
    const f = (n: string) => v!.parFamille.find((x) => x.famille === n);
    expect(f("au_plan")).toMatchObject({ attente: 7, ecarts: 3 });
    expect(f("telecharger")).toMatchObject({ attente: 0, ecarts: 1 });
    expect(f("markdown_ferme")).toMatchObject({ attente: 0, ecarts: 0 });
  });

  it("familles triées par taille décroissante, puis par nom", async () => {
    const p = prismaFactice([
      g("b", "indexable", null, 1),
      g("a", "indexable", null, 1),
      g("c", "indexable", null, 5),
    ]);
    const v = await lireInventaire(p.prisma as never);
    expect(v!.parFamille.map((f) => f.famille)).toEqual(["c", "a", "b"]);
  });

  it("hors liste jamais inspectée : « indisponible » (null), pas 0", async () => {
    const v = await lireInventaire(
      prismaFactice([g("en", "redirection", null, 3)], { horsListe: 0 }).prisma as never,
    );
    expect(v!.horsListeInspectees).toBeNull();
  });

  it("aucune adresse inspectée : écarts indisponibles (null), pas 0", async () => {
    const v = await lireInventaire(
      prismaFactice([g("en", "redirection", null, 3)]).prisma as never,
    );
    expect(v!.controlees).toBe(0);
    expect(v!.ecartsIndexables).toBeNull();
    expect(v!.attenteIndexables).toBeNull();
    expect(v!.parFamille[0]!.ecarts).toBeNull();
    expect(v!.parFamille[0]!.attente).toBeNull();
  });

  it("seules des adresses NON indexables contrôlées : écarts à indexer indisponibles (null), pas 0", async () => {
    const v = await lireInventaire(
      prismaFactice([
        g("en", "redirection", "redirection", 3),
        g("a_classer", "indexable", null, 5),
      ]).prisma as never,
    );
    expect(v!.controlees).toBe(3);
    expect(v!.ecartsIndexables).toBeNull();
  });

  it("au moins une adresse indexable contrôlée et conforme : 0 écart (vrai zéro)", async () => {
    const v = await lireInventaire(
      prismaFactice([g("fr", "indexable", "indexe", 2)]).prisma as never,
    );
    expect(v!.ecartsIndexables).toBe(0);
  });

  it("inventaire vide : null (indisponible), pas un zéro", async () => {
    expect(await lireInventaire(prismaFactice([]).prisma as never)).toBeNull();
  });

  it("table absente ou panne : null, sans lever", async () => {
    const prisma = {
      seoUrlConnue: {
        groupBy: vi.fn().mockRejectedValue(Object.assign(new Error("x"), { code: "P2021" })),
        count: vi.fn(),
        aggregate: vi.fn(),
      },
    };
    expect(await lireInventaire(prisma as never)).toBeNull();
  });

  it("6 000 adresses : rien n'est tronqué (compte exact)", async () => {
    const v = await lireInventaire(
      prismaFactice([g("en", "redirection", "redirection", 6000)]).prisma as never,
    );
    expect(v!.total).toBe(6000);
  });

  it("date « mis à jour » inconnue : null", async () => {
    const v = await lireInventaire(
      prismaFactice([g("en", "redirection", null, 1)]).prisma as never,
    );
    expect(v!.majLe).toBeNull();
  });
});
