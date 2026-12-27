/** État du programme : l'avenant n'est « prêt » que si sa version est reconnue ET si on peut le signer. */
import { afterEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ version: true, actif: true }));

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/features/apporteurs-reseau/contrat-primes", () => ({
  contratCouvreLesPrimes: (v: string) => h.version && v === "2.13",
}));
vi.mock("@/features/apporteurs-reseau/console/interrupteurs-lecture", () => ({
  lireVariables: () => [{ nom: "APPORTEURS_CONTRAT_2_13", actif: h.actif }],
}));
vi.mock("@/features/apporteurs-reseau/surveillance-passages", async (original) => ({
  ...(await original<object>()),
  lireDernierPassage: async () => null,
}));
vi.mock("@/server/seo-pilotage/interrupteurs/releve", () => ({
  chargerInterrupteurs: async () => ({ worker: { connu: false, raison: "absent" }, lignes: [] }),
}));

import { lireEtatProgramme } from "@/features/apporteurs-reseau/challenge-etat-programme";

const avenant = async () =>
  (await lireEtatProgramme()).conditions.find((c) => c.cle === "avenant")?.etat;

afterEach(() => {
  h.version = true;
  h.actif = true;
});

describe("condition « avenant »", () => {
  it("version reconnue et réglage allumé : prêt", async () => {
    expect(await avenant()).toBe("ok");
  });
  it("réglage éteint, ou version inconnue : manque", async () => {
    h.actif = false;
    expect(await avenant()).toBe("manque");
    h.actif = true;
    h.version = false;
    expect(await avenant()).toBe("manque");
  });
});
