/**
 * @vitest-environment node
 * Bornes d'un virement en attente d'examen : 15e jour ou échéance normale du virement, une seule alerte.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  detail: vi.fn(),
  alerte: vi.fn(),
  dejaEnvoye: vi.fn(),
  premiere: vi.fn(),
  commissions: vi.fn(),
  demande: vi.fn(),
  creer: vi.fn(),
  prime: vi.fn(),
  challenge: vi.fn(),
  fiches: vi.fn(),
  avenants: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMemberDemandeAppel: { findFirst: m.premiere },
    commissionApporteur: { findMany: m.commissions },
    teamMemberDemande: { findUnique: m.demande },
    teamMemberEvent: { create: m.creer },
    challengePrime: { findUnique: m.prime },
    challengeApporteur: { findUnique: m.challenge },
    apporteurReseau: { findMany: m.fiches },
    apporteurAvenant: { findMany: m.avenants },
    factureFormation: { findMany: async () => [] },
  },
}));
vi.mock("../examen-commission", async (orig) => ({
  ...(await orig<typeof import("../examen-commission")>()),
  detailExamenPresentations: m.detail,
}));
vi.mock("../alerte-interne", () => ({ alerteInterne: m.alerte }));
vi.mock("../commissions", () => ({ dejaEnvoye: m.dejaEnvoye }));
vi.mock("../paiement-integral", () => ({
  paiementsIntegrauxParFacture: async () => new Map(),
  lirePaiementsIntegrauxParFacture: async () => new Map(),
}));

import { passerBornesVersementsEnExamen } from "../versements-en-examen";

const OUVERT = new Date("2026-12-01T09:00:00Z");

function monde(emission: Date) {
  m.premiere.mockResolvedValue({ id: "l1" });
  m.detail.mockResolvedValue({
    enExamen: new Set(["p1"]),
    demandeDe: new Map([["p1", "d1"]]),
    ouvertLe: new Map([["p1", OUVERT]]),
  });
  m.commissions.mockImplementation(async (a: { where: { statut?: string } }) =>
    a.where.statut === "due"
      ? [{ presentationId: "p1", autofactureNumero: "AF-1" }]
      : [
          {
            autofactureNumero: "AF-1",
            activite: "implementation",
            factureId: null,
            autofactureEmiseAt: emission,
            majAt: emission,
          },
        ],
  );
  m.demande.mockResolvedValue({ memberId: "m1" });
}

beforeEach(() => {
  for (const f of Object.values(m)) f.mockReset();
  m.alerte.mockResolvedValue(true);
  m.dejaEnvoye.mockResolvedValue(false);
  m.creer.mockResolvedValue({});
  m.fiches.mockResolvedValue([]);
  m.avenants.mockResolvedValue([]);
});

describe("bornes d'un virement en attente d'examen", () => {
  it("avant les deux bornes : rien ne bouge, aucune alerte", async () => {
    monde(new Date("2026-11-25T09:00:00Z")); // échéance 25/12 ; 15e jour : 16/12
    const r = await passerBornesVersementsEnExamen(new Date("2026-12-15T10:00:00Z"));
    expect(r).toMatchObject({ liberees: 0, alertes: 0 });
    expect(m.alerte).not.toHaveBeenCalled();
    expect(m.creer).not.toHaveBeenCalled();
  });

  it("15e jour atteint (échéance plus loin) : libéré, une alerte, une trace", async () => {
    monde(new Date("2026-11-25T09:00:00Z"));
    const r = await passerBornesVersementsEnExamen(new Date("2026-12-16T10:00:00Z"));
    expect(r).toMatchObject({ liberees: 1, alertes: 1 });
    expect(m.alerte).toHaveBeenCalledTimes(1);
    expect(m.alerte.mock.calls[0]![0].jobId).toBe("examen-virement-libere-d1");
    expect(m.creer.mock.calls[0]![0].data).toMatchObject({
      action: "demande.examen_virement_libere",
      details: { demandeId: "d1", presentationId: "p1" },
    });
  });

  it("échéance normale du virement atteinte avant le 15e jour : libéré", async () => {
    monde(new Date("2026-11-10T09:00:00Z")); // échéance 10/12 ; 15e jour : 16/12
    const avant = await passerBornesVersementsEnExamen(new Date("2026-12-09T10:00:00Z"));
    expect(avant.liberees).toBe(0);
    const r = await passerBornesVersementsEnExamen(new Date("2026-12-10T10:00:00Z"));
    expect(r).toMatchObject({ liberees: 1, alertes: 1 });
  });

  it("prime sur la même pièce : sa date promise n'écourte pas l'examen de la commission", async () => {
    monde(new Date("2026-12-02T09:00:00Z")); // échéance 01/01 ; 15e jour : 16/12
    const lire = m.commissions.getMockImplementation()!;
    m.commissions.mockImplementation(async (a: { where: { statut?: string } }) => [
      ...(await lire(a)),
      ...(a.where.statut === "due"
        ? []
        : [
            {
              autofactureNumero: "AF-1",
              activite: "prime_challenge",
              factureId: "prime-1",
              autofactureEmiseAt: new Date("2026-12-02T09:00:00Z"),
              majAt: new Date("2026-12-02T09:00:00Z"),
            },
          ]),
    ]);
    m.prime.mockResolvedValue({
      id: "prime-1",
      challengeId: "c1",
      preuves: [{ journees: 1, payeeIntegralementLe: "2026-11-01" }],
    });
    m.challenge.mockResolvedValue({
      reglement: "Versée au plus tard 30 jours après le paiement intégral de la première Journée.",
      seuil: 1,
    });
    const r = await passerBornesVersementsEnExamen(new Date("2026-12-03T10:00:00Z"));
    expect(r).toEqual({ liberees: 0, alertes: 0, echecs: [] });
  });

  it("contrat 2.13 : la prime de la même pièce n'écourte pas non plus l'examen", async () => {
    monde(new Date("2027-01-25T09:00:00Z"));
    m.detail.mockResolvedValue({
      enExamen: new Set(["p1"]),
      demandeDe: new Map([["p1", "d1"]]),
      ouvertLe: new Map([["p1", new Date("2027-01-25T09:00:00Z")]]),
    });
    m.fiches.mockResolvedValue([
      {
        id: "a1",
        signatureApporteur: { version: "2.13" },
      },
    ]);
    const commission = {
      apporteurId: "a1",
      presentationId: "p1",
      autofactureNumero: "AF-1",
      activite: "implementation",
      factureId: "f1",
      autofactureEmiseAt: new Date("2027-01-25T09:00:00Z"),
      majAt: new Date("2027-01-25T09:00:00Z"),
    };
    m.commissions.mockImplementation(async (a: { where: { statut?: string } }) =>
      a.where.statut === "due"
        ? [commission]
        : [commission, { ...commission, activite: "prime_challenge", factureId: "prime-1" }],
    );
    // Prime de décembre, dixième Journée payée le 01/01 : la pièce est due le 31/01.
    m.prime.mockResolvedValue({
      id: "prime-1",
      challengeId: "c1",
      preuves: [{ journees: 1, payeeIntegralementLe: "2027-01-01" }],
    });
    m.challenge.mockResolvedValue({
      reglement: "Versée au plus tard 30 jours après le paiement intégral de la première Journée.",
      seuil: 1,
    });
    // 31/01 : la date de la prime ; l'examen court jusqu'au 15e jour.
    const r = await passerBornesVersementsEnExamen(new Date("2027-02-01T10:00:00Z"));
    expect(r).toEqual({ liberees: 0, alertes: 0, echecs: [] });
    const apres = await passerBornesVersementsEnExamen(new Date("2027-02-09T10:00:00Z"));
    expect(apres).toMatchObject({ liberees: 1 });
  });

  it("examen clos avant (plus aucun examen en cours) : rien", async () => {
    monde(new Date("2026-11-10T09:00:00Z"));
    m.premiere.mockResolvedValue(null);
    const r = await passerBornesVersementsEnExamen(new Date("2026-12-20T10:00:00Z"));
    expect(r).toMatchObject({ liberees: 0, alertes: 0 });
    expect(m.alerte).not.toHaveBeenCalled();
    // Examen clos entre-temps : plus en examen pour la règle partagée.
    m.premiere.mockResolvedValue({ id: "l1" });
    m.detail.mockResolvedValue({ enExamen: new Set(), demandeDe: new Map(), ouvertLe: new Map() });
    const r2 = await passerBornesVersementsEnExamen(new Date("2026-12-20T10:00:00Z"));
    expect(r2.liberees).toBe(0);
    expect(m.alerte).not.toHaveBeenCalled();
  });

  it("alerte déjà partie à un passage précédent → pas de seconde alerte, la trace s'écrit", async () => {
    monde(new Date("2026-11-10T09:00:00Z"));
    m.alerte.mockResolvedValue(false);
    m.dejaEnvoye.mockResolvedValue(true);
    const r = await passerBornesVersementsEnExamen(new Date("2026-12-20T10:00:00Z"));
    expect(r).toMatchObject({ liberees: 1, alertes: 0 });
  });

  it("alerte en panne → ni trace ni libération, le passage suivant recommence", async () => {
    monde(new Date("2026-11-10T09:00:00Z"));
    m.alerte.mockResolvedValue(false);
    m.dejaEnvoye.mockResolvedValue(false);
    const r = await passerBornesVersementsEnExamen(new Date("2026-12-20T10:00:00Z"));
    expect(r).toMatchObject({ liberees: 0, alertes: 0 });
    expect(m.creer).not.toHaveBeenCalled();
  });
});
