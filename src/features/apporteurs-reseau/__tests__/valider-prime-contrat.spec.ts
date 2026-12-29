// Lot 4-C : le contrat regardé avant de valider une prime. La VRAIE liste des versions et la VRAIE
// lecture du règlement ; la base, le registre et le recompte sont simulés. Données et montants INVENTÉS.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const PRIME = "9c1d0f3a-2b4e-4c8a-8f55-3a7e6d5c4b21";
const CH = "5b0c7e0e-6f0e-4d57-9a64-0d9d6b1f4a10";
const APP = "a1000000-0000-4000-8000-000000000001";

const MUET = "Il faut un contrat en cours et une entreprise active.";
const EXIGE = "Il faut avoir accepté l’avenant.";
const COMMANDE =
  "Votre contrat doit être en cours le jour où le client signe la commande. Sans avenant, la prime vous reste due.";
const FERMEE = `${COMMANDE} La prime est versée même sans entreprise active.`;
const REFUS = `${COMMANDE} Si vous avez refusé, avant la publication de ce règlement, l’avenant, ce challenge s’ouvre à son acceptation.`;
const REFUS_PERSONNEL = `${REFUS} Accord au plus tard le dernier de vos 90 jours.`;
const REFUS_MANDAT = `${EXIGE} Si vous avez refusé, avant la publication de ce règlement, l’avenant, ce challenge s’ouvre à son acceptation.`;

const h = vi.hoisted(() => ({
  active: true,
  registreOk: true,
  reglement: "",
  version: "2.11" as string,
  signeLe: "2026-11-01",
  resilieLe: null as string | null,
  avenants: [] as Array<Record<string, unknown>>,
  erreurRefus: false,
  publieLe: "2027-01-01T08:00:00Z" as string | null,
  dureeIndividuelle: null as number | null,
  departAuPlusTot: null as string | null,
  preuves: [] as Array<Record<string, unknown>>,
  /** Jour de la commande, par facture. */
  commandes: {} as Record<string, string>,
  statutPrime: "a_valider",
  commissions: [] as Array<Record<string, unknown>>,
  journal: [] as Array<Record<string, unknown>>,
  accords: [] as Array<Record<string, unknown>>,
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
        publieAt: h.publieLe ? new Date(h.publieLe) : null,
        dureeIndividuelleJours: h.dureeIndividuelle,
        departAuPlusTotLe: h.departAuPlusTot ? new Date(`${h.departAuPlusTot}T00:00:00Z`) : null,
        archiveAt: null,
        reglement: h.reglement,
      }),
    },
    apporteurReseau: {
      findMany: async () => [{ id: APP, signeParSocieteAt: new Date(`${h.signeLe}T10:00:00Z`) }],
      findUnique: async () => ({
        id: APP,
        siren: "123456789",
        signatureApporteur: { version: h.version },
        signeParSocieteAt: new Date(`${h.signeLe}T10:00:00Z`),
        resilieAt: h.resilieLe ? new Date(`${h.resilieLe}T10:00:00Z`) : null,
      }),
    },
    apporteurAvenant: {
      findMany: async ({ where }: { where: { statut: string | { in: string[] } } }) => {
        const statuts = typeof where.statut === "string" ? [where.statut] : where.statut.in;
        if (h.erreurRefus && statuts.includes("decline")) throw new Error("base muette");
        return h.avenants
          .filter((a) => statuts.includes(a["statut"] as string))
          .map((a) => ({ apporteurId: APP, versionCible: "2.13", ...a }));
      },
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
    challengeMandatFacture: { findMany: async () => h.accords },
    activityLog: {
      create: async ({ data }: { data: Record<string, unknown> }) => h.journal.push(data),
    },
    $transaction: async (cb: (tx: unknown) => Promise<unknown>) => cb(prisma),
    $executeRaw: async () => 0,
    $queryRaw: async () => [],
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
    erreurRefus: false,
    publieLe: "2027-01-01T08:00:00Z",
    dureeIndividuelle: null,
    departAuPlusTot: null,
    preuves: [preuve("F1"), preuve("F2")],
    commandes: { F1: "2027-01-05", F2: "2027-01-06" },
    statutPrime: "a_valider",
    commissions: [],
    journal: [],
    accords: [],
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
  it.each([MUET, EXIGE])(
    "version du contrat non enregistrée : refus, sans parler d'avenant",
    async (texte) => {
      h.reglement = texte;
      h.version = "deux";
      await refusee("contrat_illisible");
      const r = await validerPrime(PRIME, true);
      expect(!r.ok && r.message).not.toMatch(/avenant|mandat/i);
    },
  );
});

