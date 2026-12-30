// Le bloc « Appel » lit la date « Rappeler le » et la raison de « Rien » : sans elles, corriger une ligne les perd.
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { lireBlocAppel } from "../bloc-appel";

describe("lireBlocAppel", () => {
  it("rend la date de rappel et la raison de chaque ligne", async () => {
    const suiteAt = new Date("2027-01-12T12:00:00Z");
    const colonnes: Record<string, unknown> = {
      id: "l1",
      auteur: "societe",
      suiteAt,
      motifSansSuite: "pas_budget",
    };
    const db = {
      teamMemberDemande: { findUnique: async () => ({ regime: null, siret: null }) },
      teamMemberDemandeAppel: {
        // Comme la base : seules les colonnes demandées reviennent.
        findMany: async ({ select }: { select: Record<string, boolean> }) => [
          Object.fromEntries(
            Object.keys(select)
              .filter((k) => k in colonnes)
              .map((k) => [k, colonnes[k]]),
          ),
        ],
      },
    };
    const bloc = await lireBlocAppel("d1", db as never);
    expect(bloc?.lignes[0]).toMatchObject({ suiteAt, motifSansSuite: "pas_budget" });
  });
});
