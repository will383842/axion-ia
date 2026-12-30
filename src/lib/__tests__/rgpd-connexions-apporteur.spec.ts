/**
 * Historique des connexions d'un apporteur (lot 7) : export art. 15 et demande d'effacement.
 * Ordre du propriétaire : RIEN ne se purge. L'effacement MET À L'ÉCART (colonnes vidées, ligne gardée).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  connUpdateMany: vi.fn(),
  connFindMany: vi.fn(),
  connDeleteMany: vi.fn(),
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
    crmReseauCandidatSynchro: {
      findUnique: async () => null,
      updateMany: async () => ({ count: 0 }),
    },
    submission: { findMany: async () => [] },
    apporteurCarteCode: { updateMany: async () => ({ count: 0 }) },
    teamMemberDemande: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    teamMemberDemandeAppel: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    apporteurReseauSiret: { findUnique: async () => null },
    crmReseauSynchro: { findUnique: async () => null },
    teamPageBrouillon: { findUnique: async () => null },
    teamPageRefus: { findUnique: async () => null },
    challengePrime: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    challengeDecisionJournee: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    apporteurReseauOpposition: { findUnique: async () => null },
    apporteurAvenant: { findMany: async () => [] },
    teamPageAvenant: { findMany: async () => [] },
    apporteurPageProvisoireAccord: { findUnique: async () => null },
    challengeAnnonce: { findMany: async () => [] },
    challengeMandatFacture: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    challengeAcceptation: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    teamMember: { findMany: async () => [] },
    teamMemberPhoto: { findMany: async () => [] },
    apporteurRetour: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    apporteurVerification: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    apporteurMessageRecu: { findMany: async () => [], deleteMany: async () => ({ count: 0 }) },
    apporteurAppel: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    declarationEnAttente: { updateMany: async () => ({ count: 0 }) },
    apporteurReseau: { findUnique: async () => apporteur, update: async () => ({}) },
    apporteurBlocageDeclaration: { findMany: async () => [] },
    apporteurIndisponibilite: { findMany: async () => [] },
    siteSetting: { updateMany: async () => ({ count: 0 }), findUnique: async () => null },
    apporteurChangementEmail: {
      findMany: async () => [],
      findFirst: async () => null,
      updateMany: async () => ({ count: 0 }),
    },
    presentationCoordonnees: {
      findMany: async () => [],
      updateMany: async () => ({ count: 0 }),
    },
    presentationComplement: {
      findMany: async () => [],
      updateMany: async () => ({ count: 0 }),
    },
    presentationEntreprise: { updateMany: async () => ({ count: 0 }), findMany: async () => [] },
    pieceApporteurContenu: { deleteMany: async () => ({ count: 0 }) },
    pieceApporteur: { updateMany: async () => ({ count: 0 }), findMany: async () => [] },
    commissionApporteur: { findMany: async () => [] },
    apporteurConnexion: {
      findMany: (...a: unknown[]) => h.connFindMany(...a),
      updateMany: (...a: unknown[]) => h.connUpdateMany(...a),
      deleteMany: (...a: unknown[]) => h.connDeleteMany(...a),
    },
  },
}));
vi.mock("@/lib/security/email-hash", () => ({ hashEmailForLookup: () => "empreinte" }));
vi.mock("@/lib/chiffrer-parole", () => ({ dechiffrerParoleOuNull: (v: string | null) => v }));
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
import { exporterReseauApporteurPour } from "../rgpd-reseau-apporteur";

beforeEach(() => {
  vi.clearAllMocks();
  h.connUpdateMany.mockResolvedValue({ count: 3 });
  h.connFindMany.mockResolvedValue([]);
});

describe("effacement : l'historique de connexions est mis à l'écart, jamais supprimé", () => {
  it("vide les colonnes descriptives et pose allegee_at, sans aucune suppression", async () => {
    const r = await eraseReseauApporteurForEmail("c@e.fr");
    expect(h.connUpdateMany).toHaveBeenCalledWith({
      where: { apporteurId: ID, allegeeAt: null },
      data: {
        ipHash: null,
        appareil: null,
        systeme: null,
        navigateur: null,
        pays: null,
        ville: null,
        allegeeAt: expect.any(Date),
      },
    });
    expect(h.connDeleteMany).not.toHaveBeenCalled();
    expect(r.connexionsMisesAEcart).toBe(3);
  });

  it("table absente (P2021) : l'effacement aboutit quand même", async () => {
    h.connUpdateMany.mockRejectedValue(Object.assign(new Error("absente"), { code: "P2021" }));
    const r = await eraseReseauApporteurForEmail("c@e.fr");
    expect(r.apporteur).toBe("efface");
    expect(r.connexionsMisesAEcart).toBe(0);
  });

  it("une autre erreur remonte (l'effacement ne ment pas)", async () => {
    h.connUpdateMany.mockRejectedValue(new Error("boom"));
    await expect(eraseReseauApporteurForEmail("c@e.fr")).rejects.toThrow("boom");
  });

  it("le code de l'effacement ne supprime jamais cette table", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync("src/lib/rgpd-erase.ts", "utf8");
    expect(src).not.toMatch(/apporteurConnexion\s*\.\s*(delete|deleteMany)\b/);
  });

  it("la table est mise à l'écart (updateMany) avec ipHash null et allegeeAt, jamais supprimée", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync("src/lib/rgpd-erase.ts", "utf8");
    expect(src).not.toMatch(/apporteurConnexion\s*\.\s*delete/);
    const bloc = src.slice(src.indexOf("prisma.apporteurConnexion.updateMany"));
    expect(bloc.slice(0, 700)).toMatch(/ipHash:\s*null/);
    expect(bloc.slice(0, 700)).toMatch(/allegeeAt:\s*new Date\(\)/);
  });

  it("le code tolère la table absente (P2021)", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync("src/lib/rgpd-erase.ts", "utf8");
    const debut = src.indexOf("prisma.apporteurConnexion.updateMany");
    expect(src.slice(debut, debut + 900)).toContain('"P2021"');
  });
});

describe("export art. 15 : l'historique de connexions", () => {
  it("restitue date, événement, appareil et lieu, jamais l'empreinte d'IP", async () => {
    h.connFindMany.mockResolvedValue([
      {
        debutAt: new Date("2026-12-02T17:42:00Z"),
        evenement: "ouverture",
        nombre: 6,
        appareil: "telephone",
        systeme: "Android",
        navigateur: "Chrome",
        pays: "FR",
        ville: "Lyon",
      },
    ]);
    const e = await exporterReseauApporteurPour("c@e.fr");
    expect(e.apporteur?.connexions).toHaveLength(1);
    expect(e.apporteur?.connexions?.[0]).toMatchObject({ evenement: "ouverture", ville: "Lyon" });
    expect(JSON.stringify(e)).not.toMatch(/ip_?hash/i);
    const select = h.connFindMany.mock.calls[0]?.[0]?.select as Record<string, boolean>;
    expect(select.ipHash).toBeUndefined();
    expect(h.connFindMany.mock.calls[0]![0].select).not.toHaveProperty("ipHash");
  });

  it("table absente (P2021) : liste vide, l'export aboutit", async () => {
    h.connFindMany.mockRejectedValue(Object.assign(new Error("absente"), { code: "P2021" }));
    const e = await exporterReseauApporteurPour("c@e.fr");
    expect(e.apporteur?.connexions).toEqual([]);
  });
});
