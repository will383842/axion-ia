/** Lot 8 : qu'est-ce qu'une fiche d'essai, selon la fiche d'où l'on écrit. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const b = vi.hoisted(() => ({
  trainer: { findUnique: vi.fn() },
  clientTestInterne: { findUnique: vi.fn() },
  enrollment: { findMany: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({ prisma: b }));

import { ficheDEssai } from "../fiche-d-essai";

const lire = (entiteType: string, clientId: string | null = null) =>
  ficheDEssai({ entiteType, entiteId: "f1", clientId });

beforeEach(() => vi.resetAllMocks());

describe("fiche d'essai", () => {
  it("stagiaire : seulement s'il n'est inscrit qu'à des essais", async () => {
    const essai = { estTestInterne: true, session: { estTestInterne: true } };
    const reelle = { estTestInterne: false, session: { estTestInterne: false } };
    b.enrollment.findMany.mockResolvedValue([essai]);
    expect(await lire("Trainee")).toBe(true);
    b.enrollment.findMany.mockResolvedValue([essai, reelle]);
    expect(await lire("Trainee")).toBe(false);
    b.enrollment.findMany.mockResolvedValue([]);
    expect(await lire("Trainee")).toBe(false);
  });

  it("formateur : son drapeau", async () => {
    b.trainer.findUnique.mockResolvedValue({ estTestInterne: true });
    expect(await lire("Trainer")).toBe(true);
    b.trainer.findUnique.mockResolvedValue({ estTestInterne: false });
    expect(await lire("Trainer")).toBe(false);
  });

  it.each(["CalendlyEvent", "Client", "ClientContact"])("%s : par sa fiche client", async (t) => {
    b.clientTestInterne.findUnique.mockResolvedValue({ clientId: "c1" });
    expect(await lire(t, "c1")).toBe(true);
    expect(await lire(t)).toBe(false);
  });

  it("apporteur : aucun drapeau d'essai, aucune lecture", async () => {
    expect(await lire("ApporteurReseau")).toBe(false);
    expect(b.clientTestInterne.findUnique).not.toHaveBeenCalled();
  });

  it("lecture impossible : lève, l'appelant refuse", async () => {
    b.enrollment.findMany.mockRejectedValue(new Error("base"));
    await expect(lire("Trainee")).rejects.toThrow("base");
  });
});
