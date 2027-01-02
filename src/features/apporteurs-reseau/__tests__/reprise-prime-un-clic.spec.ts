// F4 (plan primes-corrections) : confirmer la reprise d'une prime « à reprendre », ou la garder.
// L'argent suit la règle des commissions, avec les fonctions déjà en service. Données FICTIVES.
import { beforeEach, describe, expect, it, vi } from "vitest";

const PRIME = "9c1d0f3a-2b4e-4c8a-8f55-3a7e6d5c4b21";
const CH = "5b0c7e0e-6f0e-4d57-9a64-0d9d6b1f4a10";
const APP = "a1000000-0000-4000-8000-000000000001";
const COM = "c0000000-0000-4000-8000-000000000001";

const REGLEMENT_ESSAI = "Une Journée compte si son prix net facturé est d’au moins 700 € HT.";

const h = vi.hoisted(() => ({
  role: "super_admin" as string | undefined,
  user: true,
  recompte: {} as { nbJournees: number; atteintLe: string | null; preuves: unknown[] },
  reglement: "",
  /** Jour de la commande, par facture. */
  commandes: {} as Record<string, string>,
  prime: {} as Record<string, unknown>,
  commission: {} as Record<string, unknown>,
  journal: [] as Array<Record<string, unknown>>,
  appels: [] as Array<{ fn: string; args: unknown[] }>,
  reponse: {} as Record<string, unknown>,
  maintenant: new Date("2027-01-10T10:00:00Z"),
  file: Promise.resolve() as Promise<void>,
  /** Pause dans les mouvements d'argent : sans verrou, l'autre geste s'y glisse. */
  pause: false,
  /** Ligne de reprise déjà posée sur la commission (échec partiel d'une confirmation). */
  repriseLiee: null as { id: string } | null,
  /** Lot choisi à la place du virement (lot 5-G1), s'il y en a un. */
  lot: null as Record<string, unknown> | null,
}));

const remettreAZero = () => {
  process.env.APPORTEUR_CHALLENGES_CONSOLE_ENABLED = "true";
  process.env.APPORTEUR_CHALLENGES_PRIMES_ENABLED = "true";
  h.role = "super_admin";
  h.user = true;
  h.recompte = { nbJournees: 0, atteintLe: null, preuves: [] };
  h.reglement = REGLEMENT_ESSAI;
  h.commandes = {};
  h.prime = {
    id: PRIME,
    challengeId: CH,
    apporteurId: APP,
    statut: "a_reprendre",
    atteintLe: new Date("2026-12-15T00:00:00Z"),
    nbJournees: 10,
    preuves: [],
    commissionId: COM,
    decideePar: null,
    decideeAt: null,
    motif: null,
    majAt: new Date("2027-01-02T07:00:00Z"),
  };
  h.commission = {
    id: COM,
    apporteurId: APP,
    statut: "due",
    montantCents: 200_000,
    autofactureNumero: null,
    autofactureEmiseAt: null,
    verseeAt: null,
    parrainage: false,
    litigeDepuis: new Date("2027-01-02T07:00:00Z"),
    litigeMotif: "[prime à reprendre] attente",
  };
  h.journal = [];
  h.appels = [];
  h.reponse = {};
  h.file = Promise.resolve();
  h.pause = false;
  h.repriseLiee = null;
  h.lot = null;
};
// Les horloges sont fausses ici : on cède la main par micro-tâches, pas par `setTimeout`.
const cede = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};

const appel = (fn: string) => h.appels.filter((a) => a.fn === fn);

