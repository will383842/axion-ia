/** @vitest-environment node */
// DS-18 : ce que l'écran lit de la photo. Une photo masquée par la console n'est plus une photo ; la remise de la
// précédente après un retrait de la console se reconnaît à l'ordre des dates, jamais à un texte.
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  fiche: vi.fn(),
  precedente: vi.fn(),
  histo: vi.fn(),
  ouvert: vi.fn(),
}));
vi.mock("@/server/equipe/interrupteurs", () => ({ photoAutoActive: m.ouvert }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMember: { findUnique: m.fiche },
    teamMemberPhoto: { findFirst: m.precedente },
  },
}));
vi.mock("@/server/equipe/photo-auto/circuit", () => ({ lireHistoriquePhotos: m.histo }));

import { lireVuePhoto } from "../lecture";

const FICHE = {
  id: "f1",
  status: "publie",
  photoUrl256: "/api/equipe/photo/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/256",
  photoKind: "reelle",
  photoEtat: "validee",
  photoEffaceeAt: null,
  erasureRequestedAt: null,
};
const T0 = new Date("2026-12-10T10:00:00Z");
const T1 = new Date("2026-12-10T11:00:00Z");

beforeEach(() => {
  vi.clearAllMocks();
  m.fiche.mockResolvedValue(FICHE);
  m.precedente.mockResolvedValue(null);
  m.histo.mockResolvedValue([]);
  m.ouvert.mockResolvedValue(true);
});

describe("lireVuePhoto", () => {
  it("photo réelle et validée : en place", async () => {
    expect((await lireVuePhoto("d", null)).aPhoto).toBe(true);
  });
  it("photo masquée par la console (photoEtat « aucune », adresse gardée) : pas de photo", async () => {
    m.fiche.mockResolvedValue({ ...FICHE, photoKind: "avatar", photoEtat: "aucune" });
    const v = await lireVuePhoto("d", null);
    expect(v.aPhoto).toBe(false);
    expect(v.etat).toBe("sans_photo");
  });
  it("retrait console + précédente remise (publiée après le retrait) : message dédié", async () => {
    m.histo.mockResolvedValue([
      {
        id: "y",
        etat: "retiree",
        retraitOrigine: "console",
        retireeAt: T1,
        publieeAt: T0,
        creeAt: T1,
      },
      {
        id: "x",
        etat: "publiee",
        retraitOrigine: null,
        retireeAt: null,
        publieeAt: T1,
        creeAt: T0,
      },
    ]);
    expect((await lireVuePhoto("d", null)).retireeParAxionRemise).toBe(true);
  });
  it("retrait console d'une photo « précédente » : la photo en place est plus ancienne, pas de message", async () => {
    m.histo.mockResolvedValue([
      {
        id: "p",
        etat: "retiree",
        retraitOrigine: "console",
        retireeAt: T1,
        publieeAt: null,
        creeAt: T1,
      },
      {
        id: "x",
        etat: "publiee",
        retraitOrigine: null,
        retireeAt: null,
        publieeAt: T0,
        creeAt: T0,
      },
    ]);
    expect((await lireVuePhoto("d", null)).retireeParAxionRemise).toBe(false);
  });
  it("sans fiche : rien, et pas de message", async () => {
    m.fiche.mockResolvedValue(null);
    const v = await lireVuePhoto("d", null);
    expect(v.aFiche).toBe(false);
    expect(v.retireeParAxionRemise).toBe(false);
  });
});

describe("changement de photo fermé (equipe.photo_auto éteint)", () => {
  it("le dit à l'écran et ne garde aucun état qui invite à réessayer", async () => {
    m.ouvert.mockResolvedValue(false);
    const v = await lireVuePhoto("d", "verification_indisponible");
    expect(v.changementOuvert).toBe(false);
    expect(v.etat).toBe("photo_en_place");
  });
});
