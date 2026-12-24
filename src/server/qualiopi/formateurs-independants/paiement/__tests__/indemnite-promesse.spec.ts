// @vitest-environment node

/**
 * Lot L8-5 — l'e-mail retenu qui ANNONCE l'indemnité ne s'approuve qu'une fois la
 * ligne écrite ; « aucune indemnité due » le refuse, envoie la variante sans
 * promesse et sort la mission de la liste.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  mission: vi.fn(),
  missionUpdateMany: vi.fn(),
  ligne: vi.fn(),
  outbox: vi.fn(),
  outboxUpdateMany: vi.fn(),
  envoyer: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    missionFormateur: {
      findUnique: (...a: unknown[]) => h.mission(...a),
      updateMany: (...a: unknown[]) => h.missionUpdateMany(...a),
    },
    trainerFeeLine: { findFirst: (...a: unknown[]) => h.ligne(...a) },
    emailOutbox: {
      findMany: (...a: unknown[]) => h.outbox(...a),
      updateMany: (...a: unknown[]) => h.outboxUpdateMany(...a),
    },
  },
}));
vi.mock("../../envois", () => ({ envoyer: (...a: unknown[]) => h.envoyer(...a) }));
vi.mock("../../moteur-mission", () => ({
  MOTIF_FERMEE_LETTRE_SIGNEE: "SIGNEE",
  MOTIF_INDEMNITE_A_DECIDER: "A_DECIDER",
  MOTIF_AUCUNE_INDEMNITE: "AUCUNE",
}));

import { declarerAucuneIndemnite } from "../aucune-indemnite";
import { refusPromesseIndemnite } from "../garde-promesse-indemnite";

const M = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const T = "22222222-2222-4222-8222-222222222222";
const S = "33333333-3333-4333-8333-333333333333";

const email = (etape: number, gabarit = "formateur-formation-annulee") => ({
  template: gabarit,
  jobId: `${gabarit}-${M}`,
  payload: { prenom: "Marie", etape, valeurs: { intitulé: "IA", date: "4 novembre 2026" } },
});
const garee = (etape: number, statut = "a_valider") => ({
  id: "o-1",
  statut,
  ...email(etape),
});

beforeEach(() => {
  vi.clearAllMocks();
  h.mission.mockResolvedValue({
    trainerId: T,
    sessionId: S,
    lettreBlocageMotif: "A_DECIDER",
    trainer: { email: "marie@example.test" },
  });
  h.ligne.mockResolvedValue(null);
  h.outbox.mockResolvedValue([garee(4)]);
  h.outboxUpdateMany.mockResolvedValue({ count: 1 });
  h.missionUpdateMany.mockResolvedValue({ count: 1 });
  h.envoyer.mockResolvedValue("envoye");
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

describe("declarerAucuneIndemnite", () => {
  const jouer = () => declarerAucuneIndemnite({ missionId: M, motif: "Force majeure" });

  it("refuse l'e-mail garé, sort la mission, envoie la variante sans promesse", async () => {
    expect(await jouer()).toEqual({ issue: "faite", envoi: "envoye" });
    expect(h.outboxUpdateMany.mock.calls[0]![0]).toMatchObject({
      where: { id: "o-1", statut: "a_valider" },
      data: { statut: "refuse", refuseMotif: "Aucune indemnité due : Force majeure" },
    });
    expect(h.missionUpdateMany.mock.calls[0]![0].data).toEqual({ lettreBlocageMotif: "AUCUNE" });
    expect(h.envoyer).toHaveBeenCalledWith({
      gabarit: "formateur-formation-annulee",
      destinataire: "marie@example.test",
      entityType: "Trainer",
      entityId: T,
      jobId: `formateur-formation-annulee-${M}-sans-indemnite`,
      payload: { ...email(4).payload, etape: 2 },
    });
  });

  it("sans lettre (étape 5) : étape 3", async () => {
    h.outbox.mockResolvedValue([garee(5)]);
    await jouer();
    expect(h.envoyer.mock.calls[0]![0].payload.etape).toBe(3);
  });

  it("aucun e-mail retenu (lettre signée, report) : mission sortie, rien n'est envoyé", async () => {
    h.outbox.mockResolvedValue([]);
    expect(await jouer()).toEqual({ issue: "faite", envoi: "aucun" });
    expect(h.missionUpdateMany).toHaveBeenCalled();
    expect(h.envoyer).not.toHaveBeenCalled();
  });

  it("indemnité déjà écrite, promesse déjà approuvée, mission hors liste : rien ne bouge", async () => {
    h.ligne.mockResolvedValueOnce({ id: "l-1" });
    expect((await jouer()).issue).toBe("deja_ecrite");
    h.outbox.mockResolvedValueOnce([garee(4, "envoye")]);
    expect((await jouer()).issue).toBe("promesse_partie");
    h.mission.mockResolvedValueOnce({ lettreBlocageMotif: null });
    expect((await jouer()).issue).toBe("refusee");
    expect(h.missionUpdateMany).not.toHaveBeenCalled();
    expect(h.outboxUpdateMany).not.toHaveBeenCalled();
    expect(h.envoyer).not.toHaveBeenCalled();
  });
});