vi.mock("@/auth", () => ({
  auth: async () => (h.user ? { user: { id: "adm-1", role: h.role } } : null),
}));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(url);
  },
}));
vi.mock("../facture-recue-lecture", () => ({ retirerFactureRecue: vi.fn(async () => true) }));
vi.mock("../challenge-constat", () => ({
  verrouDesVentes: vi.fn(async () => {}),
  recompterPrime: vi.fn(async () => h.recompte),
  constaterChallengesAvecEtat: vi.fn(),
  leverGelPrime: vi.fn(async (...args: unknown[]) => {
    h.appels.push({ fn: "leverGelPrime", args });
    if (h.pause) await cede();
    if (String(h.commission["litigeMotif"] ?? "").startsWith("[prime à reprendre]")) {
      h.commission["litigeDepuis"] = null;
      h.commission["litigeMotif"] = null;
    }
  }),
}));
vi.mock("../ajustement", () => ({
  annulerCommission: vi.fn(async (...args: unknown[]) => {
    h.appels.push({ fn: "annulerCommission", args });
    if (h.pause) await cede();
    h.commission["statut"] = "annulee";
    return h.reponse["annuler"] ?? { ok: true };
  }),
}));
vi.mock("../manquement", () => ({
  retenir: vi.fn(async (...args: unknown[]) => {
    h.appels.push({ fn: "retenir", args });
    return (
      h.reponse["retenir"] ?? { ok: true, numero: "AV-1", avoir: { r2Key: "k", filename: "f" } }
    );
  }),
}));
vi.mock("../resiliation", () => ({
  enregistrerReprise: vi.fn(async (...args: unknown[]) => {
    h.appels.push({ fn: "enregistrerReprise", args });
    return h.reponse["reprise"] ?? { ok: true, message: "ok", repriseId: "rep-1" };
  }),
  verifierReprise: vi.fn(),
  PREFIXE_PALIER_REPRISE: "reprise-de:",
}));
vi.mock("../avoir-client", () => ({
  prevenirAjustement: vi.fn(async (...args: unknown[]) => {
    h.appels.push({ fn: "prevenirAjustement", args });
  }),
  prevenirRetenue: vi.fn(async (...args: unknown[]) => {
    h.appels.push({ fn: "prevenirRetenue", args });
  }),
}));
vi.mock("@/lib/prisma", () => {
  const prisma = {
    // Le verrou de prime : une vraie file d'attente (un seul `$transaction` à la fois), comme le
    // verrou consultatif de Postgres ; `tx` voit les mêmes tables que le client.
    $transaction: async <T>(travail: (tx: unknown) => Promise<T>): Promise<T> => {
      const precedent = h.file;
      let libere!: () => void;
      h.file = new Promise<void>((r) => (libere = r));
      await precedent;
      try {
        return await travail(prisma);
      } finally {
        libere();
      }
    },
    $executeRaw: async () => 1,
    challengePrimeVersement: { findMany: async () => [] },
    challengePrime: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        where.id === h.prime["id"] ? h.prime : null,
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
    challengeRemiseLot: {
      findFirst: async ({ where }: { where: { statut: string } }) =>
        h.lot?.["statut"] === where.statut ? h.lot : null,
      updateMany: async ({
        where,
        data,
      }: {
        where: { statut: string };
        data: Record<string, unknown>;
      }) => {
        if (h.lot?.["statut"] !== where.statut) return { count: 0 };
        Object.assign(h.lot, data);
        return { count: 1 };
      },
    },
    challengeApporteur: {
      findUnique: async () => ({
        id: CH,
        debutLe: new Date("2026-12-01T00:00:00Z"),
        finLe: new Date("2026-12-31T00:00:00Z"),
        paiementJusquAu: new Date("2027-03-31T00:00:00Z"),
        seuil: 10,
        primeHtCents: 200_000,
        statut: "publie",
        archiveAt: null,
        reglement: h.reglement,
      }),
    },
    apporteurReseau: {
      findUnique: async () => ({
        signeParSocieteAt: new Date("2026-12-05T10:00:00Z"),
        resilieAt: null,
      }),
    },
    factureFormation: {
      findMany: async ({ where }: { where: { id: { in: string[] } } }) =>
        where.id.in.map((id) => ({
          id,
          emiseAt: null,
          devis: { acceptedAt: new Date(`${h.commandes[id]}T10:00:00Z`) },
        })),
    },
    commissionApporteur: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        where.id === h.commission["id"] ? { ...h.commission } : null,
      findFirst: async () => h.repriseLiee,
    },
    activityLog: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        h.journal.push(data);
        return {};
      },
    },
  };
  return { prisma };
});

import {
  confirmerReprisePrime,
  confirmerReprisePrimeAction,
  reprendrePrimePourFraude,
  garderPrime,
} from "../actions-primes-console";

beforeEach(() => {
  remettreAZero();
  vi.useFakeTimers();
  vi.setSystemTime(h.maintenant);
});

