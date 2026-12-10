import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { ecarterModification, validerModification } from "../decider";

function monde(motif = "modif_prete", status = "publie") {
  const ligne = {
    id: "c1",
    memberId: "m1",
    nature: "chef",
    origineDemande: "modification_page",
    etat: "terminee",
    motif,
    constats: {
      demande: "d1",
      nature: "mot",
      sections: ["presentation"],
      propositions: ["p1", "p0", "x1"],
    },
  };
  const db = {
    teamPageAmelioration: {
      findUnique: vi.fn(async () => ligne),
      updateMany: vi.fn(async () => ({ count: 1 })),
    },
    teamMember: {
      findUnique: vi.fn(async () => ({
        slug: "camille",
        status,
        apporteurReseauId: "d1",
        erasureRequestedAt: null,
      })),
    },
    teamMemberTexte: {
      findMany: vi.fn(async () => [
        { id: "p1", section: "presentation", creeLe: new Date("2026-12-02") },
        { id: "p0", section: "presentation", creeLe: new Date("2026-12-01") },
        { id: "x1", section: "chemin_ia", creeLe: new Date("2026-12-02") },
      ]),
      updateMany: vi.fn(async () => ({ count: 1 })),
    },
    teamMemberEvent: { create: vi.fn(async () => ({})) },
  };
  const retenir = vi.fn(async () => ({ memberId: "m1", slug: "camille", publiee: true }));
  return { db, retenir };
}

describe("validerModification (lot 7)", () => {
  it("le clic retient la proposition la plus récente des seules sections visées", async () => {
    const { db, retenir } = monde();
    const r = await validerModification("c1", "admin1", { db: db as never, retenir });
    expect(r).toMatchObject({ ok: true, slug: "camille", sections: ["presentation"] });
    expect(retenir).toHaveBeenCalledTimes(1);
    expect(retenir).toHaveBeenCalledWith("p1", "admin1");
  });

  it("un double clic ne décide qu'une fois", async () => {
    const { db, retenir } = monde();
    db.teamPageAmelioration.updateMany.mockResolvedValueOnce({ count: 0 });
    const r = await validerModification("c1", "admin1", { db: db as never, retenir });
    expect(r).toEqual({ ok: false, motif: "deja_decidee" });
    expect(retenir).not.toHaveBeenCalled();
  });

  it("déjà décidée ou écartée : rien n'est publié", async () => {
    for (const motif of ["modif_publiee", "modif_ecartee", "modif_bloquee_examen_refuse"]) {
      const { db, retenir } = monde(motif);
      expect(await validerModification("c1", "a", { db: db as never, retenir })).toEqual({
        ok: false,
        motif: "deja_decidee",
      });
      expect(retenir).not.toHaveBeenCalled();
    }
  });

  it("une page qui n'est plus en ligne ne reçoit rien", async () => {
    const { db, retenir } = monde("modif_prete", "retire");
    expect(await validerModification("c1", "a", { db: db as never, retenir })).toEqual({
      ok: false,
      motif: "pas_en_ligne",
    });
    expect(retenir).not.toHaveBeenCalled();
  });

  it("écarter ne change rien en ligne : aucune proposition retenue", async () => {
    const { db } = monde();
    const r = await ecarterModification("c1", "admin1", { db: db as never });
    expect(r.ok).toBe(true);
    expect(db.teamMemberTexte.updateMany).toHaveBeenCalled();
    const statuts = db.teamMemberTexte.updateMany.mock.calls.map(
      (c: unknown[]) => (c[0] as { data: { statut: string } }).data.statut,
    );
    expect(new Set(statuts)).toEqual(new Set(["ecartee"]));
  });
});
