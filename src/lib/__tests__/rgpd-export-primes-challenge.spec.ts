// Export art. 15 : les primes de challenge d'un apporteur, colonnes des paliers comprises. Montants INVENTÉS.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const m = vi.hoisted(() => ({
  primes: vi.fn(),
  versements: [] as Array<Record<string, unknown>>,
  lots: [] as Array<Record<string, unknown>>,
  accords: [] as Array<Record<string, unknown>>,
  decisions: [] as Array<Record<string, unknown>>,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurListe: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    apporteurListeInterlocuteur: {
      findMany: async () => [],
      updateMany: async () => ({ count: 0 }),
    },
    apporteurTransmission: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    apporteurReseauSiret: { findUnique: async () => null },
    crmReseauCandidatSynchro: {
      findUnique: async () => null,
      updateMany: async () => ({ count: 0 }),
    },
    submission: { findMany: async () => [] },
    presentationContact: { findMany: async () => [] },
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
    challengePrime: { findMany: (...a: unknown[]) => m.primes(...a) },
    challengePrimeVersement: { findMany: async () => m.versements },
    challengeRemiseLot: { findMany: async () => m.lots },
    challengeMandatFacture: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    challengeAcceptation: {
      findMany: async (a: { select: Record<string, true> }) =>
        m.accords.map((l) => Object.fromEntries(Object.entries(l).filter(([k]) => a.select[k]))),
    },
    challengeApporteur: { findMany: async () => [{ id: "ch-1", titre: "Essai de mars" }] },
    challengeDecisionJournee: {
      findMany: async ({ where }: { where: { apporteurId: string } }) =>
        where.apporteurId ? m.decisions : [],
    },
    apporteurReseauOpposition: { findUnique: async () => null },
    challengeAnnonce: { findMany: async () => [] },
    apporteurConnexion: { findMany: async () => [] },
    apporteurBlocageDeclaration: { findMany: async () => [] },
    teamMemberDemandeAppel: { findMany: async () => [] },
    apporteurIndisponibilite: { findMany: async () => [] },
    apporteurChangementEmail: {
      findMany: async () => [],
      findFirst: async () => null,
      updateMany: async () => ({ count: 0 }),
    },
    teamMember: { findMany: async () => [] },
    apporteurAvenant: { findMany: async () => [] },
    teamPageAvenant: { findMany: async () => [] },
    apporteurPageProvisoireAccord: { findUnique: async () => null },
    teamMemberPhoto: { findMany: async () => [] },
  },
}));
vi.mock("@/lib/chiffrer-parole", () => ({ dechiffrerParoleOuNull: (v: string | null) => v }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string | null) => v }));
vi.mock("@/lib/security/email-hash", () => ({ hashEmailForLookup: () => "empreinte" }));

import { NOTICE_EXCLUSIONS_DOSSIER } from "../rgpd-dossier-client";
import { exporterReseauApporteurPour } from "../rgpd-reseau-apporteur";

const le = new Date("2027-02-01T08:00:00Z");
const ancienne = { statut: "a_valider", atteintLe: le, nbJournees: 7, creeAt: le };
const primes = async () =>
  (await exporterReseauApporteurPour("a@exemple.fr")).apporteur!.primesChallenge;

