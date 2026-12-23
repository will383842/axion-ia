import { describe, expect, it } from "vitest";
import { lirePlansDuSite } from "../plans-du-site";

const prisma = (lignes: Record<string, unknown>) => ({
  contentGenConfig: {
    findUnique: (async ({ where }: { where: { key: string } }) =>
      where.key in lignes ? { value: lignes[where.key] } : null) as never,
  },
});

describe("lirePlansDuSite", () => {
  it("rien d'écrit : null (jamais un zéro)", async () => {
    expect(await lirePlansDuSite(prisma({}))).toBeNull();
  });

  it("remplissage, palier et constats par plan, les plus remplis d'abord", async () => {
    const vue = await lirePlansDuSite(
      prisma({
        "seo:plans-du-site": {
          leJour: "2026-12-23",
          plans: {
            "/a.xml": { releves: [{ jour: "2026-12-23", part: 0.1 }], palierAlerte: "ok" },
            "/b.xml": { releves: [{ jour: "2026-12-23", part: 0.65 }], palierAlerte: "attention" },
          },
        },
        "seo:plans-du-site-index": {
          leJour: "2026-12-23",
          plans: ["/a.xml", "/b.xml"],
          constats: [{ chemin: "/a.xml", libelle: "date dans le futur" }],
        },
      }),
    );
    expect(vue?.leJour).toBe("2026-12-23");
    expect(vue?.lignes.map((l) => [l.chemin, l.part, l.palier])).toEqual([
      ["/b.xml", 0.65, "attention"],
      ["/a.xml", 0.1, "ok"],
    ]);
    expect(vue?.lignes[1]?.constats).toEqual(["date dans le futur"]);
  });

  it("le palier affiché vient de la mesure du jour, pas de la mémoire d'alerte", async () => {
    const vue = await lirePlansDuSite(
      prisma({
        "seo:plans-du-site": {
          plans: {
            // alerte jamais partie (canal en échec) : la mémoire reste « ok »
            "/plein.xml": { releves: [{ jour: "2026-12-23", part: 0.9 }], palierAlerte: "ok" },
            "/sans-releve.xml": { releves: [], palierAlerte: "urgent" },
          },
        },
      }),
    );
    expect(vue?.lignes.map((l) => [l.chemin, l.palier])).toEqual([
      ["/plein.xml", "urgent"],
      ["/sans-releve.xml", "ok"],
    ]);
  });

  it("base en panne : null", async () => {
    const p = {
      contentGenConfig: {
        findUnique: (async () => {
          throw new Error("panne");
        }) as never,
      },
    };
    expect(await lirePlansDuSite(p)).toBeNull();
  });
});
