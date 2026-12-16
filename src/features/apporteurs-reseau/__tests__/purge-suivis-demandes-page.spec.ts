// Les notes de suivi (texte libre, 280 caractères) sont effacées explicitement : la table n'a aucune clé étrangère.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ updateMany: vi.fn(), findMany: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: { teamMemberSuivi: { updateMany: (...a: unknown[]) => h.updateMany(...a) } },
}));
vi.mock("server-only", () => ({}));

import { neutraliserNotesSuivi } from "../resiliation";

beforeEach(() => vi.clearAllMocks());

describe("fin de contrat : neutraliserNotesSuivi", () => {
  it("efface les notes de CET apporteur seulement, garde le geste", async () => {
    await neutraliserNotesSuivi("a1");
    expect(h.updateMany).toHaveBeenCalledWith({
      where: { apporteurId: "a1", note: { not: null } },
      data: { note: null },
    });
  });
  it("table absente ou panne : jamais d'exception", async () => {
    h.updateMany.mockRejectedValue(Object.assign(new Error("x"), { code: "P2021" }));
    await expect(neutraliserNotesSuivi("a1")).resolves.toBeUndefined();
  });
});
