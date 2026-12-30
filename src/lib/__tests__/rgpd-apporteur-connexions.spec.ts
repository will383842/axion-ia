import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const m = vi.hoisted(() => ({ connexions: vi.fn() }));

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
    apporteurReseau: {
      findUnique: async () => ({
        id: "11111111-1111-4111-8111-111111111111",
        prenom: "p",
        nom: "n",
        email: "e",
        telephone: null,
        iban: null,
        noteInterne: null,
        signatureApporteur: null,
        siren: "123456782",
        denomination: "X",
        adresse: null,
        statut: "actif",
        regimeTva: "franchise",
        signeParApporteurAt: null,
        signeParSocieteAt: null,
      }),
    },
    presentationComplement: {
      findMany: async () => [],
      updateMany: async () => ({ count: 0 }),
    },
    presentationEntreprise: { findMany: async () => [] },
    presentationCoordonnees: { findMany: async () => [] },
    pieceApporteur: { findMany: async () => [] },
    commissionApporteur: { findMany: async () => [] },
    apporteurRetour: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    apporteurVerification: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    apporteurMessageRecu: { findMany: async () => [] },
    apporteurReseauOpposition: { findUnique: async () => null },
    apporteurAppel: { findMany: async () => [] },
    teamPageBrouillon: { findUnique: async () => null },
    teamPageRefus: { findUnique: async () => null },
    challengePrime: { findMany: async () => [] },
    challengeDecisionJournee: { findMany: async () => [] },
    apporteurAvenant: { findMany: async () => [] },
    teamPageAvenant: { findMany: async () => [] },
    apporteurPageProvisoireAccord: { findUnique: async () => null },
    challengeAnnonce: { findMany: async () => [] },
    challengeAcceptation: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    teamMember: { findMany: async () => [] },
    teamMemberPhoto: { findMany: async () => [] },
    apporteurConnexion: { findMany: (...a: unknown[]) => m.connexions(...a) },
    apporteurBlocageDeclaration: { findMany: async () => [] },
    teamMemberDemandeAppel: { findMany: async () => [] },
    apporteurIndisponibilite: { findMany: async () => [] },
    siteSetting: { updateMany: async () => ({ count: 0 }), findUnique: async () => null },
    apporteurChangementEmail: {
      findMany: async () => [],
      findFirst: async () => null,
      updateMany: async () => ({ count: 0 }),
    },
  },
}));
vi.mock("@/lib/chiffrer-parole", () => ({ dechiffrerParoleOuNull: (v: string | null) => v }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string | null) => v }));
vi.mock("@/lib/security/email-hash", () => ({ hashEmailForLookup: () => "empreinte" }));

import { exporterReseauApporteurPour } from "../rgpd-reseau-apporteur";

describe("export art. 15 : historique des connexions", () => {
  beforeEach(() => vi.clearAllMocks());

  it("restitue l'historique sans jamais demander ni rendre l'empreinte d'IP", async () => {
    m.connexions.mockResolvedValue([
      {
        debutAt: new Date("2026-12-04T10:00:00Z"),
        evenement: "ouverture",
        nombre: 3,
        appareil: "telephone",
        systeme: "iOS",
        navigateur: "Safari",
        pays: "FR",
        ville: "Lyon",
      },
    ]);
    const r = await exporterReseauApporteurPour("a@exemple.fr");
    expect(r.apporteur?.connexions).toHaveLength(1);
    expect(r.apporteur?.connexions?.[0]).toMatchObject({ evenement: "ouverture", ville: "Lyon" });
    expect(JSON.stringify(r)).not.toContain("ipHash");
    expect(m.connexions.mock.calls[0]![0].select).not.toHaveProperty("ipHash");
  });

  it("table absente (P2021) : liste vide, l'export n'échoue pas", async () => {
    m.connexions.mockRejectedValue(Object.assign(new Error("absente"), { code: "P2021" }));
    const r = await exporterReseauApporteurPour("a@exemple.fr");
    expect(r.apporteur?.connexions).toEqual([]);
  });
});

describe("effacement : mise à l'écart, jamais de suppression", () => {
  const src = readFileSync("src/lib/rgpd-erase.ts", "utf8");
  it("la table est mise à l'écart (updateMany) et jamais supprimée", () => {
    expect(src).not.toMatch(/apporteurConnexion\s*\.\s*delete/);
    const bloc = src.slice(src.indexOf("prisma.apporteurConnexion.updateMany"));
    expect(bloc.slice(0, 700)).toMatch(/ipHash:\s*null/);
    expect(bloc.slice(0, 700)).toMatch(/allegeeAt:\s*new Date\(\)/);
  });
  it("tolère la table absente (P2021)", () => {
    const debut = src.indexOf("prisma.apporteurConnexion.updateMany");
    expect(src.slice(debut, debut + 900)).toContain('"P2021"');
  });
});
