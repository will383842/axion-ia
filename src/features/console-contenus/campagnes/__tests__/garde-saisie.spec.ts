// @vitest-environment node
/** Secours de la saisie dans le navigateur : un seul témoin, quel que soit le nombre de campagnes. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const temoins = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    set: (nom: string, valeur: string) => void temoins.set(nom, valeur),
    get: (nom: string) => (temoins.has(nom) ? { value: temoins.get(nom) } : undefined),
  }),
}));
vi.mock("@/lib/redis", () => ({ redis: {} }));

import { garderSaisieNavigateur, lireSaisieNavigateur } from "../garde-saisie";

beforeEach(() => temoins.clear());

describe("saisie gardée dans le navigateur", () => {
  it("six campagnes refusées : un seul témoin, rendu à la seule dernière", async () => {
    for (let i = 1; i <= 6; i += 1) await garderSaisieNavigateur("u1", `c${i}`, `titres ${i}`);
    // Un témoin par campagne finirait par dépasser la taille d'en-têtes acceptée par le serveur.
    expect(temoins.size).toBe(1);
    expect(await lireSaisieNavigateur("u1", "c6")).toBe("titres 6");
    expect(await lireSaisieNavigateur("u1", "c5")).toBeUndefined();
    expect(await lireSaisieNavigateur("u2", "c6")).toBeUndefined();
  });
});
