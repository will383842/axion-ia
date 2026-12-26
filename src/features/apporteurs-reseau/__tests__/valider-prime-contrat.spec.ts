// Lot 4-C : le contrat regardé avant de valider une prime. La VRAIE liste des versions et la VRAIE
// lecture du règlement ; la base, le registre et le recompte sont simulés. Données et montants INVENTÉS.
import { beforeEach, describe, expect, it, vi } from "vitest";

const PRIME = "9c1d0f3a-2b4e-4c8a-8f55-3a7e6d5c4b21";
const CH = "5b0c7e0e-6f0e-4d57-9a64-0d9d6b1f4a10";
const APP = "a1000000-0000-4000-8000-000000000001";

const MUET = "Il faut un contrat en cours et une entreprise active.";
const EXIGE = "Il faut avoir accepté l’avenant.";
const COMMANDE =
  "Votre contrat doit être en cours le jour où le client signe la commande. Sans avenant, la prime vous reste due.";
const FERMEE = `${COMMANDE} La prime est versée même sans entreprise active.`;
const REFUS = `${COMMANDE} Si vous avez refusé, avant la publication de ce règlement, l’avenant, ce challenge s’ouvre à son acceptation.`;

const h = vi.hoisted(() => ({
  active: true,
  registreOk: true,
  reglement: "",
  version: "2.11" as string,
  signeLe: "2026-11-01",
  resilieLe: null as string | null,
  avenants: [] as Array<Record<string, unknown>>,
  preuves: [] as Array<Record<string, unknown>>,
  /** Jour de la commande, par facture. */
  commandes: {} as Record<string, string>,
  statutPrime: "a_valider",
  commissions: [] as Array<Record<string, unknown>>,
  journal: [] as Array<Record<string, unknown>>,
}));

vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "adm-1", role: "super_admin" } }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("../annuaire", () => {
  const lire = async () =>
    h.registreOk ? { ok: true, entreprise: { active: h.active } } : { ok: false };
  return { lireEntrepriseParSiren: lire, lireRegistre: lire };
});
vi.mock("../siret-apporteur", () => ({ siretDe: async () => null }));
vi.mock("../challenge-constat", () => ({
  recompterPrime: async () => ({
    nbJournees: h.preuves.reduce((n, p) => n + (p["journees"] as number), 0),
    atteintLe: "2027-01-20",
    preuves: h.preuves,
  }),
}));
vi.mock("../challenge-controle-comptage", () => ({ controlerComptage: async () => null }));
vi.mock("../commissions", () => ({
  statutApresVigilance: async () => ({ statut: "due", demander: false }),
  demanderVigilance: vi.fn(),
}));
vi.mock("@/lib/prisma", () => {
  const prisma = {
    challengePrime: {
      findUnique: async () => ({
        id: PRIME,
        challengeId: CH,
        apporteurId: APP,
        statut: h.statutPrime,
        atteintLe: new Date("2027-01-20T00:00:00Z"),
        nbJournees: 2,
        preuves: [],
      }),
      updateMany: async ({ data }: { data: { statut: string } }) => {
        h.statutPrime = data.statut;
        return { count: 1 };
      },
    },
    challengeApporteur: {
      findUnique: async () => ({
        id: CH,
        debutLe: new Date("2027-01-01T00:00:00Z"),
        finLe: new Date("2027-01-31T00:00:00Z"),
        paiementJusquAu: null,
        seuil: 2,
        primeHtCents: 12_300,
        statut: "publie",
        publieAt: new Date("2027-01-01T08:00:00Z"),
        archiveAt: null,
        reglement: h.reglement,
      }),
    },
    apporteurReseau: {
      findUnique: async () => ({
        id: APP,
        siren: "123456789",
        signatureApporteur: { version: h.version },
        signeParSocieteAt: new Date(`${h.signeLe}T10:00:00Z`),
        resilieAt: h.resilieLe ? new Date(`${h.resilieLe}T10:00:00Z`) : null,
      }),
    },
    apporteurAvenant: {
      findMany: async ({ where }: { where: { statut: string } }) =>
        h.avenants
          .filter((a) => a["statut"] === where.statut)
          .map((a) => ({ apporteurId: APP, versionCible: "2.13", ...a })),
    },
    factureFormation: {
      findMany: async ({ where }: { where: { id: { in: string[] } } }) =>
        where.id.in
          .filter((id) => h.commandes[id])
          .map((id) => ({
            id,
            emiseAt: new Date("2027-01-20T10:00:00Z"),
            devis: { acceptedAt: new Date(`${h.commandes[id]}T10:00:00Z`) },
          })),
    },
    commissionApporteur: {
      findMany: async () => [],
      create: async ({ data }: { data: Record<string, unknown> }) => {
        h.commissions.push(data);
        return { id: "comm-1" };
      },
    },
    activityLog: {
      create: async ({ data }: { data: Record<string, unknown> }) => h.journal.push(data),
    },
    $transaction: async (cb: (tx: unknown) => Promise<unknown>) => cb(prisma),
  };
  return { prisma };
});

