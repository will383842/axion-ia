import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { teamMember, apporteurReseau } = vi.hoisted(() => ({
  teamMember: { findFirst: vi.fn() },
  apporteurReseau: { findUnique: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({ prisma: { teamMember, apporteurReseau } }));

import { lireReperesFiche } from "../collaborateurs";

const URL_AVANT = process.env["DATABASE_URL"];
beforeEach(() => {
  vi.clearAllMocks();
  process.env["DATABASE_URL"] = "postgresql://u:p@db.example:5432/x";
});
afterEach(() => {
  process.env["DATABASE_URL"] = URL_AVANT;
});

describe("lireReperesFiche", () => {
  it("base stub : null sans appeler Prisma", async () => {
    process.env["DATABASE_URL"] = "postgresql://stub:stub@stub.invalid:5432/stub";
    expect(await lireReperesFiche("camille")).toBeNull();
    expect(teamMember.findFirst).not.toHaveBeenCalled();
  });

  it("fiche absente : null", async () => {
    teamMember.findFirst.mockResolvedValue(null);
    expect(await lireReperesFiche("camille")).toBeNull();
  });

  it("dossier sans contresignature : anneeArrivee null", async () => {
    teamMember.findFirst.mockResolvedValue({ id: "m1", apporteurReseauId: "a1" });
    apporteurReseau.findUnique.mockResolvedValue({ signeParSocieteAt: null });
    expect(await lireReperesFiche("camille")).toEqual({
      memberId: "m1",
      anneeArrivee: null,
      arriveeMois: null,
    });
  });

  it("fiche sans dossier : aucune lecture du dossier", async () => {
    teamMember.findFirst.mockResolvedValue({ id: "m1", apporteurReseauId: null });
    expect(await lireReperesFiche("camille")).toEqual({
      memberId: "m1",
      anneeArrivee: null,
      arriveeMois: null,
    });
    expect(apporteurReseau.findUnique).not.toHaveBeenCalled();
  });

  it("contresignature : l'année, et seulement la date est lue", async () => {
    teamMember.findFirst.mockResolvedValue({ id: "m1", apporteurReseauId: "a1" });
    apporteurReseau.findUnique.mockResolvedValue({
      signeParSocieteAt: new Date("2026-03-10T12:00:00Z"),
    });
    expect(await lireReperesFiche("camille")).toEqual({
      memberId: "m1",
      anneeArrivee: 2026,
      arriveeMois: { iso: "2026-03", libelle: "mars 2026", annee: 2026 },
    });
    expect(apporteurReseau.findUnique).toHaveBeenCalledWith({
      where: { id: "a1" },
      select: { signeParSocieteAt: true },
    });
    expect(teamMember.findFirst).toHaveBeenCalledWith({
      where: { slug: "camille", status: "publie", erasureRequestedAt: null },
      select: { id: true, apporteurReseauId: true },
    });
  });

  it("P2021 : null", async () => {
    teamMember.findFirst.mockRejectedValue(Object.assign(new Error("x"), { code: "P2021" }));
    expect(await lireReperesFiche("camille")).toBeNull();
  });
});