describe("confirmer la reprise d'une prime", () => {
  it.each([
    ["AXI-FRA-2027-0001", "reprise_facture"],
    [null, "reprise"],
  ])("adresse de retour, pièce %s : retour=%s", async (numero, retour) => {
    h.commission["autofactureNumero"] = numero;
    const fd = new FormData();
    fd.set("challengeId", CH);
    fd.set("id", PRIME);
    fd.set("motif", "client remboursé");
    await expect(confirmerReprisePrimeAction(fd)).rejects.toThrow(
      new RegExp(`[?]retour=${retour}$`),
    );
  });

  it("1. commission pas encore facturée : annulerCommission, prime « reprise »", async () => {
    const r = await confirmerReprisePrime(PRIME, "client remboursé");
    expect(r.ok).toBe(true);
    expect(appel("annulerCommission")).toHaveLength(1);
    expect(appel("annulerCommission")[0]!.args[0]).toBe(COM);
    expect(h.prime["statut"]).toBe("reprise");
    expect(h.prime["motif"]).toBe("client remboursé");
    expect(h.prime["decideePar"]).toBe("adm-1");
    expect(h.prime["decideeAt"]).toBeInstanceOf(Date);
    expect(appel("prevenirAjustement")).toHaveLength(1);
    expect(h.journal.some((j) => j["action"] === "challenge_prime.reprise")).toBe(true);
  });

  it("2. commission facturée, pas virée : retenir (avoir d'autofacture du montant entier)", async () => {
    h.commission["autofactureNumero"] = "AF-1";
    const r = await confirmerReprisePrime(PRIME, "client remboursé");
    expect(r.ok).toBe(true);
    expect(appel("retenir")).toHaveLength(1);
    expect((appel("retenir")[0]!.args[0] as { montantCents: number }).montantCents).toBe(200_000);
    expect(appel("annulerCommission")).toHaveLength(0);
    expect(appel("prevenirRetenue")).toHaveLength(1);
    expect(h.prime["statut"]).toBe("reprise");
  });

  it("3. commission virée, fraude : enregistrerReprise du montant entier, daté du passage à reprendre", async () => {
    h.commission["statut"] = "versee";
    h.commission["autofactureNumero"] = "AF-1";
    h.commission["verseeAt"] = new Date("2027-01-01T00:00:00Z");
    const r = await reprendrePrimePourFraude(PRIME, "client remboursé");
    expect(r.ok).toBe(true);
    const e = appel("enregistrerReprise")[0]!.args[0] as {
      commissionId: string;
      demandeeCents: number;
      annulationLe: Date;
    };
    expect(e.commissionId).toBe(COM);
    expect(e.demandeeCents).toBe(200_000);
    expect(e.annulationLe.toISOString()).toBe("2027-01-02T07:00:00.000Z");
    expect(appel("prevenirAjustement")).toHaveLength(0);
    expect(h.prime["statut"]).toBe("reprise");
  });

  it("4. plus de 24 mois : refus avec le message de la règle, prime inchangée", async () => {
    h.commission["statut"] = "versee";
    h.reponse["reprise"] = {
      ok: false,
      message: "Plus de vingt-quatre mois depuis l'annulation : reprise impossible (art. 4.5).",
    };
    const r = await reprendrePrimePourFraude(PRIME, "client remboursé");
    expect(r).toMatchObject({
      ok: false,
      message: "Plus de vingt-quatre mois depuis l'annulation : reprise impossible (art. 4.5).",
    });
    expect(h.prime["statut"]).toBe("a_reprendre");
    expect(appel("prevenirAjustement")).toHaveLength(0);
  });

  it("5. le compte est remonté au clic : refus, aucun mouvement d'argent", async () => {
    h.recompte = { nbJournees: 10, atteintLe: "2026-12-15", preuves: [{ factureId: "F1" }] };
    const r = await confirmerReprisePrime(PRIME, "client remboursé");
    expect(r).toMatchObject({
      ok: false,
      message: "Le compte a remonté : la prime est de nouveau due.",
    });
    expect(h.appels.filter((a) => a.fn !== "leverGelPrime")).toHaveLength(0);
    expect(h.prime["statut"]).toBe("a_reprendre");
  });

  it("5 bis. compte tenu par une commande signée avant le contrat : la reprise est possible", async () => {
    h.reglement = "Votre contrat doit être en cours le jour où le client signe la commande.";
    const preuve = (factureId: string, journees: number) => ({
      factureId,
      numero: factureId,
      jourFacture: "2026-12-15",
      journees,
      payeeIntegralementLe: "2026-12-20",
    });
    h.commandes = { F1: "2026-12-04", F2: "2026-12-06" };
    h.recompte = {
      nbJournees: 10,
      atteintLe: "2026-12-15",
      preuves: [preuve("F1", 1), preuve("F2", 9)],
    };
    expect(await confirmerReprisePrime(PRIME, "client remboursé")).toEqual({ ok: true });
    expect(h.prime["statut"]).toBe("reprise");
  });

  it("le recompte du clic reçoit le règlement du challenge", async () => {
    const { recompterPrime } = await import("../challenge-constat");
    vi.mocked(recompterPrime).mockClear();
    await confirmerReprisePrime(PRIME, "remboursement");
    expect(recompterPrime).toHaveBeenCalledWith(
      expect.objectContaining({ reglement: REGLEMENT_ESSAI }),
      expect.any(String),
      expect.any(Boolean),
    );
  });

  it("prix minimum non réglé : refus `prix_minimum`, rien n'est écrit", async () => {
    const { recompterPrime } = await import("../challenge-constat");
    const { PrixMinimumNonRegle } = await import("../challenge-reglages-defaut");
    vi.mocked(recompterPrime).mockRejectedValueOnce(new PrixMinimumNonRegle());
    const r = await confirmerReprisePrime(PRIME, "remboursement");
    expect(r).toMatchObject({ ok: false, code: "prix_minimum" });
    expect(h.prime["statut"]).toBe("a_reprendre");
  });

  it("6. double clic : une seule annulation", async () => {
    await confirmerReprisePrime(PRIME, "client remboursé");
    const r2 = await confirmerReprisePrime(PRIME, "client remboursé");
    expect(r2).toMatchObject({ ok: false, code: "deja_decidee" });
    expect(appel("annulerCommission")).toHaveLength(1);
  });

  it("échec de la fonction d'argent : la prime reste à reprendre, message tel quel", async () => {
    h.reponse["annuler"] = { ok: false, message: "La commission a changé entre-temps." };
    const r = await confirmerReprisePrime(PRIME, "client remboursé");
    expect(r).toMatchObject({ ok: false, message: "La commission a changé entre-temps." });
    expect(h.prime["statut"]).toBe("a_reprendre");
  });

  it("commission déjà annulée : la prime passe à reprise sans nouveau mouvement d'argent", async () => {
    h.commission["statut"] = "annulee";
    const r = await confirmerReprisePrime(PRIME, "client remboursé");
    expect(r.ok).toBe(true);
    expect(h.appels).toHaveLength(0);
    expect(h.prime["statut"]).toBe("reprise");
  });

  it("8. sans le rôle valider_prime : refus, rien n'est écrit", async () => {
    h.role = "admin";
    const r = await confirmerReprisePrime(PRIME, "client remboursé");
    expect(r).toMatchObject({ ok: false, code: "role" });
    expect(h.appels).toHaveLength(0);
    expect(h.prime["statut"]).toBe("a_reprendre");
  });

  it("une prime qui n'est pas « à reprendre » est refusée", async () => {
    h.prime["statut"] = "validee";
    const r = await confirmerReprisePrime(PRIME, "client remboursé");
    expect(r).toMatchObject({ ok: false, code: "deja_decidee" });
    expect(h.appels).toHaveLength(0);
  });

  it("motif de 3 à 300 caractères obligatoire", async () => {
    expect(await confirmerReprisePrime(PRIME, "ab")).toMatchObject({ ok: false, code: "motif" });
    expect(await confirmerReprisePrime(PRIME, "x".repeat(301))).toMatchObject({
      ok: false,
      code: "motif",
    });
    expect(h.appels).toHaveLength(0);
  });
});

