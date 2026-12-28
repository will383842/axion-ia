// PR J (fiche 2464) : valider une prime de challenge en un clic. Une prime `a_valider` devient
// `validee` et une `CommissionApporteur` `prime_challenge` est créée dans la même transaction ;
// deux clics n'en créent qu'une ; registre muet, recompte sous le seuil, litige et rôle `admin`
// refusent. Données FICTIVES (aucun nom d'apporteur réel).
import { beforeEach, describe, expect, it, vi } from "vitest";

const PRIME = "9c1d0f3a-2b4e-4c8a-8f55-3a7e6d5c4b21";
const CH = "5b0c7e0e-6f0e-4d57-9a64-0d9d6b1f4a10";
const APP = "a1000000-0000-4000-8000-000000000001";

// Il demande l'avenant : sans version qui prévoit les primes, la validation est refusée.
const REGLEMENT_ESSAI =
  "Une Journée compte si son prix net facturé est d’au moins 700 € HT. Il faut avoir accepté l’avenant.";

const h = vi.hoisted(() => ({
  role: "super_admin" as string | undefined,
  user: true,
  registre: {} as { ok: boolean; entreprise?: { active: boolean } },
  recompte: {} as {
    nbJournees: number;
    atteintLe: string | null;
    preuves: Array<Record<string, unknown>>;
  },
  controle: null as string | null,
  venteRetiree: false,
  vigilance: {} as { statut: "due" | "en_attente_vigilance"; demander: boolean },
  siret: null as string | null,
  prime: {} as Record<string, unknown>,
  challenge: {} as Record<string, unknown>,
  apporteur: {} as Record<string, unknown>,
  commissions: [] as Array<Record<string, unknown>>,
  journal: [] as Array<Record<string, unknown>>,
  demandesVigilance: [] as Array<[string, string]>,
  erreurTransaction: null as { code?: string } | null,
  avenants: [] as Array<Record<string, unknown>>,
  erreurAvenants: false,
  acceptation: null as { accepteLe: Date } | null,
  commandeLe: "2026-12-18",
}));

const primeDefaut = () => ({
  id: PRIME,
  challengeId: CH,
  apporteurId: APP,
  statut: "a_valider",
  atteintLe: new Date("2026-12-15T00:00:00Z"),
  nbJournees: 10,
  preuves: [],
  commissionId: null,
  decideePar: null,
  decideeAt: null,
  motif: null,
});

const remettreAZero = () => {
  process.env.APPORTEUR_CHALLENGES_CONSOLE_ENABLED = "true";
  process.env.APPORTEUR_CHALLENGES_PRIMES_ENABLED = "true";
  h.role = "super_admin";
  h.user = true;
  h.registre = { ok: true, entreprise: { active: true } };
  h.recompte = {
    nbJournees: 10,
    atteintLe: "2026-12-15",
    preuves: [
      {
        factureId: "F1",
        numero: "FA-1",
        jourFacture: "2026-12-10",
        journees: 10,
        payeeIntegralementLe: "2026-12-20",
      },
    ],
  };
  h.vigilance = { statut: "due", demander: false };
  h.siret = null;
  h.controle = null;
  h.venteRetiree = false;
  delete process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED;
  h.prime = primeDefaut();
  h.challenge = {
    id: CH,
    debutLe: new Date("2026-12-01T00:00:00Z"),
    finLe: new Date("2026-12-31T00:00:00Z"),
    paiementJusquAu: new Date("2027-03-31T00:00:00Z"),
    seuil: 10,
    primeHtCents: 200_000,
    statut: "publie",
    reglement: REGLEMENT_ESSAI,
  };
  h.apporteur = {
    id: APP,
    siren: "123456789",
    signatureApporteur: { version: "2.8" },
    signeParSocieteAt: new Date("2026-12-01T00:00:00Z"),
    resilieAt: null,
  };
  h.commissions = [];
  h.journal = [];
  h.demandesVigilance = [];
  h.erreurTransaction = null;
  h.avenants = [];
  h.erreurAvenants = false;
  h.acceptation = null;
  delete process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED;
  h.commandeLe = "2026-12-18";
};

