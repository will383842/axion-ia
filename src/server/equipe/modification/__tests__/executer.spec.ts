import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { executerModification, type DepsModification } from "../executer";

function monde(
  o: { status?: string; verdict?: string; majeur?: boolean; retenues?: string[] } = {},
) {
  const textes = new Map<string, { id: string; section: string; texte: string; statut: string }>();
  textes.set("p1", { id: "p1", section: "presentation", texte: "nouveau", statut: "proposition" });
  textes.set("x1", { id: "x1", section: "chemin_ia", texte: "autre", statut: "proposition" });
  const ligne = {
    id: "c1",
    memberId: "m1",
    nature: "chef",
    etat: "en_attente",
    creeLe: new Date(),
    constats: { demande: "d1", nature: "mot", sections: ["presentation"] },
  };
  const db = {
    teamPageAmelioration: {
      findUnique: vi.fn(async () => ({ ...ligne })),
      updateMany: vi.fn(async () => ({ count: 1 })),
      update: vi.fn(async () => ({})),
    },
    teamMember: {
      findUnique: vi.fn(async () => ({ status: o.status ?? "publie", erasureRequestedAt: null })),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
    teamMemberTexte: {
      findFirst: vi.fn(async ({ where }: { where: { id: string; memberId: string } }) =>
        where.id === "d1" && where.memberId === "m1"
          ? { texte: "texte secret de la demande" }
          : null,
      ),
      findMany: vi.fn(async ({ where }: { where: { id: { in: string[] } } }) =>
        where.id.in.flatMap((i) => (textes.has(i) ? [textes.get(i)!] : [])),
      ),
      updateMany: vi.fn(
        async ({ where, data }: { where: { id: { in: string[] } }; data: { statut: string } }) => {
          for (const i of where.id.in) if (textes.has(i)) textes.get(i)!.statut = data.statut;
          return { count: where.id.in.length };
        },
      ),
    },
    teamPageExamen: {
      create: vi.fn(async () => ({ id: "e1" })),
      findUnique: vi.fn(async () => ({
        etat: "termine",
        verdict: o.verdict ?? "prete",
        raisons: o.majeur ? [{ section: "presentation", code: "x", gravite: "majeur" }] : [],
        propositions: ["x1"],
      })),
    },
    teamMemberEvent: { create: vi.fn(async () => ({})) },
  };
  const deps: DepsModification = {
    db: db as never,
    interrupteurActif: async () => true,
    examenActif: async () => true,
    coutOk: async () => true,
    reprendre: vi.fn(async () => ({
      propositions: ["p1"],
      retenues: o.retenues ?? ["presentation"],
      plafond: null,
    })),
    examiner: vi.fn(async () => ({})),
    alerterPrete: vi.fn(async () => "envoye"),
    alerterBloquee: vi.fn(async () => "envoye"),
  };
  return { db, deps, textes };
}

describe("executerModification (lot 7)", () => {
  it("interrupteur éteint : aucun appel au modèle, aucune écriture sur les textes", async () => {
    const { db, deps } = monde();
    deps.interrupteurActif = async () => false;
    expect(await executerModification("c1", deps)).toBe("eteinte");
    expect(deps.reprendre).not.toHaveBeenCalled();
    expect(db.teamMemberTexte.updateMany).not.toHaveBeenCalled();
  });

  it("modification prête : la fiche reste EN LIGNE (jamais modifiée), propositions conservées, Will alerté", async () => {
    const { db, deps, textes } = monde();
    expect(await executerModification("c1", deps)).toBe("prete");
    expect(db.teamMember.update).not.toHaveBeenCalled();
    expect(db.teamMember.updateMany).not.toHaveBeenCalled();
    expect(textes.get("p1")!.statut).toBe("proposition");
    expect(deps.alerterPrete).toHaveBeenCalledWith("m1");
    const fin = (
      db.teamPageAmelioration.update.mock.calls.at(-1) as unknown as [
        { data: { motif: string; constats: { propositions: string[] } } },
      ]
    )[0].data;
    expect(fin.motif).toBe("modif_prete");
    expect(fin.constats.propositions).toEqual(["p1"]);
  });

  it("n'appelle que les sections visées, et seulement avec la demande relue par SA fiche", async () => {
    const { db, deps } = monde();
    await executerModification("c1", deps);
    expect(deps.reprendre).toHaveBeenCalledWith(
      expect.objectContaining({ memberId: "m1", sections: ["presentation"], nature: "mot" }),
    );
    expect(db.teamMemberTexte.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "d1", memberId: "m1", section: "demande_modification" },
      }),
    );
  });

  it("une proposition de l'examen sur une section NON visée est écartée", async () => {
    const { deps, textes } = monde();
    await executerModification("c1", deps);
    expect(textes.get("x1")!.statut).toBe("ecartee");
  });

  it("l'examen examine les propositions par-dessus les textes en ligne", async () => {
    const { deps } = monde();
    await executerModification("c1", deps);
    expect(deps.examiner).toHaveBeenCalledWith({
      memberId: "m1",
      examenId: "e1",
      propositions: { presentation: "nouveau" },
    });
  });

  it("une demande refusée par l'examen ne remplace rien : propositions écartées, Will alerté", async () => {
    for (const e of [{ verdict: "a_refaire" }, { verdict: "bloquee" }, { majeur: true }]) {
      const { db, deps, textes } = monde(e);
      expect(await executerModification("c1", deps)).toBe("non_prete");
      expect(textes.get("p1")!.statut).toBe("ecartee");
      expect(db.teamMember.update).not.toHaveBeenCalled();
      expect(deps.alerterPrete).not.toHaveBeenCalled();
      expect(deps.alerterBloquee).toHaveBeenCalledTimes(1);
    }
  });

  it("aucune section retenue : rien n'est proposé, Will alerté, pas d'examen", async () => {
    const { db, deps } = monde({ retenues: [] });
    expect(await executerModification("c1", deps)).toBe("non_prete");
    expect(db.teamPageExamen.create).not.toHaveBeenCalled();
    expect(deps.alerterBloquee).toHaveBeenCalled();
  });

  it("page plus en ligne : rien n'est appelé", async () => {
    const { deps } = monde({ status: "retire" });
    expect(await executerModification("c1", deps)).toBe("non_prete");
    expect(deps.reprendre).not.toHaveBeenCalled();
  });

  it("rejouer la tâche ne refait rien (ligne déjà prise)", async () => {
    const { db, deps } = monde();
    db.teamPageAmelioration.updateMany.mockResolvedValueOnce({ count: 0 });
    expect(await executerModification("c1", deps)).toBe("ignoree");
    expect(deps.reprendre).not.toHaveBeenCalled();
  });

  it("le texte de la demande n'apparaît dans aucune trace (événements, constats, alertes)", async () => {
    const { db, deps } = monde({ verdict: "a_refaire" });
    await executerModification("c1", deps);
    const traces = JSON.stringify([
      db.teamMemberEvent.create.mock.calls,
      db.teamPageAmelioration.update.mock.calls,
      (deps.alerterBloquee as ReturnType<typeof vi.fn>).mock.calls,
    ]);
    expect(traces).not.toContain("texte secret");
  });

  it("n'importe jamais publier.ts", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync("src/server/equipe/modification/executer.ts", "utf8");
    expect(src).not.toMatch(/from "[^"]*publier"/);
    expect(src).not.toContain("publierFicheEquipe");
  });
});