describe("garder la prime", () => {
  it("7. motif obligatoire, prime « validee » avec le préfixe, gel automatique levé, trace", async () => {
    const r = await garderPrime(PRIME, "geste commercial décidé");
    expect(r.ok).toBe(true);
    expect(h.prime["statut"]).toBe("validee");
    expect(h.prime["motif"]).toBe("[reprise abandonnée] geste commercial décidé");
    expect(h.prime["decideePar"]).toBe("adm-1");
    expect(appel("leverGelPrime")).toHaveLength(1);
    expect(h.commission["litigeDepuis"]).toBeNull();
    expect(h.journal.some((j) => j["action"] === "challenge_prime.gardee")).toBe(true);
    expect(h.appels.filter((a) => a.fn === "annulerCommission")).toHaveLength(0);
  });

  it("le motif complet tient dans 300 caractères", async () => {
    await garderPrime(PRIME, "x".repeat(300));
    expect((h.prime["motif"] as string).length).toBeLessThanOrEqual(300);
  });

  it("refuse sans motif ou sans le rôle, sans rien changer", async () => {
    expect(await garderPrime(PRIME, " ")).toMatchObject({ ok: false, code: "motif" });
    h.role = "admin";
    expect(await garderPrime(PRIME, "geste commercial")).toMatchObject({ ok: false, code: "role" });
    expect(h.prime["statut"]).toBe("a_reprendre");
    expect(appel("leverGelPrime")).toHaveLength(0);
  });
});