describe("accord « faites la facture de ma prime »", () => {
  const accord = (challengeId: string, retireLe: Date | null = null) => ({
    id: "m1",
    apporteurId: APP,
    challengeId,
    donneLe: new Date("2027-01-21T00:00:00Z"),
    canal: "espace_clic",
    retireLe,
  });

  it("accord actif : la prime validée n'attend aucune facture de la personne", async () => {
    h.reglement = COMMANDE;
    h.accords = [accord(CH)];
    await accepteeSurAutofacture();
    expect(h.journal[0]!["changes"]).not.toHaveProperty("factureParLApporteur");
  });
  it.each([
    ["retiré", accord(CH, new Date("2027-01-22T00:00:00Z"))],
    ["d'un autre challenge", accord("autre")],
  ])("accord %s : la personne envoie sa facture", async (_nom, a) => {
    h.reglement = COMMANDE;
    h.accords = [a];
    await accepteeSurFacture();
  });
  it("accord sans contrat ni règlement qui doive la prime : il n'ouvre rien", async () => {
    h.accords = [accord(CH)];
    await refusee("contrat_primes");
  });
  it("entreprise fermée et contrat fini : l'accord ne fait pas facturer à sa place", async () => {
    h.reglement = FERMEE;
    h.accords = [accord(CH)];
    h.active = false;
    h.resilieLe = "2027-01-22";
    await accepteeSurFacture();
  });
});

