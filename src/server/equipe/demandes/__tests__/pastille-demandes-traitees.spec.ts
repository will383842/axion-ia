/** Une demande close, ou déjà appelée par la personne, n'est plus comptée ; une panne peut être dite. */
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { compterPastilleDemandes } from "../console";

const MAINTENANT = new Date("2026-12-16T12:00:00Z");

describe("compterPastilleDemandes", () => {
  it("ne lit que les demandes en cours, sans rappel ni appel", async () => {
    const findMany = vi.fn(async () => []);
    await compterPastilleDemandes(MAINTENANT, { teamMemberDemande: { findMany } } as never);
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { rappelAxionAt: null, rappelPersonneAt: null, issue: "en_cours" },
      }),
    );
  });

  it("panne : zéro pour le menu, erreur pour qui doit dire « indisponible »", async () => {
    const db = {
      teamMemberDemande: {
        findMany: async () => {
          throw new Error("base muette");
        },
      },
    } as never;
    await expect(compterPastilleDemandes(MAINTENANT, db)).resolves.toBe(0);
    await expect(compterPastilleDemandes(MAINTENANT, db, { propagerPanne: true })).rejects.toThrow(
      "base muette",
    );
  });
});
