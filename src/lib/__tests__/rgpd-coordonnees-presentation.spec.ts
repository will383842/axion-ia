/**
 * Effacement RGPD d'une personne présentée par formulaire (2026-12-10) : la ligne des coordonnées séparées
 * (prénom, nom de famille, adresse) est ANONYMISÉE, jamais supprimée ; l'ancien `personneNom` est neutralisé comme avant.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  coordUpdateMany: vi.fn(),
  presUpdateMany: vi.fn(),
  presFindMany: vi.fn(),
  connUpdateMany: vi.fn(),
}));

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const apporteur = {
  id: ID,
  prenom: "enc:Claire",
  nom: "enc:Martin",
  email: "enc:c@e.fr",
  telephone: null,
  iban: null,
  noteInterne: null,
  signatureApporteur: null,
  signeParSocieteAt: null,
  signeParApporteurAt: null,
  contratCle: null,
  contratSigneCle: null,
  _count: { commissions: 0 },
};

// Dossier sans contrat : jugé sur Postgres (`effacement-et-copie-complets-postgres.spec.ts`).
vi.mock("@/lib/rgpd-apporteur-sans-contrat", () => ({
  viderIdentiteProfessionnelle: async () => {},
}));
// La trace durable est jugée sur Postgres (`tests/integration/emails-manuels/trace-durable.spec.ts`).
vi.mock("@/server/email-manuel/trace-effacement", () => ({
  preparerTrace: async () => [],
  preparerTraces: async () => [],
  ecrireTrace: async () => {},
  operationsTrace: () => [],
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurListe: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    apporteurListeInterlocuteur: {
      findMany: async () => [],
      updateMany: async () => ({ count: 0 }),
    },
    apporteurTransmission: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    presentationContact: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    submission: { findMany: async () => [] },
    apporteurCarteCode: { updateMany: async () => ({ count: 0 }) },
    teamMemberDemande: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    teamMemberDemandeAppel: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    apporteurReseauSiret: { findUnique: async () => null },
    teamPageBrouillon: { findUnique: async () => null },
    teamPageRefus: { findUnique: async () => null },
    challengePrime: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    challengeDecisionJournee: { updateMany: async () => ({ count: 0 }) },
    challengeAnnonce: { findMany: async () => [] },
    challengeMandatFacture: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    challengeAcceptation: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    teamMember: { findMany: async () => [] },
    teamMemberPhoto: { findMany: async () => [] },
    apporteurRetour: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    apporteurVerification: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    apporteurMessageRecu: { findMany: async () => [], deleteMany: async () => ({ count: 0 }) },
    apporteurAppel: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    apporteurBlocageDeclaration: { findMany: async () => [] },
    apporteurIndisponibilite: { findMany: async () => [] },
    siteSetting: { updateMany: async () => ({ count: 0 }), findUnique: async () => null },
    apporteurChangementEmail: { updateMany: async () => ({ count: 0 }) },
    declarationEnAttente: { updateMany: async () => ({ count: 0 }) },
    apporteurReseau: { findUnique: async () => apporteur, update: async () => ({}) },
    // Aucune `deleteMany` ici : supprimer la ligne ferait échouer le test.
    presentationCoordonnees: { updateMany: (...a: unknown[]) => h.coordUpdateMany(...a) },
    presentationComplement: {
      findMany: async () => [],
      updateMany: async () => ({ count: 0 }),
    },
    presentationEntreprise: {
      updateMany: (...a: unknown[]) => h.presUpdateMany(...a),
      findMany: (...a: unknown[]) => h.presFindMany(...a),
    },
    pieceApporteurContenu: { deleteMany: async () => ({ count: 0 }) },
    pieceApporteur: { updateMany: async () => ({ count: 0 }), findMany: async () => [] },
    commissionApporteur: { findMany: async () => [] },
    apporteurConnexion: {
      findMany: async () => [],
      updateMany: (...a: unknown[]) => h.connUpdateMany(...a),
    },
  },
}));
vi.mock("@/lib/security/email-hash", () => ({ hashEmailForLookup: () => "empreinte" }));
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: string | null) => (v ? v.replace(/^enc:/, "") : null),
}));
vi.mock("@/lib/r2-storage", () => ({ deleteFromR2: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/server/partners-sync/producteurs/client", () => ({
  chargeClientAvant: vi.fn(),
  emettreFaitClient: vi.fn(),
}));

import { eraseReseauApporteurForEmail } from "../rgpd-erase";

beforeEach(() => {
  vi.clearAllMocks();
  h.connUpdateMany.mockResolvedValue({ count: 0 });
  h.presUpdateMany.mockResolvedValue({ count: 2 });
  h.presFindMany.mockResolvedValue([{ id: "p1" }, { id: "p2" }]);
  h.coordUpdateMany.mockResolvedValue({ count: 2 });
});

describe("effacement : les coordonnées séparées d'une personne présentée", () => {
  it("ANONYMISE les lignes des présentations de la personne (colonnes vidées), sans jamais les supprimer", async () => {
    await eraseReseauApporteurForEmail("claire@exemple.fr");
    expect(h.coordUpdateMany).toHaveBeenCalledWith({
      where: { presentationId: { in: ["p1", "p2"] } },
      data: { personnePrenom: null, personneNomFamille: null, adresse: null },
    });
    // L'ancien nom, lui, est neutralisé comme avant.
    expect(h.presUpdateMany.mock.calls[0]![0].data).toMatchObject({
      personneNom: expect.any(String),
      codeReservation: null,
    });
  });

  it("colonne code_reservation absente (P2022) : l'anonymisation retombe sans elle", async () => {
    h.presUpdateMany.mockRejectedValueOnce(Object.assign(new Error("col"), { code: "P2022" }));
    await eraseReseauApporteurForEmail("claire@exemple.fr");
    expect(h.presUpdateMany).toHaveBeenCalledTimes(2);
    expect(h.presUpdateMany.mock.calls[1]![0].data).not.toHaveProperty("codeReservation");
  });

  it("les identifiants sont lus AVANT la neutralisation de l'empreinte d'e-mail", async () => {
    const ordre: string[] = [];
    h.presFindMany.mockImplementation(async () => {
      ordre.push("lecture");
      return [{ id: "p1" }];
    });
    h.presUpdateMany.mockImplementation(async () => {
      ordre.push("neutralisation");
      return { count: 1 };
    });
    await eraseReseauApporteurForEmail("claire@exemple.fr");
    expect(ordre.slice(0, 2)).toEqual(["lecture", "neutralisation"]);
  });

  it("table absente (P2021, migration pas encore passée) : l'effacement continue", async () => {
    h.coordUpdateMany.mockRejectedValue({ code: "P2021" });
    await expect(eraseReseauApporteurForEmail("claire@exemple.fr")).resolves.toBeDefined();
    expect(h.presUpdateMany).toHaveBeenCalled();
  });

  it("toute autre erreur remonte (jamais d'effacement partiel en silence)", async () => {
    h.coordUpdateMany.mockRejectedValue(new Error("base coupée"));
    await expect(eraseReseauApporteurForEmail("claire@exemple.fr")).rejects.toThrow("base coupée");
  });

  it("aucune présentation pour cette empreinte : aucune écriture sur la table neuve", async () => {
    h.presFindMany.mockResolvedValue([]);
    await eraseReseauApporteurForEmail("claire@exemple.fr");
    expect(h.coordUpdateMany).not.toHaveBeenCalled();
  });
});
