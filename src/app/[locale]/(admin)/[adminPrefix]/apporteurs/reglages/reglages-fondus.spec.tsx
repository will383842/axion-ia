/** Un seul écran de réglages quand la console V10 est allumée ; éteinte, les deux écrans d'avant. */
import { renderToStaticMarkup } from "react-dom/server";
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
  RYTHME_VIREMENT_GROUPE_PAR_DEFAUT: "Chaque jour ouvré",
  lireReglages: async () => ({
    interrupteurs: [],
    espaceV10: { allume: false, nombrePilotes: 0 },
    rythmeVirementGroupe: "Chaque jour ouvré",
  }),
}));
vi.mock("@/features/apporteurs-reseau/console/interrupteurs-lecture", () => ({
  lireInterrupteursConsole: async () => ({
    groupes: [],
    sousReglages: [],
    variables: [],
    nbAutorisesForcage: 0,
    nbPilotesV10: 0,
  }),
}));
vi.mock("@/server/actions/apporteurs/interrupteurs", () => ({
  basculerInterrupteurEquipeAction: async () => undefined,
}));
vi.mock("../interrupteurs/_v2/PanneauOuverturePages", () => ({
  PanneauOuverturePages: () => null,
}));

import InterrupteursPage, { generateMetadata } from "../interrupteurs/page";
import Page, { metadata } from "./page";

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

describe("écran unique « Interrupteurs »", () => {
  const html = async () =>
    renderToStaticMarkup(
      await InterrupteursPage({ params: Promise.resolve({ adminPrefix: "console" }) }),
    );

  it("console V10 allumée : titre « Réglages » et virement groupé, propre à « Réglages »", async () => {
    process.env["APPORTEUR_CONSOLE_V10_ENABLED"] = "true";
    const rendu = await html();
    expect(rendu).toContain("Réglages");
    expect(rendu).toContain("Virement groupé");
  });

  it("éteinte : titre d'avant, pas de bloc virement", async () => {
    const rendu = await html();
    expect(rendu).toContain("Interrupteurs du réseau");
    expect(rendu).not.toContain("Virement groupé");
  });

  it("titre d'onglet : celui de « Réglages » console V10 allumée, celui d'avant éteinte", () => {
    process.env["APPORTEUR_CONSOLE_V10_ENABLED"] = "true";
    expect(generateMetadata().title).toBe(metadata.title);
    delete process.env["APPORTEUR_CONSOLE_V10_ENABLED"];
    expect(generateMetadata().title).toBe("Interrupteurs du réseau | Axion-IA.com Admin");
  });
});
