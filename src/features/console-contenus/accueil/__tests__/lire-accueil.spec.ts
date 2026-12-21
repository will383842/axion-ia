import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  compterARelire: vi.fn(),
  compterMenu: vi.fn(),
  lireCalendrier: vi.fn(),
  campagnes: vi.fn(),
  bloques: vi.fn(),
  config: vi.fn(),
}));

vi.mock("../../contrat-serveur", () => ({
  compterARelire: m.compterARelire,
  compterMenu: m.compterMenu,
  lireCalendrier: m.lireCalendrier,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    coverageCampaign: { findMany: m.campagnes },
    reviewQueue: { count: m.bloques },
  },
}));
vi.mock("@/server/content-gen/config-store", () => ({ readContentGenConfigDirect: m.config }));

import { lireAccueil } from "../lire-accueil";

// Lundi 21/12/2026 à midi (Paris) : la semaine va du 21 au 27.
const MAINTENANT = new Date("2026-12-21T11:00:00.000Z");

beforeEach(() => {
  vi.resetAllMocks();
  m.compterARelire.mockResolvedValue(4);
  m.compterMenu.mockResolvedValue({ aRelire: 4, campagnesEnCours: 2 });
  m.campagnes.mockResolvedValue([
    { id: "c1", name: "A", publishedCount: 1, totalTargetCount: 2, endDate: null },
  ]);
  m.bloques.mockResolvedValue(1);
  m.config.mockImplementation(async (cle: string) =>
    cle === "kill_switch" ? { active: true } : { minScoreThreshold: 80 },
  );
  m.lireCalendrier.mockResolvedValue([
    {
      jour: "2026-12-21",
      elements: [
        { cle: "a-1", titre: "T", famille: "guide", etat: "publie" },
        { cle: "s-2", titre: "U", famille: "guide", etat: "prevu" },
      ],
    },
  ]);
});

describe("lireAccueil", () => {
  it("chemin nominal : chiffres du menu, semaine lundi → dimanche, seuil du réglage", async () => {
    const d = await lireAccueil(MAINTENANT);
    expect(m.lireCalendrier).toHaveBeenCalledWith("2026-12-21", "2026-12-27");
    expect(d.aRelire).toBe(4);
    expect(d.campagnesEnCours).toBe(2);
    expect(d.publiesSemaine).toBe(1);
    expect(d.bloques).toBe(1);
    expect(d.enPause).toBe(true);
    expect(m.bloques).toHaveBeenCalledWith({
      where: { status: "pending", job: { qualityScore: { lt: 80 } } },
    });
  });

  it("panne de base : la lecture lève, rien n'est présenté comme « à jour »", async () => {
    m.compterARelire.mockRejectedValue(new Error("base indisponible"));
    await expect(lireAccueil(MAINTENANT)).rejects.toThrow("base indisponible");
  });

  it("panne du calendrier : la lecture lève aussi", async () => {
    m.lireCalendrier.mockRejectedValue(new Error("calendrier"));
    await expect(lireAccueil(MAINTENANT)).rejects.toThrow("calendrier");
  });
});
