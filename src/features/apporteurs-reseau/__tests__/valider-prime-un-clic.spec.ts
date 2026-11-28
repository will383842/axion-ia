// PR J (fiche 2464) : valider une prime de challenge en un clic. Une prime `a_valider` devient
// `validee` et une `CommissionApporteur` `prime_challenge` est créée dans la même transaction ;
// deux clics n'en créent qu'une ; registre muet, recompte sous le seuil, litige et rôle `admin`
// refusent. Données FICTIVES (aucun nom d'apporteur réel).
import { beforeEach, describe, expect, it, vi } from "vitest";

const PRIME = "9c1d0f3a-2b4e-4c8a-8f55-3a7e6d5c4b21";
const CH = "5b0c7e0e-6f0e-4d57-9a64-0d9d6b1f4a10";
const APP = "a1000000-0000-4000-8000-000000000001";

const h = vi.hoisted(() => ({
  role: "super_admin" as string | undefined,
  user: true,
  registre: {} as { ok: boolean; entreprise?: { active: boolean } },
  recompte: {} as {
    nbJournees: number;
    atteintLe: string | null;
    preuves: Array<Record<string, unknown>>;
  },
  vigilance: {} as { statut: "due" | "en_attente_vigilance"; demander: boolean },
  siret: null as string | null,
  prime: {} as Record<string, unknown>,
  challenge: {} as Record<string, unknown>,
  apporteur: {} as Record<string, unknown>,
  commissions: [] as Array<Record<string, unknown>>,
  journal: [] as Array<Record<string, unknown>>,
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
  h.prime = primeDefaut();
  h.challenge = {
    id: CH,
    debutLe: new Date("2026-12-01T00:00:00Z"),
    finLe: new Date("2026-12-31T00:00:00Z"),
    paiementJusquAu: new Date("2027-03-31T00:00:00Z"),
    seuil: 10,
    primeHtCents: 200_000,
    statut: "publie",
  };
  h.apporteur = {
    id: APP,
    siren: "123456789",
    signatureApporteur: { version: "2.8" },
    signeParSocieteAt: new Date("2026-12-01T00:00:00Z"),
  };
  h.commissions = [];
  h.journal = [];
};

vi.mock("@/auth", () => ({
  auth: async () => (h.user ? { user: { id: "adm-1", role: h.role } } : null),
}));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("../annuaire", () => ({
  lireEntrepriseParSiren: vi.fn(async () => h.registre),
  lireRegistre: vi.fn(async () => h.registre),
}));
vi.mock("../siret-apporteur", () => ({ siretDe: vi.fn(async () => h.siret) }));
vi.mock("../challenge-constat", () => ({ recompterPrime: vi.fn(async () => h.recompte) }));
vi.mock("../commissions", () => ({ statutApresVigilance: vi.fn(async () => h.vigilance) }));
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
      $transaction: async (cb: (tx: unknown) => Promise<unknown>) => cb(make()),
    },
  };
});

import { refuserPrime, validerPrime } from "../actions-primes-console";

beforeEach(remettreAZero);

describe("validerPrime : un clic, une commission", () => {
  it("succès : la prime passe `validee` et une commission prime_challenge est créée", async () => {
    const r = await validerPrime(PRIME);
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

  it("double clic : une seule commission, la seconde est refusée", async () => {
    expect(await validerPrime(PRIME)).toEqual({ ok: true });
    expect(await validerPrime(PRIME)).toMatchObject({ ok: false, code: "deja_decidee" });
    expect(h.commissions).toHaveLength(1);
  });

  it("registre muet (indisponible ou introuvable) → refus, rien n'est écrit", async () => {
    h.registre = { ok: false };
    const r = await validerPrime(PRIME);
    expect(r).toMatchObject({ ok: false, code: "registre" });
    expect(h.prime["statut"]).toBe("a_valider");
    expect(h.commissions).toHaveLength(0);
  });

  it("sous le seuil au clic → refus", async () => {
    h.recompte = { nbJournees: 9, atteintLe: null, preuves: [] };
    const r = await validerPrime(PRIME);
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
    const r = await validerPrime(PRIME);
    expect(r).toMatchObject({ ok: false, code: "litige" });
    expect(h.prime["statut"]).toBe("a_valider");
  });

  it("rôle `admin` sans `super_admin` → refus", async () => {
    h.role = "admin";
    const r = await validerPrime(PRIME);
    expect(r).toMatchObject({ ok: false, code: "role" });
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