// Challenge publié le 01/01/2027 à 9 h (Paris), dernier jour le 31/01/2027.
describe("avenant refusé avant la publication", () => {
  const decline = (le: string, autres: Record<string, unknown> = {}) => ({
    statut: "decline",
    updatedAt: new Date(le),
    ...autres,
  });
  const AVANT = decline("2026-12-30T00:00:00Z");
  const accepte = (le: string) => ({ statut: "accepte", accepteAt: new Date(le) });
  /** Accepté à cette date, puis enregistré : en vigueur au moment du clic. */
  const enVigueur = (le: string) => ({
    statut: "enregistre",
    accepteAt: new Date(le),
    enregistreAt: new Date(le),
  });
  beforeEach(() => {
    h.reglement = REFUS;
    // Clic après toutes les dates du scénario : un avenant enregistré est donc en vigueur.
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-04-15T10:00:00Z") });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("jamais accepté ensuite : fermé, avec la raison et sans reproche", async () => {
    h.avenants = [AVANT];
    await refusee("avenant_refuse");
    const r = await validerPrime(PRIME, true);
    expect(!r.ok && r.message).toMatch(/pas ouvert à cette personne/);
    expect(!r.ok && r.message).not.toMatch(/faute|tort|malgré|aurait dû/i);
  });
  it("aucune réponse (proposé, ou retiré) : ouvert", async () => {
    h.avenants = [{ statut: "propose" }, { statut: "retire", updatedAt: new Date("2026-12-30") }];
    await accepteeSurFacture();
  });
  it("refusé APRÈS la publication : ouvert", async () => {
    h.avenants = [decline("2027-01-01T08:00:01Z")];
    await accepteeSurFacture();
  });
  it("refus d'un autre avenant : ouvert", async () => {
    h.avenants = [decline("2026-12-01T00:00:00Z", { versionCible: "2.11" })];
    await accepteeSurFacture();
  });
  it("accepté le dernier jour à 23 h 59 (Paris), pas encore en vigueur : ouvert, sur facture", async () => {
    h.avenants = [AVANT, accepte("2027-01-31T22:59:00Z")];
    await accepteeSurFacture();
  });
  it("accepté à temps et en vigueur : ouvert, sur autofacture", async () => {
    h.avenants = [AVANT, enVigueur("2027-01-31T22:59:00Z")];
    await accepteeSurAutofacture();
  });
  it("accepté le lendemain à 0 h (Paris) : fermé, même si l'avenant est en vigueur", async () => {
    h.avenants = [AVANT, accepte("2027-01-31T23:00:00Z")];
    await refusee("avenant_refuse");
    h.avenants = [AVANT, enVigueur("2027-01-31T23:00:00Z")];
    await refusee("avenant_refuse");
  });
  it("un AUTRE avenant accepté à temps n'ouvre rien", async () => {
    h.avenants = [AVANT, { ...accepte("2027-01-10T00:00:00Z"), versionCible: "2.11" }];
    await refusee("avenant_refuse");
  });
  it("règlement qui demande l'avenant : la même règle vaut pour un avenant en vigueur", async () => {
    h.reglement = REFUS_MANDAT;
    h.avenants = [AVANT, enVigueur("2027-02-01T10:00:00Z")];
    await refusee("avenant_refuse");
    h.avenants = [AVANT, enVigueur("2027-01-20T10:00:00Z")];
    await accepteeSurAutofacture();
  });
  it("règlement sans cette clause (décembre, janvier) : ouvert à tous, même après un refus", async () => {
    h.reglement = COMMANDE;
    h.avenants = [AVANT];
    await accepteeSurFacture();
    h.commissions = [];
    h.statutPrime = "a_valider";
    h.avenants = [AVANT, enVigueur("2027-02-01T10:00:00Z")];
    await accepteeSurAutofacture();
  });
  it("date de publication absente : fermé, rien n'est supposé", async () => {
    h.publieLe = null;
    h.avenants = [AVANT];
    await refusee("avenant_refuse");
  });
  it("refus illisibles : validation impossible", async () => {
    h.erreurRefus = true;
    await refusee("technique");
  });

  describe("période propre à chacun", () => {
    beforeEach(() => {
      h.reglement = REFUS_PERSONNEL;
      h.dureeIndividuelle = 90;
      h.departAuPlusTot = "2026-12-01";
    });
    // Contrat du 01/11/2026, départ au plus tôt le 01/12/2026 : dernier jour le 01/03/2027.
    it("contrat plus ancien que le départ : 90 jours après le départ, ce jour compris", async () => {
      h.avenants = [AVANT, accepte("2027-03-01T22:59:00Z")];
      await accepteeSurFacture();
      h.commissions = [];
      h.statutPrime = "a_valider";
      h.avenants = [AVANT, accepte("2027-03-01T23:00:00Z")];
      await refusee("avenant_refuse");
    });
    // Contrat du 20/12/2026 : dernier jour le 20/03/2027.
    it("contrat plus récent : 90 jours après la signature de la Société", async () => {
      h.signeLe = "2026-12-20";
      h.avenants = [AVANT, accepte("2027-03-20T12:00:00Z")];
      await accepteeSurFacture();
      h.commissions = [];
      h.statutPrime = "a_valider";
      h.avenants = [AVANT, accepte("2027-03-21T12:00:00Z")];
      await refusee("avenant_refuse");
    });
    it("durée absente en base : fermé, la fin du challenge ne la remplace pas", async () => {
      h.dureeIndividuelle = null;
      h.avenants = [AVANT, accepte("2027-01-10T12:00:00Z")];
      await refusee("avenant_refuse");
    });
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