import { validerPrime } from "../actions-primes-console";
import { MOTIF_FACTURE_APPORTEUR } from "../contrat-primes-reglement";

const preuve = (factureId: string, journees = 1) => ({
  factureId,
  numero: factureId,
  jourFacture: "2027-01-20",
  journees,
  payeeIntegralementLe: "2027-01-25",
});
const enregistre = (le: string) => ({ statut: "enregistre", enregistreAt: new Date(le) });

beforeEach(() => {
  process.env.APPORTEUR_CHALLENGES_CONSOLE_ENABLED = "true";
  process.env.APPORTEUR_CHALLENGES_PRIMES_ENABLED = "true";
  Object.assign(h, {
    active: true,
    registreOk: true,
    reglement: EXIGE,
    version: "2.11",
    signeLe: "2026-11-01",
    resilieLe: null,
    avenants: [],
    preuves: [preuve("F1"), preuve("F2")],
    commandes: { F1: "2027-01-05", F2: "2027-01-06" },
    statutPrime: "a_valider",
    commissions: [],
    journal: [],
  });
});

const accepteeSurAutofacture = async () => {
  expect(await validerPrime(PRIME, true)).toEqual({ ok: true });
  expect(h.commissions).toHaveLength(1);
  expect(h.commissions[0]).not.toHaveProperty("autofactureAttenteMotif");
};
const accepteeSurFacture = async () => {
  expect(await validerPrime(PRIME, true)).toEqual({ ok: true });
  expect(h.commissions).toHaveLength(1);
  expect(h.commissions[0]).toMatchObject({
    statut: "due",
    autofactureAttenteMotif: MOTIF_FACTURE_APPORTEUR,
    autofactureAttenteDepuis: expect.any(Date),
  });
  expect(h.journal[0]).toMatchObject({ changes: { factureParLApporteur: true } });
};
const refusee = async (code: string) => {
  expect(await validerPrime(PRIME, true)).toMatchObject({ ok: false, code });
  expect(h.commissions).toHaveLength(0);
  expect(h.statutPrime).toBe("a_valider");
};

describe("le contrat en vigueur prévoit-il la prime ?", () => {
  it("signé 2.11 sans avenant, règlement qui le demande : refus, sans reproche", async () => {
    await refusee("contrat_primes");
    const r = await validerPrime(PRIME, true);
    expect(!r.ok && r.message).toMatch(/^Mandat non accepté/);
  });
  it("avenant enregistré, date d'effet pas atteinte : refus", async () => {
    h.avenants = [enregistre("2099-01-01T00:00:00Z")];
    await refusee("contrat_primes");
  });
  it("avenant accepté, pas encore enregistré : refus", async () => {
    h.avenants = [{ statut: "accepte", enregistreAt: null }];
    await refusee("contrat_primes");
  });
  it("avenant en vigueur : acceptée, sur autofacture", async () => {
    h.avenants = [enregistre("2026-12-20T00:00:00Z")];
    await accepteeSurAutofacture();
  });
  it("signature directe de la 2.13 : acceptée, sur autofacture", async () => {
    h.version = "2.13";
    await accepteeSurAutofacture();
  });
});

