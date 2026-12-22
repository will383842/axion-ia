import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  auth: vi.fn<() => Promise<unknown>>(),
  updateMany: vi.fn(async (..._a: unknown[]) => ({ count: 1 })),
  redirect: vi.fn((u: string) => {
    throw new Error(`REDIRECT:${u}`);
  }),
}));

vi.mock("@/auth", () => ({ auth: () => m.auth() }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn(async () => ({ allowed: true, count: 1 })),
}));
vi.mock("@/lib/prisma", () => ({ prisma: { seoOpportunite: { updateMany: m.updateMany } } }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: m.redirect }));

import {
  ecarterCorrectionIndexation,
  validerCorrectionIndexation,
} from "../pilotage-corrections-indexation";

const session = (role: string) =>
  m.auth.mockResolvedValue({ user: { id: "u1", email: "a@b.c", role } });
const form = () => {
  const f = new FormData();
  f.set("correctionId", "abc");
  return f;
};

describe("actions de décision des corrections d'indexation", () => {
  beforeEach(() => vi.clearAllMocks());

  it.each(["reader", "editor"])("rôle %s refusé : aucune écriture", async (role) => {
    session(role);
    await expect(validerCorrectionIndexation(form())).rejects.toThrow(/forbidden/);
    await expect(ecarterCorrectionIndexation(form())).rejects.toThrow(/forbidden/);
    expect(m.updateMany).not.toHaveBeenCalled();
  });

  it("sans session : refusé", async () => {
    m.auth.mockResolvedValue(null);
    await expect(validerCorrectionIndexation(form())).rejects.toThrow("unauthorized");
    expect(m.updateMany).not.toHaveBeenCalled();
  });

  it("admin : Valider ne change QUE l'état, d'une ligne « m » encore ouverte", async () => {
    session("admin");
    await expect(validerCorrectionIndexation(form())).rejects.toThrow(
      /REDIRECT:.*onglet=equipe&resultat=correction_validee/,
    );
    expect(m.updateMany).toHaveBeenCalledWith({
      where: { id: "abc", detecteur: "m", etat: "ouverte" },
      data: { etat: "traitee" },
    });
  });

  it("super_admin : Écarter", async () => {
    session("super_admin");
    await expect(ecarterCorrectionIndexation(form())).rejects.toThrow(
      /resultat=correction_ecartee/,
    );
    expect(m.updateMany.mock.calls[0]![0]).toMatchObject({ data: { etat: "ecartee" } });
  });

  it("ligne introuvable ou déjà tranchée : « introuvable », jamais une erreur", async () => {
    session("admin");
    m.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(validerCorrectionIndexation(form())).rejects.toThrow(/correction_introuvable/);
  });

  it("identifiant absent : aucune écriture", async () => {
    session("admin");
    await expect(validerCorrectionIndexation(new FormData())).rejects.toThrow(
      /correction_introuvable/,
    );
    expect(m.updateMany).not.toHaveBeenCalled();
  });
});
