// Lot L3A (risque de salariat) : alerte INTERNE « réalisation en attente ».
// Une commission dont la facture est payée à 100 % depuis PLUS de soixante jours, et dont la
// prestation n'est pas marquée réalisée, est signalée à Williams — une fois par commission.
// Aucun e-mail n'est adressé à l'apporteur.
import { beforeEach, describe, expect, it, vi } from "vitest";

interface Ligne {
  id: string;
  factureId: string;
  apporteurId: string;
  statut: string;
  parrainage: boolean;
  activite: string;
  prestationRealiseeAt: Date | null;
}

interface Alerte {
  gabarit: string;
  destinataire: string;
  payload: Record<string, unknown>;
  jobId: string;
}

const etat = vi.hoisted(() => ({
  lignes: [] as Ligne[],
  factures: {} as Record<string, Date | null>,
  alertes: [] as Alerte[],
  jobIds: new Set<string>(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    commissionApporteur: {
      findMany: vi.fn(async (a: { where: { prestationRealiseeAt: null } }) =>
        a.where.prestationRealiseeAt === null
          ? etat.lignes.filter((l) => l.prestationRealiseeAt === null)
          : [],
      ),
    },
    factureFormation: {
      findMany: vi.fn(async (a: { where: { id?: { in: string[] } } }) => {
        const ids = a.where.id?.in ?? [];
        return ids.map((id) => ({ id, devisId: null, paidAt: etat.factures[id] ?? null }));
      }),
    },
  },
}));

vi.mock("@/server/queue/queues", () => ({
  enqueueEmail: vi.fn(
    async (
      gabarit: string,
      destinataire: string,
      _langue: string,
      payload: Record<string, unknown>,
      opts: { jobId: string },
    ) => {
      etat.alertes.push({ gabarit, destinataire, payload, jobId: opts.jobId });
      etat.jobIds.add(opts.jobId);
      return { enqueued: true };
    },
  ),
}));

vi.mock("@/lib/destinataires-internes", () => ({
  destinataireAlertesInternes: () => "will@interne",
}));

vi.mock("../commissions", () => ({
  dejaEnvoye: async (jobId: string) => etat.jobIds.has(jobId),
}));

vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));

import { alerterRealisationsEnAttente } from "../alerte-realisation";

const MAINT = new Date("2026-11-29T09:00:00.000Z");
const ilYA = (jours: number) => new Date(MAINT.getTime() - jours * 86_400_000);

const ligne = (surcharge: Partial<Ligne> = {}): Ligne => ({
  id: "c1",
  factureId: "F1",
  apporteurId: "APP1",
  statut: "due",
  parrainage: false,
  activite: "formation",
  prestationRealiseeAt: null,
  ...surcharge,
});

beforeEach(() => {
  etat.alertes = [];
  etat.jobIds = new Set<string>();
  etat.lignes = [];
  etat.factures = {};
});

describe("alerte interne « réalisation en attente »", () => {
  it("payée depuis 59 jours : rien (le délai n'est pas atteint)", async () => {
    etat.lignes = [ligne()];
    etat.factures = { F1: ilYA(59) };
    expect(await alerterRealisationsEnAttente(MAINT)).toBe(0);
    expect(etat.alertes).toEqual([]);
  });

  it("payée depuis 60 jours : une alerte interne, une fois par commission", async () => {
    etat.lignes = [ligne()];
    etat.factures = { F1: ilYA(60) };
    expect(await alerterRealisationsEnAttente(MAINT)).toBe(1);
    expect(etat.alertes).toHaveLength(1);
    expect(etat.alertes[0]).toMatchObject({
      gabarit: "qualiopi-alerte-interne",
      destinataire: "will@interne",
      jobId: "apporteur-realisation-en-attente-c1",
      payload: { code: "apporteur_realisation_en_attente", rubrique: "apporteurs" },
    });
  });

  it("deuxième passage : pas de seconde alerte", async () => {
    etat.lignes = [ligne()];
    etat.factures = { F1: ilYA(60) };
    expect(await alerterRealisationsEnAttente(MAINT)).toBe(1);
    expect(await alerterRealisationsEnAttente(MAINT)).toBe(0);
    expect(etat.alertes).toHaveLength(1);
  });

  it("aucune alerte n'est adressée à l'apporteur : aucun gabarit « apporteur-* »", async () => {
    etat.lignes = [ligne()];
    etat.factures = { F1: ilYA(90) };
    await alerterRealisationsEnAttente(MAINT);
    expect(etat.alertes.every((a) => a.gabarit === "qualiopi-alerte-interne")).toBe(true);
    expect(etat.alertes.some((a) => a.gabarit.startsWith("apporteur-"))).toBe(false);
    expect(etat.alertes.every((a) => a.destinataire === "will@interne")).toBe(true);
  });
});