vi.mock("@/auth", () => ({
  auth: async () => (h.user ? { user: { id: "adm-1", role: h.role } } : null),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(url);
  },
}));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("../annuaire", () => ({
  lireEntrepriseParSiren: vi.fn(async () => h.registre),
  lireRegistre: vi.fn(async () => h.registre),
}));
// On simule une version qui couvre les primes (« 2.8 ») ; la vraie liste : `valider-prime-contrat.spec.ts`.
vi.mock("../contrat-primes", () => ({
  contratCouvreLesPrimes: (v: string | null) => v === "2.8",
}));
vi.mock("../siret-apporteur", () => ({ siretDe: vi.fn(async () => h.siret) }));
vi.mock("../challenge-constat", () => ({
  recompterPrime: vi.fn(async () => h.recompte),
  // Lot 5-D5 : relu avant et sous le verrou, niveaux allumés ; aucune autre prime ici.
  journeesTenuesAilleurs: async () => new Map(),
  verrouDesVentes: async () => undefined,
}));
vi.mock("../origine-vente", () => ({ preuveEcarteeSousVerrou: async () => h.venteRetiree }));
vi.mock("../challenge-controle-comptage", () => ({
  controlerComptage: vi.fn(async () => h.controle),
}));
vi.mock("../commissions", () => ({
  statutApresVigilance: vi.fn(async () => h.vigilance),
  demanderVigilance: vi.fn(async (apporteurId: string, variante: string) => {
    h.demandesVigilance.push([apporteurId, variante]);
    return "envoye";
  }),
}));
vi.mock("@/lib/prisma", () => {
  const make = () => ({
    challengePrime: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        where.id === (h.prime["id"] as string) ? h.prime : null,
      updateMany: async ({
        where,
        data,
      }: {
        where: { id: string; statut: string };
        data: Record<string, unknown>;
      }) => {
        if (where.id === h.prime["id"] && where.statut === h.prime["statut"]) {
          Object.assign(h.prime, data);
          return { count: 1 };
        }
        return { count: 0 };
      },
    },
    challengeApporteur: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        where.id === h.challenge["id"] ? h.challenge : null,
    },
    // Une seule marche, la même que le challenge : chemin « paliers » réglage allumé.
    challengePalier: {
      findMany: async () => [
        {
          challengeId: CH,
          versionReglement: 1,
          rang: 1,
          seuilJournees: 10,
          montantHtCents: 200_000,
        },
      ],
    },
    challengePrimeVersement: {
      findMany: async () => [],
      create: async () => ({ id: "v-1" }),
    },
    // Lot 5-D12 : aucune décision à la main dans ces scénarios.
    challengeDecisionJournee: { findMany: async () => [] },
    challengeAcceptation: {
      findFirst: async () => h.acceptation,
    },
    apporteurAvenant: {
      findMany: async ({ where }: { where: { apporteurId: { in: string[] }; statut: string } }) => {
        if (h.erreurAvenants) throw new Error("base muette");
        return h.avenants.filter(
          (a) =>
            where.apporteurId.in.includes(a["apporteurId"] as string) &&
            a["statut"] === where.statut,
        );
      },
    },
    factureFormation: {
      findMany: async ({ where }: { where: { id: { in: string[] } } }) =>
        where.id.in.map((id) => ({
          id,
          emiseAt: null,
          devis: { acceptedAt: new Date(`${h.commandeLe}T10:00:00Z`) },
        })),
    },
    apporteurReseau: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        where.id === h.apporteur["id"] ? h.apporteur : null,
    },
    commissionApporteur: {
      findMany: async ({ where }: { where: Record<string, unknown> }) => {
        const ids = (where["factureId"] as { in?: string[] } | undefined)?.in;
        const litigeNonNull =
          (where["litigeDepuis"] as { not?: unknown } | undefined)?.not === null;
        return h.commissions.filter((c) => {
          if (where["apporteurId"] !== undefined && c["apporteurId"] !== where["apporteurId"])
            return false;
          if (where["parrainage"] !== undefined && c["parrainage"] !== where["parrainage"])
            return false;
          if (ids && !ids.includes(c["factureId"] as string)) return false;
          if (litigeNonNull && (c["litigeDepuis"] === null || c["litigeDepuis"] === undefined))
            return false;
          return true;
        });
      },
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const row = { id: `comm-${h.commissions.length + 1}`, ...data };
        h.commissions.push(row);
        return { id: row["id"] };
      },
    },
    activityLog: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        h.journal.push(data);
        return {};
      },
    },
  });
  const prisma = make();
  return {
    prisma: {
      ...prisma,
      $transaction: async (cb: (tx: unknown) => Promise<unknown>) => {
        if (h.erreurTransaction) throw h.erreurTransaction;
        return cb({ ...make(), $executeRaw: async () => 1 });
      },
    },
  };
});