describe("export : primes de challenge", () => {
  beforeEach(() => vi.clearAllMocks());

  it("une prime à palier rend son rang, son montant et sa version", async () => {
    m.primes.mockImplementation(async (a: { select: Record<string, true> }) => {
      const ligne = { ...ancienne, palierRang: 3, montantHtCents: 77_700, versionReglement: 1 };
      // Comme Prisma : seulement les colonnes demandées.
      return [Object.fromEntries(Object.entries(ligne).filter(([k]) => a.select[k]))];
    });
    expect(await primes()).toEqual([
      {
        statut: "a_valider",
        atteintLe: le,
        nbJournees: 7,
        creeLe: le,
        palierRang: 3,
        montantHtCents: 77_700,
        versionReglement: 1,
      },
    ]);
  });

  it("une prime de présentation le dit, sans identifier l'autre personne", async () => {
    const autre = "22222222-2222-4222-8222-222222222222";
    m.primes.mockImplementation(async (a: { select: Record<string, true> }) => {
      const ligne = { ...ancienne, presenteId: autre };
      return [Object.fromEntries(Object.entries(ligne).filter(([k]) => a.select[k]))];
    });
    const lues = await primes();
    expect(lues).toEqual([
      {
        statut: "a_valider",
        creeLe: le,
        nature: "prime de présentation",
      },
    ]);
    expect(JSON.stringify(lues)).not.toContain(autre);
  });

  it("une prime corrigée à la main rend son montant, la nature, le motif et la date", async () => {
    const correction = {
      montantCorrigeHtCents: 15_000,
      correctionCode: "erreur_calcul",
      correctionMotif: "Motif d'essai",
    };
    m.primes.mockImplementation(async (a: { select: Record<string, true> }) => {
      const ligne = { ...ancienne, ...correction, corrigeeAt: le };
      return [Object.fromEntries(Object.entries(ligne).filter(([k]) => a.select[k]))];
    });
    expect(await primes()).toEqual([expect.objectContaining({ ...correction, corrigeeLe: le })]);
  });

  it("ses versements : niveau, montant, statut et date ; absents quand il n'y en a aucun", async () => {
    m.primes.mockResolvedValue([ancienne]);
    const lire = async () =>
      (await exporterReseauApporteurPour("a@exemple.fr")).apporteur!.versementsChallenge;
    expect(await lire()).toBeUndefined();
    m.versements = [{ palierRang: 2, montantHtCents: 22_200, statut: "validee", creeAt: le }];
    expect(await lire()).toEqual([
      { palierRang: 2, montantHtCents: 22_200, statut: "validee", creeLe: le },
    ]);
    m.versements = [];
  });

  it("ses lots : adresse et preuve de remise en clair ; absents quand il n'y en a aucun", async () => {
    m.primes.mockResolvedValue([{ ...ancienne, id: "p1" }]);
    const lire = async () =>
      (await exporterReseauApporteurPour("a@exemple.fr")).apporteur!.lotsChallenge;
    expect(await lire()).toBeUndefined();
    m.lots = [{ libelle: "Coffret", adresseLivraison: "1 rue d'Essai", preuveRemise: "bon 12" }];
    expect(await lire()).toEqual([
      expect.objectContaining({ adresseLivraison: "1 rue d'Essai", preuveRemise: "bon 12" }),
    ]);
    m.lots = [];
  });

  it("ses Journées décidées à la main ; absentes quand il n'y en a aucune", async () => {
    m.primes.mockResolvedValue([ancienne]);
    const lire = async () =>
      (await exporterReseauApporteurPour("a@exemple.fr")).apporteur!.decisionsJourneesChallenge;
    expect(await lire()).toBeUndefined();
    m.decisions = [{ decision: "ecarter", journees: 1, motif: "Motif d'essai", decideeAt: le }];
    expect(await lire()).toEqual(m.decisions);
    m.decisions = [];
  });

  it("colonnes des paliers absentes de la base (P2022) : les primes sortent sans elles", async () => {
    m.primes.mockImplementation(async (a: { select: Record<string, true> }) => {
      if (a.select["palierRang"])
        throw Object.assign(new Error("colonne absente"), { code: "P2022" });
      return [ancienne];
    });
    expect(await primes()).toEqual([
      { statut: "a_valider", atteintLe: le, nbJournees: 7, creeLe: le },
    ]);
  });
});

describe("export : règlements acceptés", () => {
  it("dit de QUEL règlement il s'agit (identifiant et titre)", async () => {
    m.primes.mockResolvedValue([]);
    const accord = {
      challengeId: "ch-1",
      versionReglement: 1,
      empreinteSha256: "a".repeat(64),
      accepteLe: le,
      canal: "espace_clic",
    };
    m.accords = [accord, { ...accord, challengeId: "ch-disparu" }];
    const lu = (await exporterReseauApporteurPour("a@exemple.fr")).apporteur!.reglementsAcceptes;
    expect(lu).toEqual([
      { ...accord, titre: "Essai de mars" },
      { ...accord, challengeId: "ch-disparu", titre: null },
    ]);
    m.accords = [];
  });

  it("la notice ne dit plus « rien n'y est écrit » et renvoie au dossier d'apporteur", () => {
    const [ligne] = NOTICE_EXCLUSIONS_DOSSIER.filter((n) => n.includes("ChallengeAcceptation"));
    expect(ligne).toContain("reglementsAcceptes");
    expect(ligne).not.toContain("rien n'y est écrit");
  });
});