describe("prime due sans avenant", () => {
  it.each([MUET, COMMANDE])("2.11 sans avenant : acceptée, SANS autofacture", async (texte) => {
    h.reglement = texte;
    await accepteeSurFacture();
  });
  it("même règlement, avenant en vigueur : autofacture", async () => {
    h.reglement = COMMANDE;
    h.avenants = [enregistre("2026-12-20T00:00:00Z")];
    await accepteeSurAutofacture();
  });
  it("signature illisible : refus", async () => {
    h.reglement = MUET;
    h.version = "deux";
    await refusee("contrat_primes");
  });
  it("règlement fermé à qui a refusé avant sa publication : refus", async () => {
    h.reglement = REFUS;
    h.avenants = [{ statut: "decline", updatedAt: new Date("2026-12-30T00:00:00Z") }];
    await refusee("contrat_primes");
  });
  it("refus APRÈS la publication, ou d'un autre avenant : la prime reste due", async () => {
    h.reglement = REFUS;
    h.avenants = [
      { statut: "decline", updatedAt: new Date("2027-01-10T00:00:00Z") },
      { statut: "decline", versionCible: "2.11", updatedAt: new Date("2026-12-01T00:00:00Z") },
    ];
    await accepteeSurFacture();
  });
});

describe("le contrat le jour de la commande", () => {
  it("commande sous contrat, puis contrat terminé avant la facture : acceptée", async () => {
    h.reglement = COMMANDE;
    h.resilieLe = "2027-01-10";
    await accepteeSurFacture();
  });
  it("contrat signé après la commande : refus", async () => {
    h.reglement = COMMANDE;
    h.signeLe = "2027-01-08";
    await refusee("contrat");
  });
  it("une Journée commandée hors contrat ne compte pas, les autres suffisent", async () => {
    h.reglement = COMMANDE;
    h.signeLe = "2027-01-04";
    h.preuves = [preuve("F0"), preuve("F1"), preuve("F2")];
    h.commandes["F0"] = "2027-01-02";
    await accepteeSurFacture();
    expect(h.journal[0]).toMatchObject({ changes: { nbJournees: 2 } });
  });
  it("date de commande introuvable : refus, rien n'est supposé", async () => {
    h.reglement = COMMANDE;
    h.commandes = { F1: "2027-01-05" };
    await refusee("technique");
  });
  it("règlement sans cette clause : règle d'origine, jour d'atteinte du seuil", async () => {
    h.reglement = MUET;
    h.signeLe = "2027-01-08"; // après les commandes, avant le seuil : accepté comme avant
    await accepteeSurFacture();
    h.commissions = [];
    h.statutPrime = "a_valider";
    h.signeLe = "2026-11-01";
    h.resilieLe = "2027-01-10";
    await refusee("contrat");
  });
  it("même règlement, contrat 2.13 : la fin du contrat après la commande ne retire rien", async () => {
    h.reglement = MUET;
    h.version = "2.13";
    h.resilieLe = "2027-01-10";
    await accepteeSurAutofacture();
  });
});

describe("entreprise fermée", () => {
  beforeEach(() => {
    h.active = false;
    h.resilieLe = "2027-01-10";
  });
  it("contrat terminé et règlement qui la paie : acceptée, sans autofacture", async () => {
    h.reglement = FERMEE;
    await accepteeSurFacture();
    expect(h.journal[0]).toMatchObject({ changes: { entrepriseFermee: true } });
  });
  it("contrat 2.13 terminé : acceptée, sans autofacture (le mandat a pris fin)", async () => {
    h.version = "2.13";
    await accepteeSurFacture();
  });
  it("règlement qui ne le dit pas, contrat encore en cours, ou registre muet : refus", async () => {
    h.reglement = COMMANDE;
    await refusee("registre");
    h.reglement = FERMEE;
    h.resilieLe = null;
    await refusee("registre");
    h.resilieLe = "2027-01-10";
    h.registreOk = false;
    await refusee("registre");
  });
});
