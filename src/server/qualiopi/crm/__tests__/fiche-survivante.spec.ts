/** Identifiants ramenés à la fiche survivante ; une chaîne incohérente est refusée, jamais devinée. */
import { describe, it, expect, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { avecFichesSurvivantes, chargerFichesSurvivantes } from "../fiche-survivante";

type Fusion = { absorbeId: string; absorbantId: string };

function base(fusions: Fusion[]) {
  const findMany = vi.fn(async (q: { where: { absorbeId: { in: string[] }; defaiteLe: null } }) =>
    fusions.filter((f) => q.where.absorbeId.in.includes(f.absorbeId)),
  );
  return {
    findMany,
    db: { clientFusion: { findMany } } as unknown as Parameters<typeof chargerFichesSurvivantes>[1],
  };
}

describe("chargerFichesSurvivantes", () => {
  it("suit la chaîne jusqu'à la fiche qui reste, et ignore les fusions défaites", async () => {
    const { db, findMany } = base([
      { absorbeId: "a", absorbantId: "b" },
      { absorbeId: "b", absorbantId: "c" },
    ]);
    const r = await chargerFichesSurvivantes(["a", "c", null, "z"], db);
    if (!r.ok) throw new Error("refus inattendu");
    expect(["a", "c", "z"].map(r.de)).toEqual(["c", "c", "z"]);
    expect(findMany.mock.calls[0]![0].where.defaiteLe).toBeNull();
  });

  it.each<[string, Fusion[]]>([
    [
      "boucle",
      [
        { absorbeId: "a", absorbantId: "b" },
        { absorbeId: "b", absorbantId: "a" },
      ],
    ],
    [
      "deux fiches absorbantes",
      [
        { absorbeId: "a", absorbantId: "b" },
        { absorbeId: "a", absorbantId: "c" },
      ],
    ],
    [
      "chaîne sans fin",
      Array.from({ length: 40 }, (_, i) => ({
        absorbeId: i === 0 ? "a" : `f${i}`,
        absorbantId: `f${i + 1}`,
      })),
    ],
  ])("%s → refus motivé", async (_nom, fusions) => {
    const r = await chargerFichesSurvivantes(["a"], base(fusions).db);
    expect(!r.ok && r.motif).toContain("fusions");
  });
});

describe("avecFichesSurvivantes", () => {
  it("intra : la session telle quelle, sans lecture", async () => {
    const { db, findMany } = base([{ absorbeId: "a", absorbantId: "b" }]);
    const session = { interEntreprises: false, clientId: "a", enrollments: [{ clientId: "a" }] };
    const r = await avecFichesSurvivantes(session, db);
    expect(r.ok && r.session).toBe(session);
    expect(findMany).not.toHaveBeenCalled();
  });
});
