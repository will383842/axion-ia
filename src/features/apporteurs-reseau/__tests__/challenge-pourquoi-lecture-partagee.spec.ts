// Lot 5-E8 : une page qui explique plusieurs primes lit les ventes du réseau UNE fois.
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const lire = vi.hoisted(() => vi.fn(async (_c: unknown) => ({ lues: [], nonReconnues: [] })));
vi.mock("../challenge-simulation", async (original) => ({
  ...(await original<typeof import("../challenge-simulation")>()),
  lireVentesDuChallenge: lire,
}));

import { lectureDesVentesPartagee } from "../challenge-pourquoi";

describe("lecture des ventes partagée", () => {
  it("deux challenges de même règle : une seule lecture ; page suivante : relue", async () => {
    const c = (titre: string) => ({ titre, reglement: "Règlement d'essai." }) as never;
    const page = lectureDesVentesPartagee();
    await page(c("a"));
    await page(c("b"));
    expect(lire).toHaveBeenCalledTimes(1);
    await lectureDesVentesPartagee()(c("a"));
    expect(lire).toHaveBeenCalledTimes(2);
    // Un règlement qui écarte l'auto-achat demande une AUTRE lecture : jamais celle du premier.
    await page({
      titre: "c",
      reglement: "Une Journée commandée par vous ou votre entreprise ne compte pas.",
    } as never);
    expect(lire).toHaveBeenCalledTimes(3);
  });
});
