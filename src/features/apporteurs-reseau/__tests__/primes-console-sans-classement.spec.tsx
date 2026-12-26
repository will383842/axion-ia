// PR J (fiche 2464) : la liste des primes de la console est triée par NOM d'apporteur, jamais par
// nombre de journées, et n'affiche aucun rang, aucune médaille, aucun « top ». Données FICTIVES.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const CH = "5b0c7e0e-6f0e-4d57-9a64-0d9d6b1f4a10";

const h = vi.hoisted(() => ({
  primes: [] as Array<Record<string, unknown>>,
  apporteurs: [] as Array<Record<string, unknown>>,
}));

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));
vi.mock("@/features/dossier-client/acces", () => ({
  gardeLectureEchanges: async () => ({ autorise: true, role: "super_admin" }),
}));
vi.mock("@/features/apporteurs-reseau/actions-primes-console", () => ({
  validerPrimeAction: vi.fn(),
  refuserPrimeAction: vi.fn(),
}));
vi.mock("@/features/apporteurs-reseau/challenge-donnees", () => ({
  lireChallenge: async () => ({ id: CH, titre: "Challenge de décembre" }),
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-console", () => ({
  challengesConsoleActifs: () => true,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-primes", () => ({
  challengesPrimesActifs: () => true,
}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: unknown) => v }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    challengePrime: { findMany: async () => h.primes },
    apporteurReseau: {
      findMany: async ({ where }: { where: { id: { in: string[] } } }) =>
        h.apporteurs.filter((a) => where.id.in.includes(a["id"] as string)),
    },
  },
}));

import PrimesPage from "@/app/[locale]/(admin)/[adminPrefix]/apporteurs/challenges/[id]/primes/page";

const rendre = async () =>
  renderToStaticMarkup(
    await PrimesPage({
      params: Promise.resolve({ adminPrefix: "x", id: CH }),
      searchParams: Promise.resolve({}),
    }),
  );

beforeEach(() => {
  // Trié volontairement DANS LE DÉSORDRE (par apporteur, pas par nom) : la page doit trier.
  h.primes = [
    {
      id: "p3",
      apporteurId: "APP3",
      nbJournees: 12,
      atteintLe: new Date("2026-12-18T00:00:00Z"),
      statut: "a_valider",
    },
    {
      id: "p1",
      apporteurId: "APP1",
      nbJournees: 10,
      atteintLe: new Date("2026-12-15T00:00:00Z"),
      statut: "a_valider",
    },
    {
      id: "p2",
      apporteurId: "APP2",
      nbJournees: 11,
      atteintLe: new Date("2026-12-16T00:00:00Z"),
      statut: "validee",
    },
  ];
  h.apporteurs = [
    { id: "APP1", prenom: "Zoe", nom: "Zeta" },
    { id: "APP2", prenom: "Alice", nom: "Adam" },
    { id: "APP3", prenom: "Bob", nom: "Beta" },
  ];
});

describe("primes de la console : contrat sans les primes", () => {
  it("le blocage est expliqué avant le clic et le bouton est désactivé", async () => {
    const html = await rendre();
    expect(html).toContain("ne prévoit pas encore les primes");
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Valider</);
    expect(html).toContain("Refuser");
  });
});

describe("primes de la console : tri par nom, jamais de classement", () => {
  it("les lignes sont triées par nom d'apporteur", async () => {
    const html = await rendre();
    const alice = html.indexOf("Alice Adam");
    const bob = html.indexOf("Bob Beta");
    const zoe = html.indexOf("Zoe Zeta");
    expect(alice).toBeGreaterThanOrEqual(0);
    expect(bob).toBeGreaterThan(alice);
    expect(zoe).toBeGreaterThan(bob);
  });

  it("les colonnes demandées sont présentes, avec Valider / Refuser pour un super_admin", async () => {
    const html = await rendre();
    expect(html).toContain("Apporteur");
    expect(html).toContain("Journées retenues");
    expect(html).toContain("Jour d&#x27;atteinte");
    expect(html).toContain("Statut");
    expect(html).toContain("Valider");
    expect(html).toContain("Refuser");
  });

  it("aucun rang, aucune médaille, aucun « top »", async () => {
    const html = await rendre();
    expect(html).not.toMatch(/\brang\b|\bmédaille\b|\bmedaille\b|\btop\b|🥇|🥈|🥉/i);
  });
});
