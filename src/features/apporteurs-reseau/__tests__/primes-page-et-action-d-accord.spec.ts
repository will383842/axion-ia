// Challenges d'apporteurs : la page des primes et l'action « Valider » jugent le contrat avec la
// même garde. Pour chaque cas, bouton désactivé ⇔ refus au clic. Données FICTIVES.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const PRIME = "9c1d0f3a-2b4e-4c8a-8f55-3a7e6d5c4b21";
const CH = "5b0c7e0e-6f0e-4d57-9a64-0d9d6b1f4a10";
const APP = "a1000000-0000-4000-8000-000000000001";

const h = vi.hoisted(() => ({
  signature: null as unknown,
  avenants: [] as Array<Record<string, unknown>>,
  erreurAvenants: false,
}));

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ notFound: vi.fn(), redirect: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "adm-1", role: "super_admin" } }) }));
vi.mock("@/features/dossier-client/acces", () => ({
  gardeLectureEchanges: async () => ({ autorise: true, role: "super_admin" }),
}));
vi.mock("../challenge-donnees", () => ({
  lireChallenge: async () => ({ id: CH, titre: "Challenge fictif", finLe: "2026-12-31" }),
}));
vi.mock("../interrupteur-challenges-console", () => ({ challengesConsoleActifs: () => true }));
vi.mock("../interrupteur-challenges-primes", () => ({ challengesPrimesActifs: () => true }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: unknown) => v }));
// Aucune version réelle ne prévoit encore les primes : on en simule une qui les couvre (« 2.8 »).
vi.mock("../contrat-primes", () => ({
  contratCouvreLesPrimes: (v: string | null) => v === "2.8",
}));
vi.mock("../annuaire", () => ({
  lireEntrepriseParSiren: async () => ({ ok: true, entreprise: { active: true } }),
  lireRegistre: async () => ({ ok: true, entreprise: { active: true } }),
}));
vi.mock("../siret-apporteur", () => ({ siretDe: async () => null }));
vi.mock("../challenge-constat", () => ({
  recompterPrime: async () => ({ nbJournees: 10, atteintLe: "2026-12-15", preuves: [] }),
}));
vi.mock("../commissions", () => ({
  statutApresVigilance: async () => ({ statut: "due", demander: false }),
  demanderVigilance: vi.fn(),
}));
vi.mock("@/lib/prisma", () => {
  const apporteur = () => ({
    id: APP,
    prenom: "Bob",
    nom: "Beta",
    siren: "123456789",
    signatureApporteur: h.signature,
    signeParSocieteAt: new Date("2026-12-01T00:00:00Z"),
    resilieAt: null,
  });
  const prime = () => ({
    id: PRIME,
    challengeId: CH,
    apporteurId: APP,
    statut: "a_valider",
    nbJournees: 10,
    atteintLe: new Date("2026-12-15T00:00:00Z"),
    preuves: [],
  });
  const prisma = {
    challengeMandatFacture: { findMany: async () => [] },
    challengePrime: {
      findMany: async () => [prime()],
      findUnique: async () => prime(),
      updateMany: async () => ({ count: 1 }),
    },
    challengeApporteur: {
      findUnique: async () => ({
        id: CH,
        debutLe: new Date("2026-12-01T00:00:00Z"),
        finLe: new Date("2026-12-31T00:00:00Z"),
        paiementJusquAu: null,
        seuil: 10,
        primeHtCents: 100,
        statut: "publie",
        archiveAt: null,
      }),
    },
    apporteurReseau: { findMany: async () => [apporteur()], findUnique: async () => apporteur() },
    apporteurAvenant: {
      findMany: async () => {
        if (h.erreurAvenants) throw new Error("base muette");
        return h.avenants.filter((a) => a["statut"] === "enregistre");
      },
    },
    commissionApporteur: { findMany: async () => [], create: async () => ({ id: "comm-1" }) },
    activityLog: { create: async () => ({}) },
    $executeRaw: async () => 1,
    $transaction: async (cb: (tx: unknown) => Promise<unknown>) => cb(prisma),
  };
  return { prisma };
});

import PrimesPage from "@/app/[locale]/(admin)/[adminPrefix]/apporteurs/challenges/[id]/primes/page";
import { validerPrime } from "../actions-primes-console";

const avenant = (autres: Record<string, unknown> = {}) => ({
  apporteurId: APP,
  statut: "enregistre",
  enregistreAt: new Date("2026-01-05T09:00:00Z"),
  versionCible: "2.8",
  ...autres,
});

beforeEach(() => {
  h.erreurAvenants = false;
});

describe("primes : la page et l'action sont toujours d'accord", () => {
  it.each([
    ["signé avec les primes", { version: "2.8" }, [], false, true],
    ["avenant en vigueur", { version: "2.6" }, [avenant()], false, true],
    ["sans avenant", { version: "2.6" }, [], false, false],
    ["avenant proposé", { version: "2.6" }, [avenant({ statut: "propose" })], false, false],
    [
      "avenant à effet futur",
      { version: "2.6" },
      [avenant({ enregistreAt: new Date("2099-01-05T09:00:00Z") })],
      false,
      false,
    ],
    ["signature illisible", { version: "deux" }, [avenant()], false, false],
    ["avenants illisibles", { version: "2.8" }, [], true, false],
  ])("%s", async (_cas, signature, avenants, erreur, possible) => {
    h.signature = signature;
    h.avenants = avenants;
    h.erreurAvenants = erreur;
    const html = renderToStaticMarkup(
      await PrimesPage({
        params: Promise.resolve({ adminPrefix: "x", id: CH }),
        searchParams: Promise.resolve({}),
      }),
    );
    const bouton = /<button[^>]*>Valider</.exec(html)?.[0];
    expect(bouton).toBeDefined();
    expect(bouton?.includes("disabled")).toBe(!possible);
    expect((await validerPrime(PRIME, true)).ok).toBe(possible);
  });
});
