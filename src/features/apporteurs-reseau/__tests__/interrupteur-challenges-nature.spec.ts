// Lot 5-G1 : allumer le réglage ne suffit pas tant que le circuit de paiement ignore les lots.
import { afterEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ acces: 0 }));
vi.mock("@/lib/prisma", () => ({
  prisma: new Proxy({}, { get: () => void (h.acces += 1) }),
}));

import { choisirLot, marquerLotCommande, refuserLot } from "../challenge-recompenses";
import {
  CIRCUIT_DE_PAIEMENT_DES_LOTS_PRET,
  challengesNatureActifs,
} from "../interrupteur-challenges-nature";

afterEach(() => void vi.unstubAllEnvs());

describe("réglage à « true », circuit pas prêt", () => {
  it("reste éteint et ne touche pas à la base", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_NATURE_ENABLED", "true");
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
    expect(CIRCUIT_DE_PAIEMENT_DES_LOTS_PRET).toBe(false);
    expect(challengesNatureActifs()).toBe(false);
    const eteint = { ok: false, code: "eteint" };
    expect(await choisirLot({ primeId: "P1", apporteurId: "A", index: 0 })).toEqual(eteint);
    expect(
      await marquerLotCommande("L1", "adm", {
        fournisseur: "M",
        commandeLe: "2027-03-10",
        montantTtcCents: 1,
      }),
    ).toEqual(eteint);
    expect(await refuserLot("L1", "adm", "motif")).toEqual(eteint);
    expect(h.acces).toBe(0);
  });
});