describe("garder et confirmer la reprise, lancés à la même seconde", () => {
  // Qui passe le verrou le premier dépend de l'ordre d'arrivée : les deux issues sont admises,
  // mais UNE SEULE décision aboutit, et l'argent suit toujours la décision gagnante.
  for (const ordre of ["garder d'abord", "confirmer d'abord"] as const) {
    it(`${ordre} : une seule décision, jamais une prime gardée à commission annulée`, async () => {
      h.pause = true;
      const lancerGarder = () => garderPrime(PRIME, "le client a payé");
      const lancerConfirmer = () => confirmerReprisePrime(PRIME, "client remboursé");
      const [g, c] =
        ordre === "garder d'abord"
          ? await Promise.all([lancerGarder(), lancerConfirmer()])
          : await Promise.all([lancerConfirmer(), lancerGarder()]).then(([c2, g2]) => [g2, c2]);
      expect([g!.ok, c!.ok].filter(Boolean)).toHaveLength(1);
      if (g!.ok) {
        // Prime gardée : AUCUN mouvement d'argent n'a eu lieu.
        expect(h.prime["statut"]).toBe("validee");
        expect(h.commission["statut"]).toBe("due");
        expect(appel("annulerCommission")).toHaveLength(0);
        expect(h.journal.some((j) => j["action"] === "challenge_prime.reprise")).toBe(false);
      } else {
        // Reprise confirmée : la commission est annulée, le gel n'a pas été touché par « garder ».
        expect(h.prime["statut"]).toBe("reprise");
        expect(h.commission["statut"]).toBe("annulee");
        expect(appel("leverGelPrime")).toHaveLength(0);
        expect(h.journal.some((j) => j["action"] === "challenge_prime.gardee")).toBe(false);
      }
      const incoherente = h.prime["statut"] === "validee" && h.commission["statut"] === "annulee";
      expect(incoherente).toBe(false);
    });
  }
});

