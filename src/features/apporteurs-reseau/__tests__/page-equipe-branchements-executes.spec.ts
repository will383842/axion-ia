// Lot 39, PR 5 — les appelants du retrait de page sont EXÉCUTÉS (pas lus comme du texte) :
// la prise d'effet de la résiliation et le classement hors réseau appellent bien le retrait, avec le bon motif.
import { beforeEach, describe, expect, it, vi } from "vitest";

const retirer = vi.hoisted(() => vi.fn(async () => ({ etat: "retiree" })));

vi.mock("../page-equipe-retrait", () => ({ retirerPageEquipeDeLApporteur: retirer }));
vi.mock("../envois", () => ({ envoyer: vi.fn(async () => "envoye") }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v }));
vi.mock("@/lib/prisma", () => {
  const prisma = {
    apporteurReseau: {
      findUnique: vi.fn(async (a: { select: Record<string, boolean> }) =>
        "noteInterne" in a.select
          ? { noteInterne: null }
          : "prenom" in a.select
            ? {
                id: "APP1",
                statut: "signe",
                prenom: "Claire",
                email: "c@example.fr",
                versionLien: 1,
                signatureApporteur: { version: "2.8" },
              }
            : { id: "APP1", statut: "refuse" },
      ),
      updateMany: vi.fn(async () => ({ count: 1 })),
      update: vi.fn(async () => ({})),
    },
    apporteurReseauRetrait: {
      findUnique: vi.fn(async () => null),
      create: vi.fn(async () => ({})),
    },
    presentationEntreprise: { findMany: vi.fn(async () => []), update: vi.fn() },
    presentationReservation: { findMany: vi.fn(async () => []), updateMany: vi.fn() },
    commissionApporteur: {
      findUnique: vi.fn(async () => null),
      findMany: vi.fn(async () => []),
      create: vi.fn(),
      deleteMany: vi.fn(),
      updateMany: vi.fn(),
    },
    activityLog: { create: vi.fn(async () => ({})) },
    apporteurAvenant: { findMany: vi.fn(async () => []) },
    apporteurResiliation: {
      findUnique: vi.fn(async () => null),
      create: vi.fn(async () => ({})),
      updateMany: vi.fn(async () => ({ count: 1 })),
    },
    $executeRaw: vi.fn(async () => 0),
    $transaction: async (cb: (tx: unknown) => unknown) => cb(prisma),
  };
  return { prisma };
});

import { executerResiliation } from "../resiliation";
import { retirerDuReseau } from "../retrait";

const MAINT = new Date("2026-10-05T10:00:00Z");

beforeEach(() => retirer.mockClear());

describe("branchements exécutés", () => {
  it("executerResiliation : retire la page avec le motif « fin_contrat » et la date d'effet", async () => {
    const effet = new Date("2026-11-04T10:00:00Z");
    const r = await executerResiliation("APP1", effet, MAINT);
    expect(r.ok).toBe(true);
    expect(retirer).toHaveBeenCalledTimes(1);
    expect(retirer).toHaveBeenCalledWith("APP1", "fin_contrat", {
      dateEffet: effet,
      maintenant: MAINT,
    });
  });

  it("retirerDuReseau : retire la page avec le motif « retrait_reseau » une fois le classement fait", async () => {
    const r = await retirerDuReseau("APP1", "ADM1", "Dossier abandonné par la personne");
    expect(r.ok).toBe(true);
    expect(retirer).toHaveBeenCalledWith("APP1", "retrait_reseau");
  });

  it("retirerDuReseau refusé : la page n'est pas retirée", async () => {
    const r = await retirerDuReseau("APP1", "ADM1", "x");
    expect(r.ok).toBe(false);
    expect(retirer).not.toHaveBeenCalled();
  });

  it("une erreur du retrait ne défait ni la résiliation ni le classement", async () => {
    retirer.mockRejectedValue(new Error("boum") as never);
    expect((await executerResiliation("APP1", MAINT, MAINT)).ok).toBe(true);
    expect((await retirerDuReseau("APP1", "ADM1", "Dossier abandonné par la personne")).ok).toBe(
      true,
    );
    retirer.mockResolvedValue({ etat: "retiree" } as never);
  });
});
