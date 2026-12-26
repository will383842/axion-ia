/** Un seul écran de réglages quand la console V10 est allumée ; éteinte, les deux écrans d'avant. */
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/auth/garde-page", () => ({
  gardePage: async () => ({ autorise: true, role: "admin" }),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  },
}));
vi.mock("@/features/apporteurs-reseau/console/reglages-lecture", () => ({
  lireReglages: async () => ({
    interrupteurs: [],
    espaceV10: { allume: false, nombrePilotes: 0 },
    rythmeVirementGroupe: "Chaque jour ouvré",
  }),
}));

import Page from "./page";

const rendre = () => Page({ params: Promise.resolve({ adminPrefix: "console" }) });

afterEach(() => {
  delete process.env["APPORTEUR_CONSOLE_V10_ENABLED"];
});

describe("écran « Réglages »", () => {
  it("console V10 allumée : renvoie vers l'écran unique", async () => {
    process.env["APPORTEUR_CONSOLE_V10_ENABLED"] = "true";
    await expect(rendre()).rejects.toThrow("NEXT_REDIRECT /fr/console/apporteurs/interrupteurs");
  });
  it("éteinte : la page d'avant est rendue", async () => {
    await expect(rendre()).resolves.toBeTruthy();
  });
});