import { refuserPrime, validerPrime, validerPrimeAction } from "../actions-primes-console";

beforeEach(remettreAZero);

describe("validerPrime : un clic, une commission", () => {
  it("succès : la prime passe `validee` et une commission prime_challenge est créée", async () => {
    const r = await validerPrime(PRIME, true);
    expect(r).toEqual({ ok: true });
    expect(h.prime["statut"]).toBe("validee");
    expect(h.prime["commissionId"]).toBe("comm-1");
    expect(h.prime["decideePar"]).toBe("adm-1");
    expect(h.commissions).toHaveLength(1);
    expect(h.commissions[0]).toMatchObject({
      apporteurId: APP,
      presentationId: null,
      factureId: PRIME,
      parrainage: false,
      activite: "prime_challenge",
      palier: `challenge:${CH}`,
      prixPublicHtCents: null,
      factureHtCents: 0,
      montantCents: 200_000,
      statut: "due",
      regleAppliquee: "prime_challenge",
      versionContrat: "2.8",
    });
    expect(h.journal).toHaveLength(1);
  });

  it("le recompte du clic reçoit le règlement du challenge", async () => {
    const { recompterPrime } = await import("../challenge-constat");
    vi.mocked(recompterPrime).mockClear();
    await validerPrime(PRIME, true);
    expect(recompterPrime).toHaveBeenCalledWith(
      expect.objectContaining({ reglement: REGLEMENT_ESSAI }),
      expect.any(String),
      expect.any(Boolean),
    );
  });

  it("le contrôle avant validation reçoit le règlement, l'apporteur et le jour", async () => {
    const { controlerComptage } = await import("../challenge-controle-comptage");
    vi.mocked(controlerComptage).mockClear();
    await validerPrime(PRIME, true);
    expect(controlerComptage).toHaveBeenCalledWith(
      expect.objectContaining({
        reglement: REGLEMENT_ESSAI,
        apporteurId: APP,
        preuves: h.recompte.preuves,
        aujourdhui: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      }),
    );
  });

  it("prix minimum non réglé : refus `prix_minimum`, rien n'est écrit", async () => {
    const { recompterPrime } = await import("../challenge-constat");
    const { PrixMinimumNonRegle } = await import("../challenge-reglages-defaut");
    vi.mocked(recompterPrime).mockRejectedValueOnce(new PrixMinimumNonRegle());
    const r = await validerPrime(PRIME, true);
    expect(r).toMatchObject({ ok: false, code: "prix_minimum" });
    expect(h.prime["statut"]).toBe("a_valider");
  });

  it("règlement à accepter, pas encore accepté → refus, rien n'est écrit", async () => {
    process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED = "true";
    h.challenge["acceptationRequise"] = true;
    h.challenge["reglement"] =
      `${h.challenge["reglement"]} Vous acceptez ce règlement dans votre espace avant le versement d’une prime.`;
    expect(await validerPrime(PRIME, true)).toMatchObject({
      ok: false,
      code: "reglement_non_accepte",
    });
    expect(h.commissions).toHaveLength(0);
    // Comme les autres refus du contrôle : motif sur la prime, trace au journal.
    expect(h.prime["motif"]).toContain("[contrôle] reglement_non_accepte");
    expect(h.journal).toHaveLength(1);
  });

  it("règlement accepté → la prime se valide", async () => {
    process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED = "true";
    h.challenge["acceptationRequise"] = true;
    h.challenge["reglement"] =
      `${h.challenge["reglement"]} Vous acceptez ce règlement dans votre espace avant le versement d’une prime.`;
    h.acceptation = { accepteLe: new Date("2026-12-02T00:00:00Z") };
    expect(await validerPrime(PRIME, true)).toEqual({ ok: true });
  });

  it("règlement publié sans cette demande, interrupteur allumé → aucun refus", async () => {
    process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED = "true";
    expect(await validerPrime(PRIME, true)).toEqual({ ok: true });
  });

  it("double clic : une seule commission, la seconde est refusée", async () => {
    expect(await validerPrime(PRIME, true)).toEqual({ ok: true });
    expect(await validerPrime(PRIME, true)).toMatchObject({ ok: false, code: "deja_decidee" });
    expect(h.commissions).toHaveLength(1);
  });

  it("vente retirée entre le recompte et l'écriture : rien n'est écrit (niveaux allumés seulement)", async () => {
    h.venteRetiree = true;
    process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED = "true";
    expect(await validerPrime(PRIME, true)).toMatchObject({ ok: false, code: "technique" });
    expect(h.commissions).toHaveLength(0);
    // Même réglage, vente non retirée : la prime se valide. Le refus vient donc bien de l'origine.
    h.venteRetiree = false;
    expect(await validerPrime(PRIME, true)).toEqual({ ok: true });
  });

  it("vente retirée, niveaux éteints : l'origine n'est pas regardée", async () => {
    h.venteRetiree = true;
    expect(await validerPrime(PRIME, true)).toEqual({ ok: true });
  });

  it("registre muet (indisponible ou introuvable) → refus, rien n'est écrit", async () => {
    h.registre = { ok: false };
    const r = await validerPrime(PRIME, true);
    expect(r).toMatchObject({ ok: false, code: "registre" });
    expect(h.prime["statut"]).toBe("a_valider");
    expect(h.commissions).toHaveLength(0);
  });

  it("sous le seuil au clic → refus", async () => {
    h.recompte = { nbJournees: 9, atteintLe: null, preuves: [] };
    const r = await validerPrime(PRIME, true);
    expect(r).toMatchObject({ ok: false, code: "sous_seuil" });
    expect(h.prime["statut"]).toBe("a_valider");
  });

  it("litige sur une commission retenue → refus", async () => {
    h.commissions.push({
      id: "c1",
      apporteurId: APP,
      parrainage: false,
      factureId: "F1",
      litigeDepuis: new Date("2026-12-22T10:00:00Z"),
    });
    const r = await validerPrime(PRIME, true);
    expect(r).toMatchObject({ ok: false, code: "litige" });
    expect(h.prime["statut"]).toBe("a_valider");
  });

  it("rôle `admin` sans `super_admin` → refus", async () => {
    h.role = "admin";
    const r = await validerPrime(PRIME, true);
    expect(r).toMatchObject({ ok: false, code: "role" });
    expect(h.commissions).toHaveLength(0);
  });

  it.each([
    ["le jour d'atteinte", "2026-12-15T00:00:00Z"],
    ["la veille de l'atteinte", "2026-12-14T00:00:00Z"],
  ])("contrat résilié %s → refus, rien n'est écrit", async (_cas, resilieAt) => {
    h.apporteur["resilieAt"] = new Date(resilieAt);
    const r = await validerPrime(PRIME, true);
    expect(r).toMatchObject({ ok: false, code: "contrat" });
    expect(h.prime["statut"]).toBe("a_valider");
    expect(h.commissions).toHaveLength(0);
    expect(h.journal).toHaveLength(0);
  });

  it("contrat résilié APRÈS le jour d'atteinte → la prime reste due", async () => {
    h.apporteur["resilieAt"] = new Date("2026-12-16T00:00:00Z");
    expect(await validerPrime(PRIME, true)).toEqual({ ok: true });
    expect(h.commissions).toHaveLength(1);
  });

  it("challenge archivé AVANT son premier jour → refus `challenge_annule`, rien n'est écrit", async () => {
    h.challenge["statut"] = "archive";
    h.challenge["archiveAt"] = new Date("2026-11-20T10:00:00Z");
    const r = await validerPrime(PRIME, true);
    expect(r).toMatchObject({ ok: false, code: "challenge_annule" });
    expect((r as { message: string }).message).toBe(
      "Ce challenge a été archivé avant de commencer : aucune prime n'est due.",
    );
    expect(h.prime["statut"]).toBe("a_valider");
    expect(h.commissions).toHaveLength(0);
    expect(h.journal).toHaveLength(0);
  });

  it("challenge archivé APRÈS son premier jour → la validation est acceptée (droit déjà né)", async () => {
    h.challenge["statut"] = "archive";
    h.challenge["archiveAt"] = new Date("2027-01-05T10:00:00Z");
    expect(await validerPrime(PRIME, true)).toEqual({ ok: true });
    expect(h.prime["statut"]).toBe("validee");
    expect(h.commissions).toHaveLength(1);
  });

  it("challenge en brouillon → « Prime introuvable », rien n'est écrit", async () => {
    h.challenge["statut"] = "brouillon";
    expect(await validerPrime(PRIME, true)).toMatchObject({ ok: false, code: "inconnu" });
    expect(h.commissions).toHaveLength(0);
  });

  it("seuil de vigilance franchi : la commission attend et les pièces sont demandées après la transaction", async () => {
    h.vigilance = { statut: "en_attente_vigilance", demander: true };
    expect(await validerPrime(PRIME, true)).toEqual({ ok: true });
    expect(h.commissions[0]).toMatchObject({ statut: "en_attente_vigilance" });
    expect(h.demandesVigilance).toEqual([[APP, "premiere"]]);
  });

  it("pas de demande de vigilance quand le seuil n'est pas franchi", async () => {
    h.vigilance = { statut: "due", demander: false };
    expect(await validerPrime(PRIME, true)).toEqual({ ok: true });
    expect(h.demandesVigilance).toHaveLength(0);
  });

  it("aucune demande de vigilance si la validation échoue avant la transaction", async () => {
    h.vigilance = { statut: "en_attente_vigilance", demander: true };
    h.recompte = { nbJournees: 9, atteintLe: null, preuves: [] };
    expect(await validerPrime(PRIME, true)).toMatchObject({ ok: false, code: "sous_seuil" });
    expect(h.demandesVigilance).toHaveLength(0);
  });

  it("journal d'audit : montant, commission et apporteur sont tracés", async () => {
    expect(await validerPrime(PRIME, true)).toEqual({ ok: true });
    expect(h.journal).toHaveLength(1);
    expect(h.journal[0]).toMatchObject({
      action: "challenge_prime.validee",
      targetId: PRIME,
      changes: {
        statut: "validee",
        challengeId: CH,
        apporteurId: APP,
        commissionId: "comm-1",
        montantCents: 200_000,
        nbJournees: 10,
      },
    });
  });

  it("course sérialisable (P2034) : le second clic reçoit « déjà décidée », pas « technique »", async () => {
    h.erreurTransaction = { code: "P2034" };
    const r = await validerPrime(PRIME, true);
    expect(r).toMatchObject({ ok: false, code: "deja_decidee" });
  });
});

