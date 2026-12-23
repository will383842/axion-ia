import { describe, expect, it, vi } from "vitest";

// AU29 : la trace d'un appel non retenu qui ne s'écrit pas est signalée, sans défaire le geste.
// Données fictives uniquement.

const d = vi.hoisted(() => ({
  panne: new Error("journal indisponible"),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    commissionApporteur: {
      findMany: vi.fn(async () => [{ id: "c1", statut: "due", autofactureNumero: null }]),
      updateMany: vi.fn(async () => ({ count: 1 })),
    },
    activityLog: { create: vi.fn().mockRejectedValue(d.panne) },
  },
}));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));
vi.mock("../examen-commission", () => ({
  examenDisponible: vi.fn(async () => true),
  etatExamenPresentations: vi.fn(async () => ({ nonRetenues: new Set(["P1"]) })),
}));
vi.mock("../manquement", () => ({ libelleAvoirNeutre: () => "", retenir: vi.fn() }));
vi.mock("../alerte-interne", () => ({ alerteInterne: vi.fn() }));
vi.mock("../commissions", () => ({ dejaEnvoye: vi.fn() }));

import { appliquerAppelNonRetenu } from "../appel-non-retenu";
import { signalerErreurReseau } from "../signaler";

describe("AU29 : trace non écrite", () => {
  it("la commission est annulée quand même, et l'échec de la trace est signalé", async () => {
    expect(await appliquerAppelNonRetenu("P1")).toMatchObject({ applique: true, annulees: 1 });
    expect(signalerErreurReseau).toHaveBeenCalledWith(
      "appel non retenu : trace non écrite",
      d.panne,
    );
  });
});
