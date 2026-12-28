// « Présenter un contact » : réglage éteint ou espace actuel, rien ne s'affiche et rien n'est lu.
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ cooptation: true, v10: true, lien: vi.fn(async () => null) }));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-cooptation", () => ({
  challengesCooptationActifs: () => m.cooptation,
}));
vi.mock("@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10", () => ({
  espaceV10Pour: () => m.v10,
}));
vi.mock("@/features/apporteurs-reseau/presentation-lien", () => ({
  lienPresentation: m.lien,
  listerContactsPresentes: async () => [],
}));
vi.mock("@/features/apporteurs-reseau/supports/rendu/carte-presentation", () => ({
  fabriquerCartePresentation: async () => null,
}));
vi.mock("../lecture-gains-presentation", () => ({ lireGainsPresentation: async () => null }));

import { SectionPresenterUnContact } from "../SectionPresenterUnContact";

const rendre = () => SectionPresenterUnContact({ id: "a-1", base: "/base" });

describe("section « Présenter un contact »", () => {
  beforeEach(() => {
    m.cooptation = true;
    m.v10 = true;
    m.lien.mockClear();
  });
  it("allumée, nouvel espace : montrée", async () => {
    expect(await rendre()).not.toBeNull();
    expect(m.lien).toHaveBeenCalledWith("a-1");
  });
  it.each([
    ["réglage éteint", false, true],
    ["espace actuel", true, false],
  ])("%s : rien, sans aucune lecture", async (_cas, cooptation, v10) => {
    m.cooptation = cooptation;
    m.v10 = v10;
    expect(await rendre()).toBeNull();
    expect(m.lien).not.toHaveBeenCalled();
  });
});
