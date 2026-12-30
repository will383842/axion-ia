/**
 * @vitest-environment node
 * Export art. 15 de l'apporteur : SES seules lignes du journal d'appel ; nom du client et personne jointe masqués.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const h = vi.hoisted(() => ({ journal: vi.fn(), fiche: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurListe: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    apporteurListeInterlocuteur: {
      findMany: async () => [],
      updateMany: async () => ({ count: 0 }),
    },
    apporteurTransmission: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    presentationContact: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    crmReseauCandidatSynchro: {
      findUnique: async () => null,
      updateMany: async () => ({ count: 0 }),
    },
    submission: { findMany: async () => [] },
    apporteurReseauSiret: { findUnique: async () => null },
    crmReseauSynchro: { findUnique: async () => null },
    apporteurReseau: { findUnique: h.fiche },
    apporteurBlocageDeclaration: { findMany: async () => [] },
    apporteurIndisponibilite: { findMany: async () => [] },
    apporteurChangementEmail: { findMany: async () => [] },
    presentationCoordonnees: { findMany: async () => [] },
    presentationComplement: {
      findMany: async () => [],
      updateMany: async () => ({ count: 0 }),
    },
    presentationEntreprise: { findMany: async () => [] },
    pieceApporteur: { findMany: async () => [] },
    commissionApporteur: { findMany: async () => [] },
    challengePrime: { findMany: async () => [] },
    challengeDecisionJournee: { findMany: async () => [] },
    apporteurReseauOpposition: { findUnique: async () => null },
    apporteurAvenant: { findMany: async () => [] },
    teamPageAvenant: { findMany: async () => [] },
    apporteurPageProvisoireAccord: { findUnique: async () => null },
    challengeAnnonce: { findMany: async () => [] },
    challengeAcceptation: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    teamMember: { findMany: async () => [] },
    teamMemberPhoto: { findMany: async () => [] },
    apporteurRetour: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    apporteurVerification: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    apporteurMessageRecu: { findMany: async () => [] },
    apporteurAppel: { findMany: async () => [] },
    apporteurConnexion: { findMany: async () => [] },
    teamPageBrouillon: { findUnique: async () => null },
    teamPageRefus: { findUnique: async () => null },
    teamMemberDemandeAppel: { findMany: h.journal },
  },
}));
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: string | null) => (v ? v.replace(/^enc:/, "") : null),
}));
vi.mock("@/lib/chiffrer-parole", () => ({
  dechiffrerParoleOuNull: (v: string | null) => (v ? v.replace(/^enc:/, "") : null),
}));
vi.mock("@/lib/security/email-hash", () => ({ hashEmailForLookup: () => "empreinte" }));

import { exporterReseauApporteurPour } from "../rgpd-reseau-apporteur";

beforeEach(() => {
  vi.clearAllMocks();
  h.fiche.mockResolvedValue({
    id: "a1",
    prenom: "A",
    nom: "B",
    email: "enc:a@exemple.invalid",
    telephone: null,
    iban: null,
    noteInterne: null,
    siren: null,
    denomination: null,
    adresse: null,
    statut: "actif",
    regimeTva: null,
    signeParApporteurAt: null,
    signeParSocieteAt: null,
  });
});

describe("export apporteur : journal des déclarations d'appel", () => {
  it("ne lit que SES lignes, sans nom de client ni personne jointe", async () => {
    h.journal.mockResolvedValue([
      {
        nature: "contact",
        faitAt: new Date("2026-12-18T09:00:00Z"),
        declareAt: new Date("2026-12-18T09:05:00Z"),
        moyen: "telephone",
        suite: "devis",
        motifSansSuite: null,
        note: "enc:ma note",
        personneJointe: "enc:Mme Durand",
      },
    ]);
    const r = await exporterReseauApporteurPour("a@exemple.invalid");
    const arg = h.journal.mock.calls[0]![0];
    expect(arg.where).toEqual({ apporteurId: "a1", saisiPar: null });
    const select = JSON.stringify(arg.select);
    for (const interdit of ["saisiPar", "controle", "demandeId", "personneJointe"]) {
      expect(select).not.toContain(interdit);
    }
    const ligne = r.apporteur!.appelsDeclares![0]!;
    expect(ligne).toMatchObject({
      nature: "contact",
      moyen: "telephone",
      suite: "devis",
      note: "ma note",
      client: "[masqué]",
      personneJointe: "[masquée]",
    });
    expect(JSON.stringify(r)).not.toContain("Durand");
  });

  it("table ou colonne pas encore migrée : liste vide", async () => {
    h.journal.mockRejectedValueOnce(Object.assign(new Error("x"), { code: "P2022" }));
    const r = await exporterReseauApporteurPour("a@exemple.invalid");
    expect(r.apporteur!.appelsDeclares).toEqual([]);
  });

  it("R4 : une panne sans code de migration remonte (l'export ne rend jamais une liste vide en silence)", async () => {
    h.journal.mockRejectedValueOnce(new Error("connexion perdue"));
    await expect(exporterReseauApporteurPour("a@exemple.invalid")).rejects.toThrow(
      "connexion perdue",
    );
  });
});
