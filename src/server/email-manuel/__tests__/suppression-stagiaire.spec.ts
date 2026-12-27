// @vitest-environment node
//
// Demandes de suppression des stagiaires : type ou état inconnu et lecture impossible.
import { beforeEach, describe, expect, it, vi } from "vitest";

const lire = vi.hoisted(() => vi.fn());
vi.mock("@/lib/prisma", () => ({ prisma: { rgpdDemande: { findMany: lire } } }));

import { suppressionDemandee } from "../suppression-stagiaire";

// Accolades : une fonction rendue par `beforeEach` serait rappelée après le test.
beforeEach(() => {
  lire.mockReset();
});

describe("demande de suppression d'un stagiaire", () => {
  it.each([
    ["suppression", "demandee", true],
    ["suppression", "traitee", true],
    ["suppression", "refusee", false],
    ["export", "demandee", false],
    ["export", "traitee", false],
    ["export", "refusee", false],
    ["type_inconnu", "refusee", true],
    ["suppression", "etat_inconnu", true],
    ["export", "etat_inconnu", true],
  ])("%s / %s : bloque = %s", async (type, statut, attendu) => {
    lire.mockResolvedValue([{ type, statut }]);
    expect(await suppressionDemandee(["t1"])).toBe(attendu);
  });

  it("aucun stagiaire : rien n'est lu", async () => {
    expect(await suppressionDemandee([])).toBe(false);
    expect(lire).not.toHaveBeenCalled();
  });

  it("lecture impossible : lève, l'appelant refuse", async () => {
    lire.mockRejectedValue(new Error("base indisponible"));
    await expect(suppressionDemandee(["t1"])).rejects.toThrow("base indisponible");
  });
});