describe("F7 : le litige se cherche sur la facture qui porte la commission", () => {
  const deuxFactures = () => {
    h.recompte = {
      nbJournees: 10,
      atteintLe: "2026-12-15",
      preuves: [
        {
          factureId: "F1", // acompte : la preuve affichée garde la première facture
          factureCleId: "F2", // solde : la commission est rangée ici
          numero: "FA-1",
          jourFacture: "2026-12-10",
          journees: 10,
          payeeIntegralementLe: "2026-12-20",
        },
      ],
    };
  };
  const litige = (factureId: string) => ({
    id: `c-${factureId}`,
    apporteurId: APP,
    parrainage: false,
    factureId,
    litigeDepuis: new Date("2026-12-22T10:00:00Z"),
  });

  it("contestation sur la commission du solde → refus `litige`", async () => {
    deuxFactures();
    h.commissions.push(litige("F2"));
    expect(await validerPrime(PRIME, true)).toMatchObject({ ok: false, code: "litige" });
    expect(h.prime["statut"]).toBe("a_valider");
  });

  it("même cas sans contestation → acceptée", async () => {
    deuxFactures();
    expect(await validerPrime(PRIME, true)).toEqual({ ok: true });
  });

  it("contestation sur une AUTRE commande du même apporteur → pas de refus", async () => {
    deuxFactures();
    h.commissions.push(litige("F9"));
    expect(await validerPrime(PRIME, true)).toEqual({ ok: true });
  });

  it("ancienne preuve sans `factureCleId` : repli sur `factureId`", async () => {
    h.commissions.push(litige("F1"));
    expect(await validerPrime(PRIME, true)).toMatchObject({ ok: false, code: "litige" });
  });
});