describe("échec partiel : l'argent a bougé, la prime est restée « à reprendre »", () => {
  it("garder est refusé, avec un message clair, si la commission est annulée", async () => {
    h.commission["statut"] = "annulee";
    const r = await garderPrime(PRIME, "geste commercial");
    expect(r).toMatchObject({ ok: false, code: "commission_non_gardable" });
    expect(r.ok === false && r.message).toContain("plus gardable");
    expect(h.prime["statut"]).toBe("a_reprendre");
    expect(appel("leverGelPrime")).toHaveLength(0);
  });

  it("garder est refusé si la commission est retenue", async () => {
    h.commission["statut"] = "retenue";
    expect(await garderPrime(PRIME, "geste commercial")).toMatchObject({
      ok: false,
      code: "commission_non_gardable",
    });
    expect(h.prime["statut"]).toBe("a_reprendre");
  });

  it("garder est refusé si la commission versée a déjà une reprise liée", async () => {
    h.commission["statut"] = "versee";
    h.repriseLiee = { id: "rep-1" };
    expect(await garderPrime(PRIME, "geste commercial")).toMatchObject({
      ok: false,
      code: "commission_non_gardable",
    });
    expect(h.prime["statut"]).toBe("a_reprendre");
    expect(appel("leverGelPrime")).toHaveLength(0);
  });

  it("garder reste possible sur une commission versée sans reprise", async () => {
    h.commission["statut"] = "versee";
    expect((await garderPrime(PRIME, "geste commercial")).ok).toBe(true);
    expect(h.prime["statut"]).toBe("validee");
  });

  it("confirmer rejoué : reprise déjà posée, jamais une seconde, et la prime se termine", async () => {
    h.commission["statut"] = "versee";
    h.repriseLiee = { id: "rep-1" };
    const r = await confirmerReprisePrime(PRIME, "client remboursé");
    expect(r.ok).toBe(true);
    expect(appel("enregistrerReprise")).toHaveLength(0);
    expect(h.prime["statut"]).toBe("reprise");
  });

  it("une panne de l'e-mail d'avis n'empêche pas d'écrire le statut (reprise)", async () => {
    const { prevenirAjustement } = await import("../avoir-client");
    vi.mocked(prevenirAjustement).mockRejectedValueOnce(new Error("relais en panne"));
    h.commission["statut"] = "versee";
    h.repriseLiee = { id: "rep-1" };
    const r = await confirmerReprisePrime(PRIME, "client remboursé");
    expect(r.ok).toBe(true);
    expect(h.prime["statut"]).toBe("reprise");
  });

  it("une panne de l'e-mail d'avis n'empêche pas d'écrire le statut (annulation)", async () => {
    const { prevenirAjustement } = await import("../avoir-client");
    vi.mocked(prevenirAjustement).mockRejectedValueOnce(new Error("relais en panne"));
    const r = await confirmerReprisePrime(PRIME, "client remboursé");
    expect(r.ok).toBe(true);
    expect(h.prime["statut"]).toBe("reprise");
  });

  it("une panne de l'e-mail d'avis n'empêche pas d'écrire le statut (retenue)", async () => {
    const { prevenirRetenue } = await import("../avoir-client");
    vi.mocked(prevenirRetenue).mockRejectedValueOnce(new Error("relais en panne"));
    h.commission["autofactureNumero"] = "AF-1";
    const r = await confirmerReprisePrime(PRIME, "client remboursé");
    expect(r.ok).toBe(true);
    expect(h.prime["statut"]).toBe("reprise");
  });
});

describe("prime versée acquise (CH-23)", () => {
  it("confirmer la reprise d'une prime virée est refusé, aucun mouvement d'argent", async () => {
    h.commission["statut"] = "versee";
    expect(await confirmerReprisePrime(PRIME, "remboursement")).toMatchObject({
      ok: false,
      code: "prime_acquise",
    });
    expect(h.prime["statut"]).toBe("a_reprendre");
  });
  it("la fraude ne vise qu'une prime virée", async () => {
    expect(await reprendrePrimePourFraude(PRIME, "faux documents")).toMatchObject({
      ok: false,
      code: "pas_versee",
    });
  });
  it("la fraude exige un motif et le super administrateur", async () => {
    h.commission["statut"] = "versee";
    expect(await reprendrePrimePourFraude(PRIME, " ")).toMatchObject({ code: "motif" });
    h.role = "admin";
    expect(await reprendrePrimePourFraude(PRIME, "faux documents")).toMatchObject({
      code: "role",
    });
    expect(h.prime["statut"]).toBe("a_reprendre");
  });
  it("fraude : l'argent est repris, l'e-mail qui parle d'un avoir du client ne part pas", async () => {
    h.commission["statut"] = "versee";
    expect(await reprendrePrimePourFraude(PRIME, "faux documents")).toEqual({ ok: true });
    expect(appel("enregistrerReprise")).toHaveLength(1);
    expect(appel("prevenirAjustement")).toHaveLength(0);
    expect(h.prime["statut"]).toBe("reprise");
  });
});

describe("reprise d'une prime réglée en lot (lot 5-G1)", () => {
  it("lot pas encore commandé : refusé avec le motif de la reprise", async () => {
    h.lot = { id: "L1", statut: "lot_a_commander" };
    expect((await confirmerReprisePrime(PRIME, "client remboursé")).ok).toBe(true);
    expect(h.lot).toMatchObject({ statut: "refuse", motif: "client remboursé" });
  });

  it("lot commandé pas encore réglé : reprise refusée, rien ne bouge", async () => {
    h.lot = { id: "L1", statut: "commande" };
    expect(await confirmerReprisePrime(PRIME, "client remboursé")).toMatchObject({
      ok: false,
      code: "lot_commande",
    });
    expect(h.prime["statut"]).toBe("a_reprendre");
    expect(appel("annulerCommission")).toHaveLength(0);
  });
});
