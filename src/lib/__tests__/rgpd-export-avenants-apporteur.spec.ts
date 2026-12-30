import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const m = vi.hoisted(() => ({
  photos: vi.fn(),
  fiches: vi.fn(),
  avenants: vi.fn(),
  avenantsPage: vi.fn(),
  accord: vi.fn(),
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
    apporteurAppel: { findMany: async () => [] },
    teamPageBrouillon: { findUnique: async () => null },
    teamPageRefus: { findUnique: async () => null },
    challengePrime: { findMany: async () => [] },
    challengeDecisionJournee: { findMany: async () => [] },
    apporteurReseauOpposition: { findUnique: async () => null },
    challengeAnnonce: { findMany: async () => [] },
    challengeAcceptation: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    apporteurConnexion: { findMany: async () => [] },
    apporteurBlocageDeclaration: { findMany: async () => [] },
    teamMemberDemandeAppel: { findMany: async () => [] },
    apporteurIndisponibilite: { findMany: async () => [] },
    apporteurChangementEmail: {
      findMany: async () => [],
      findFirst: async () => null,
      updateMany: async () => ({ count: 0 }),
    },
    teamMember: { findMany: (...a: unknown[]) => m.fiches(...a) },
    apporteurAvenant: { findMany: (...a: unknown[]) => m.avenants(...a) },
    teamPageAvenant: { findMany: (...a: unknown[]) => m.avenantsPage(...a) },
    apporteurPageProvisoireAccord: { findUnique: (...a: unknown[]) => m.accord(...a) },
    teamMemberPhoto: { findMany: (...a: unknown[]) => m.photos(...a) },
  },
}));
vi.mock("@/lib/chiffrer-parole", () => ({ dechiffrerParoleOuNull: (v: string | null) => v }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string | null) => v }));
vi.mock("@/lib/security/email-hash", () => ({ hashEmailForLookup: () => "empreinte" }));

import { exporterReseauApporteurPour } from "../rgpd-reseau-apporteur";

const ID = "11111111-1111-4111-8111-111111111111";
const le = new Date("2026-12-20T10:00:00Z");
const preuve = {
  cases: ["lu", "accepte"],
  ipHash: "EMPREINTE-IP",
  navigateur: "Firefox sur Linux",
  texteRempli: "TEXTE-REMPLI",
  texteRempliSha256: "a".repeat(64),
  notifieAt: "2026-12-21T10:00:00Z",
};

describe("export art. 15 : avenants et accord de page provisoire", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    m.fiches.mockResolvedValue([]);
    m.photos.mockResolvedValue([]);
    m.avenants.mockResolvedValue([
      {
        numero: 1,
        versionDepart: "2.6",
        versionCible: "2.8",
        statut: "accepte",
        texteAvenantSha256: "c".repeat(64),
        proposeAt: le,
        relanceAt: null,
        accepteAt: le,
        enregistreAt: null,
        preuve,
      },
    ]);
    m.avenantsPage.mockResolvedValue([
      {
        version: "demandes-page-v1",
        statut: "decline",
        texteSha256: "d".repeat(64),
        proposeAt: le,
        accepteAt: null,
        declineAt: le,
        retireAt: null,
        preuve: null,
      },
    ]);
    m.accord.mockResolvedValue({
      accordAt: le,
      version: "team-publication-provisoire-v1",
      departementCode: "38",
      communeInsee: null,
      afficherVille: false,
      retireAt: null,
      preuve: {
        case: true,
        ipHash: "EMPREINTE-IP",
        navigateur: "Firefox sur Linux",
        empreinteTexte: "b".repeat(64),
      },
    });
  });

  it("les rend, cloisonnés par apporteur, avec les preuves utiles", async () => {
    const a = (await exporterReseauApporteurPour("a@exemple.fr")).apporteur!;
    expect(a.avenants).toEqual([
      {
        numero: 1,
        versionDepart: "2.6",
        versionCible: "2.8",
        statut: "accepte",
        empreinteTexte: "c".repeat(64),
        proposeLe: le,
        relanceLe: null,
        accepteLe: le,
        enregistreLe: null,
        preuve: {
          cases: ["lu", "accepte"],
          navigateur: "Firefox sur Linux",
          empreinteTexteRempli: "a".repeat(64),
        },
      },
    ]);
    expect(a.avenantsPage).toEqual([
      {
        version: "demandes-page-v1",
        statut: "decline",
        empreinteTexte: "d".repeat(64),
        proposeLe: le,
        accepteLe: null,
        declineLe: le,
        retireLe: null,
        preuve: null,
      },
    ]);
    expect(a.accordPageProvisoire).toEqual({
      accordLe: le,
      version: "team-publication-provisoire-v1",
      departement: "38",
      communeInsee: null,
      afficherVille: false,
      retireLe: null,
      preuve: {
        cases: ["accord"],
        navigateur: "Firefox sur Linux",
        empreinteTexte: "b".repeat(64),
      },
    });
    for (const lecture of [m.avenants, m.avenantsPage, m.accord]) {
      expect(lecture.mock.calls[0]![0].where).toEqual({ apporteurId: ID });
    }
  });

  it("fin demandée : initiative et date, jamais le texte du motif", async () => {
    m.avenantsPage.mockResolvedValue([
      {
        version: "demandes-appel-v1",
        statut: "retire",
        texteSha256: "d".repeat(64),
        proposeAt: le,
        accepteAt: le,
        declineAt: null,
        retireAt: le,
        preuve: {
          fin: {
            initiative: "apporteur",
            motif: "MOTIF-SAISI",
            demandeeAt: le.toISOString(),
            effetAt: le.toISOString(),
          },
        },
      },
    ]);
    const r = await exporterReseauApporteurPour("a@exemple.fr");
    expect(r.apporteur!.avenantsPage![0]!.preuve).toEqual({
      cases: [],
      navigateur: null,
      fin: {
        initiative: "apporteur",
        demandeeLe: le.toISOString(),
        motif: "motif disponible sur demande écrite sous un mois (contact@axion-ia.com)",
      },
    });
    expect(JSON.stringify(r)).not.toContain("MOTIF-SAISI");
  });

  it("sans fin demandée, la mention du motif ne sort pas", async () => {
    const r = JSON.stringify(await exporterReseauApporteurPour("a@exemple.fr"));
    expect(r).not.toContain("motif disponible sur demande");
  });

  it("jamais d'empreinte d'IP, de clé de fichier ni de texte rempli", async () => {
    const r = JSON.stringify(await exporterReseauApporteurPour("a@exemple.fr"));
    expect(r).not.toMatch(/EMPREINTE-IP|ipHash|TEXTE-REMPLI|pdfCle|notifieAt/);
    for (const lecture of [m.avenants, m.avenantsPage]) {
      expect(lecture.mock.calls[0]![0].select).not.toHaveProperty("pdfCle");
    }
  });

  it("tables absentes (P2021) : rien, l'export n'échoue pas", async () => {
    const absente = Object.assign(new Error("absente"), { code: "P2021" });
    for (const lecture of [m.avenants, m.avenantsPage, m.accord])
      lecture.mockRejectedValue(absente);
    const a = (await exporterReseauApporteurPour("a@exemple.fr")).apporteur!;
    expect([a.avenants, a.avenantsPage, a.accordPageProvisoire]).toEqual([[], [], null]);
  });
});