describe("F8 : le contrat se vérifie au jour du recompte", () => {
  const preuve = (jour: string) => [
    {
      factureId: "F1",
      numero: "FA-1",
      jourFacture: jour,
      journees: 10,
      payeeIntegralementLe: "2026-12-20",
    },
  ];

  it("jour enregistré le 10, recompte le 18, contrat résilié le 15 → refus `contrat`", async () => {
    h.prime["atteintLe"] = new Date("2026-12-10T00:00:00Z");
    h.recompte = { nbJournees: 10, atteintLe: "2026-12-18", preuves: preuve("2026-12-18") };
    h.apporteur["resilieAt"] = new Date("2026-12-15T00:00:00Z");
    expect(await validerPrime(PRIME, true)).toMatchObject({ ok: false, code: "contrat" });
    expect(h.prime["statut"]).toBe("a_valider");
    expect(h.commissions).toHaveLength(0);
  });

  it("jour enregistré le 18, recompte le 10, contrat signé le 12 → refus `contrat`", async () => {
    h.prime["atteintLe"] = new Date("2026-12-18T00:00:00Z");
    h.recompte = { nbJournees: 10, atteintLe: "2026-12-10", preuves: preuve("2026-12-10") };
    h.apporteur["signeParSocieteAt"] = new Date("2026-12-12T00:00:00Z");
    h.commandeLe = "2026-12-10";
    expect(await validerPrime(PRIME, true)).toMatchObject({ ok: false, code: "contrat" });
    expect(h.commissions).toHaveLength(0);
  });

  it("même cas, contrat signé le 9 → accepté", async () => {
    h.prime["atteintLe"] = new Date("2026-12-18T00:00:00Z");
    h.recompte = { nbJournees: 10, atteintLe: "2026-12-10", preuves: preuve("2026-12-10") };
    h.apporteur["signeParSocieteAt"] = new Date("2026-12-09T00:00:00Z");
    expect(await validerPrime(PRIME, true)).toEqual({ ok: true });
  });

  it("la prime reçoit les valeurs du recompte ; les anciennes sont dans la trace", async () => {
    const anciennesPreuves = [{ factureId: "FANCIEN" }];
    h.prime["atteintLe"] = new Date("2026-12-12T00:00:00Z");
    h.prime["nbJournees"] = 11;
    h.prime["preuves"] = anciennesPreuves;
    h.recompte = { nbJournees: 10, atteintLe: "2026-12-14", preuves: preuve("2026-12-14") };
    expect(await validerPrime(PRIME, true)).toEqual({ ok: true });
    expect(h.prime["atteintLe"]).toEqual(new Date("2026-12-14T00:00:00.000Z"));
    expect(h.prime["nbJournees"]).toBe(10);
    expect(h.prime["preuves"]).toEqual(preuve("2026-12-14"));
    expect(h.journal[0]).toMatchObject({
      action: "challenge_prime.validee",
      changes: {
        avant: {
          atteintLe: "2026-12-12T00:00:00.000Z",
          nbJournees: 11,
          preuves: anciennesPreuves,
        },
        atteintLe: "2026-12-14T00:00:00.000Z",
        nbJournees: 10,
      },
    });
  });
});

