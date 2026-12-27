// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ session: vi.fn(), upsert: vi.fn(), journal: vi.fn() }));
vi.mock("@/server/actions/knowledge/_guards", () => ({ requireAdminRead: h.session }));
vi.mock("@/server/journal/journaliser", () => ({ journaliser: h.journal }));
vi.mock("@/server/qualiopi/journal/contexte-requete", () => ({ contexteRequeteQualiopi: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/prisma", () => {
  const tx = { setting: { findUnique: async () => null, upsert: h.upsert } };
  return { prisma: { $transaction: (f: (t: typeof tx) => Promise<unknown>) => f(tx) } };
});

import { changerOuverturePagesAction } from "../ouverture-auto";

beforeEach(() => vi.clearAllMocks());

describe("changerOuverturePagesAction", () => {
  it("non connecté : refus, rien d'écrit", async () => {
    h.session.mockRejectedValue(new Error("unauthorized"));
    expect((await changerOuverturePagesAction("arret")).ok).toBe(false);
    expect(h.upsert).not.toHaveBeenCalled();
    expect(h.journal).not.toHaveBeenCalled();
  });

  it.each(["admin", "editor", "reader"])("rôle %s : refus", async (role) => {
    h.session.mockResolvedValue({ userId: "u", role });
    expect((await changerOuverturePagesAction("marche")).ok).toBe(false);
    expect(h.upsert).not.toHaveBeenCalled();
  });

  it.each(["arret", "marche"])("super administrateur, %s : trace puis réglage", async (mode) => {
    h.session.mockResolvedValue({ userId: "u", role: "super_admin" });
    expect((await changerOuverturePagesAction(mode)).ok).toBe(true);
    expect(h.upsert.mock.calls[0]![0]).toMatchObject({
      where: { key: "apporteurs_pages.ouverture_auto" },
      update: { value: { mode } },
    });
    expect(h.journal).toHaveBeenCalledTimes(1);
  });

  it("journal en échec : refus, réglage non écrit", async () => {
    h.session.mockResolvedValue({ userId: "u", role: "super_admin" });
    h.journal.mockRejectedValueOnce(new Error("journal"));
    expect((await changerOuverturePagesAction("arret")).ok).toBe(false);
    expect(h.upsert).not.toHaveBeenCalled();
  });

  it("mode inconnu : refus", async () => {
    h.session.mockResolvedValue({ userId: "u", role: "super_admin" });
    expect((await changerOuverturePagesAction("essai")).ok).toBe(false);
    expect(h.upsert).not.toHaveBeenCalled();
  });
});
