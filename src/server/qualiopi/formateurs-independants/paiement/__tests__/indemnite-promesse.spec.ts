// @vitest-environment node

/**
 * Lot L8-5 — l'e-mail retenu qui ANNONCE l'indemnité ne s'approuve qu'une fois la
 * ligne écrite, ou traitée à la main par un administrateur.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ mission: vi.fn(), ligne: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    missionFormateur: { findUnique: (...a: unknown[]) => h.mission(...a) },
    trainerFeeLine: { findFirst: (...a: unknown[]) => h.ligne(...a) },
  },
}));

import { MOTIF_INDEMNITE_A_LA_MAIN, refusPromesseIndemnite } from "../garde-promesse-indemnite";

const M = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const T = "22222222-2222-4222-8222-222222222222";
const S = "33333333-3333-4333-8333-333333333333";

const email = (etape: number, gabarit = "formateur-formation-annulee") => ({
  template: gabarit,
  jobId: `${gabarit}-${M}`,
  payload: { prenom: "Marie", etape, valeurs: { intitulé: "IA", date: "4 novembre 2026" } },
});
beforeEach(() => {
  vi.clearAllMocks();
  h.mission.mockResolvedValue({
    trainerId: T,
    sessionId: S,
    lettreBlocageMotif: "A_DECIDER",
  });
  h.ligne.mockResolvedValue(null);
});

describe("refusPromesseIndemnite", () => {
  it("étapes 4 et 5 de F30 et F31 : refusées sans ligne d'indemnité, admises avec", async () => {
    for (const g of ["formateur-formation-annulee", "formateur-mission-retiree"]) {
      for (const etape of [4, 5]) {
        h.ligne.mockResolvedValueOnce(null);
        expect(await refusPromesseIndemnite(email(etape, g))).toMatch(/indemnité/);
        h.ligne.mockResolvedValueOnce({ id: "l-1" });
        expect(await refusPromesseIndemnite(email(etape, g))).toBeNull();
      }
    }
    expect(h.ligne.mock.calls[0]![0].where).toEqual({
      trainerId: T,
      sessionId: S,
      objet: "indemnite_annulation",
      statut: { not: "annule" },
    });
  });

  it("autres gabarits et autres étapes : jamais concernés", async () => {
    expect(await refusPromesseIndemnite(email(2))).toBeNull();
    expect(await refusPromesseIndemnite(email(3))).toBeNull();
    expect(await refusPromesseIndemnite(email(4, "formateur-vigilance"))).toBeNull();
    expect(h.mission).not.toHaveBeenCalled();
  });

  it("dans le doute, refusé : clé illisible, mission absente, base muette", async () => {
    expect(await refusPromesseIndemnite({ ...email(4), jobId: null })).not.toBeNull();
    h.mission.mockResolvedValueOnce(null);
    expect(await refusPromesseIndemnite(email(4))).not.toBeNull();
    h.mission.mockRejectedValueOnce(new Error("base"));
    expect(await refusPromesseIndemnite(email(4))).not.toBeNull();
  });
});

describe("refusPromesseIndemnite — traitée à la main", () => {
  it("aucune ligne, mais la décision est prise : approbation admise", async () => {
    h.mission.mockResolvedValue({
      trainerId: T,
      sessionId: S,
      lettreBlocageMotif: MOTIF_INDEMNITE_A_LA_MAIN,
    });
    expect(await refusPromesseIndemnite(email(4))).toBeNull();
  });
});