describe("contrat qui ne prévoit pas les primes", () => {
  it.each([
    [
      "version non couverte",
      { version: "2.9" },
      "contrat_primes",
      /^Mandat non accepté : .*avenant/,
    ],
    ["signature sans version", {}, "contrat_illisible", /^La version du contrat signé/],
    ["version illisible", { version: "deux" }, "contrat_illisible", /^La version du contrat signé/],
    ["aucune signature", null, "contrat_illisible", /^La version du contrat signé/],
  ])("%s → refus, rien n'est écrit", async (_cas, signature, code, message) => {
    h.apporteur["signatureApporteur"] = signature;
    h.vigilance = { statut: "en_attente_vigilance", demander: true };
    const r = await validerPrime(PRIME, true);
    expect(r).toEqual({ ok: false, code, message: expect.stringMatching(message) });
    expect(h.prime).toEqual(primeDefaut());
    expect(h.commissions).toHaveLength(0);
    expect(h.journal).toHaveLength(0);
    expect(h.demandesVigilance).toHaveLength(0);
  });
});

describe("avenant : c'est la version EN VIGUEUR au clic qui compte", () => {
  const avenant = (autres: Record<string, unknown> = {}) => ({
    apporteurId: APP,
    statut: "enregistre",
    enregistreAt: new Date("2026-01-05T09:00:00Z"),
    versionCible: "2.8",
    ...autres,
  });
  const signe26 = () => {
    h.apporteur["signatureApporteur"] = { version: "2.6" };
  };

  it("signé sans les primes, avenant enregistré et en vigueur → validation possible", async () => {
    signe26();
    h.avenants = [avenant()];
    expect(await validerPrime(PRIME, true)).toEqual({ ok: true });
    expect(h.prime["statut"]).toBe("validee");
    expect(h.commissions).toHaveLength(1);
    expect(h.commissions[0]).toMatchObject({ versionContrat: "2.6" });
  });

  it.each([
    ["proposé", { statut: "propose", enregistreAt: null }],
    ["accepté, pas encore enregistré", { statut: "accepte", enregistreAt: null }],
    ["décliné", { statut: "decline", enregistreAt: null }],
    ["à effet futur", { enregistreAt: new Date("2099-01-05T09:00:00Z") }],
    ["d'un AUTRE apporteur", { apporteurId: "a2000000-0000-4000-8000-000000000002" }],
  ])("avenant %s → refus `contrat_primes`, rien n'est écrit", async (_cas, autres) => {
    signe26();
    h.avenants = [avenant(autres)];
    expect(await validerPrime(PRIME, true)).toMatchObject({ ok: false, code: "contrat_primes" });
    expect(h.prime).toEqual(primeDefaut());
    expect(h.commissions).toHaveLength(0);
    expect(h.journal).toHaveLength(0);
  });

  it("version signée illisible : l'avenant ne la remplace pas", async () => {
    h.apporteur["signatureApporteur"] = { version: "deux" };
    h.avenants = [avenant()];
    expect(await validerPrime(PRIME, true)).toMatchObject({ ok: false, code: "contrat_illisible" });
    expect(h.commissions).toHaveLength(0);
  });

  it("lecture des avenants en échec → refus, même si la version signée couvre", async () => {
    h.erreurAvenants = true;
    expect(await validerPrime(PRIME, true)).toMatchObject({ ok: false, code: "technique" });
    expect(h.prime).toEqual(primeDefaut());
    expect(h.commissions).toHaveLength(0);
  });
});

