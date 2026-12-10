// Lot 7 : une ligne `chef` d'origine « modification_page » suit son propre parcours : la fiche en ligne n'est jamais touchée.
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
const executerModification = vi.hoisted(() => vi.fn(async () => "prete"));
vi.mock("../../modification/executer", () => ({ executerModification }));

import { executerChef, type DepsChef } from "../executer";

describe("executerChef : demande de modification (lot 7)", () => {
  it("délègue au parcours de modification, sans toucher au statut de la fiche", async () => {
    const db = {
      teamPageAmelioration: {
        findUnique: vi.fn(async () => ({
          id: "c1",
          memberId: "m1",
          nature: "chef",
          etat: "en_attente",
          constats: {},
          creeLe: new Date(),
          origineDemande: "modification_page",
        })),
        updateMany: vi.fn(),
      },
      teamMember: { updateMany: vi.fn(), findUnique: vi.fn() },
    };
    const interrupteurActif = vi.fn(async () => false);
    const r = await executerChef("c1", { db, interrupteurActif } as unknown as DepsChef);
    expect(r).toBe("prete");
    expect(executerModification).toHaveBeenCalledWith("c1");
    expect(interrupteurActif).not.toHaveBeenCalled();
    expect(db.teamMember.updateMany).not.toHaveBeenCalled();
  });
});