describe("refuserPrime", () => {
  it("motif obligatoire, de 3 à 300 caractères", async () => {
    expect(await refuserPrime(PRIME, "ab")).toMatchObject({ ok: false, code: "motif" });
    expect(await refuserPrime(PRIME, "x".repeat(301))).toMatchObject({ ok: false, code: "motif" });
    expect(await refuserPrime(PRIME, "   ")).toMatchObject({ ok: false, code: "motif" });
    expect(h.prime["statut"]).toBe("a_valider");
  });

  it("refus d'une prime `a_valider` : motif conservé, décision tracée", async () => {
    const r = await refuserPrime(PRIME, "Recompte sous le seuil.");
    expect(r).toEqual({ ok: true });
    expect(h.prime["statut"]).toBe("refusee");
    expect(h.prime["motif"]).toBe("Recompte sous le seuil.");
    expect(h.journal).toHaveLength(1);
  });
});

describe("contrôle de comptage (CH-38)", () => {
  it.each(["rapport_non_date", "attente_rapport", "lien_client"])(
    "%s : refus, aucune commission, la prime reste à valider avec le motif",
    async (code) => {
      remettreAZero();
      h.controle = code;
      expect(await validerPrime(PRIME, true)).toMatchObject({ ok: false, code });
      expect(h.commissions).toHaveLength(0);
      expect(h.prime["statut"]).toBe("a_valider");
      expect(h.prime["motif"]).toMatch(/^\[contrôle\]/);
    },
  );
});

describe("origine contrôlée à la main", () => {
  it("sans la case : refus, rien n'est écrit ; avec : validée et tracée", async () => {
    remettreAZero();
    expect(await validerPrime(PRIME)).toMatchObject({
      ok: false,
      code: "origine_non_controlee",
    });
    expect(h.commissions).toHaveLength(0);
    expect(await validerPrime(PRIME, true)).toEqual({ ok: true });
    expect(JSON.stringify(h.journal)).toContain("origineControleeALaMain");
  });
});

describe("adresse ou domaine en commun avec un client : vérifié et écrit par une personne", () => {
  const trace = () => JSON.stringify(h.journal);
  it("sans phrase : refus, et le motif garde le code pour la page", async () => {
    h.controle = "lien_client";
    expect(await validerPrime(PRIME, true, " ")).toMatchObject({ ok: false, code: "lien_client" });
    expect(String(h.prime["motif"])).toMatch(/^\[contrôle\] lien_client : /);
    expect(h.commissions).toHaveLength(0);
  });
  it("avec une phrase : validée, et la phrase est au journal", async () => {
    h.controle = "lien_client";
    const r = await validerPrime(PRIME, true, "Même centre d'affaires, SIREN différents");
    expect(r).toEqual({ ok: true });
    expect(h.commissions).toHaveLength(1);
    expect(trace()).toContain('"lienClientVerifie":"Même centre d\'affaires, SIREN différents"');
  });
  it.each(["rapport_non_date", "attente_rapport", "demande_en_cours"])(
    "%s : une phrase ne passe pas outre",
    async (code) => {
      h.controle = code;
      expect(await validerPrime(PRIME, true, "vérifié")).toMatchObject({ ok: false, code });
      expect(h.commissions).toHaveLength(0);
    },
  );
  it("sans lien trouvé, une phrase envoyée n'est pas tracée", async () => {
    expect(await validerPrime(PRIME, true, "rien à dire")).toEqual({ ok: true });
    expect(trace()).not.toContain("lienClientVerifie");
  });
});

describe("validerPrimeAction : ce que le formulaire envoie arrive au contrôle", () => {
  const envoyer = async (champs: Record<string, string>) => {
    const fd = new FormData();
    for (const [k, v] of Object.entries({
      id: PRIME,
      challengeId: CH,
      montant: "200000",
      ...champs,
    }))
      fd.set(k, v);
    return validerPrimeAction(fd).then(
      () => "",
      (e: Error) => e.message,
    );
  };
  it("sans la case : redirection avec l'erreur, aucune commission", async () => {
    expect(await envoyer({})).toContain("?erreur=origine_non_controlee");
    expect(h.commissions).toHaveLength(0);
  });
  it("avec la case : validée", async () => {
    expect(await envoyer({ origine: "on" })).toContain("?retour=validee");
    expect(h.commissions).toHaveLength(1);
  });
  it("la phrase sur le lien est transmise", async () => {
    h.controle = "lien_client";
    expect(await envoyer({ origine: "on" })).toContain("?erreur=lien_client");
    expect(await envoyer({ origine: "on", lien: "Domiciliation commune" })).toContain(
      "?retour=validee",
    );
  });
});
