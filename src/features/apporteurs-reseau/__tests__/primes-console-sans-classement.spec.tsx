// PR J (fiche 2464) : la liste des primes de la console est triée par NOM d'apporteur, jamais par
// nombre de journées, et n'affiche aucun rang, aucune médaille, aucun « top ». Données FICTIVES.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const CH = "5b0c7e0e-6f0e-4d57-9a64-0d9d6b1f4a10";

const h = vi.hoisted(() => ({
  primes: [] as Array<Record<string, unknown>>,
  apporteurs: [] as Array<Record<string, unknown>>,
  avenants: [] as Array<Record<string, unknown>>,
  erreurAvenants: false,
  lecturesAvenants: 0,
  reglement: "",
  accords: [] as Array<{ apporteurId: string }>,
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
// Aucune version réelle ne prévoit encore les primes : on en simule une qui les couvre (« 2.8 »).
vi.mock("@/features/apporteurs-reseau/contrat-primes", () => ({
  contratCouvreLesPrimes: (v: string | null) => v === "2.8",
}));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: unknown) => v }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurAvenant: {
      findMany: async ({ where }: { where: { apporteurId: { in: string[] }; statut: string } }) => {
        h.lecturesAvenants += 1;
        if (h.erreurAvenants) throw new Error("base muette");
        return h.avenants.filter(
          (a) =>
            where.apporteurId.in.includes(a["apporteurId"] as string) &&
            a["statut"] === where.statut,
        );
      },
    },
    challengePrime: { findMany: async () => h.primes },
    challengeApporteur: {
      findUnique: async () => ({
        id: CH,
        acceptationRequise: true,
        version: null,
        reglement: h.reglement,
      }),
    },
    challengeAcceptation: { findMany: async () => h.accords },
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
  h.avenants = [];
  h.erreurAvenants = false;
  h.lecturesAvenants = 0;
  h.reglement = "Sans inscription.";
  h.accords = [];
  delete process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED;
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

describe("primes de la console : version en vigueur, une seule lecture", () => {
  const boutons = (html: string) => [...html.matchAll(/<button[^>]*>Valider</g)].map((m) => m[0]);
  const avenant = (apporteurId: string, autres: Record<string, unknown> = {}) => ({
    apporteurId,
    statut: "enregistre",
    enregistreAt: new Date("2026-01-05T09:00:00Z"),
    versionCible: "2.8",
    ...autres,
  });
  beforeEach(() => {
    for (const a of h.apporteurs) a["signatureApporteur"] = { version: "2.6" };
  });

  it("avenant en vigueur : seul son apporteur est débloqué (lignes Bob puis Zoe)", async () => {
    h.avenants = [avenant("APP1")];
    const [bob, zoe] = boutons(await rendre());
    expect(bob).toContain("disabled");
    expect(zoe).not.toContain("disabled");
    expect(h.lecturesAvenants).toBe(1);
  });

  it.each([
    ["proposé", { statut: "propose", enregistreAt: null }],
    ["à effet futur", { enregistreAt: new Date("2099-01-05T09:00:00Z") }],
  ])("avenant %s : bouton désactivé", async (_cas, autres) => {
    h.avenants = [avenant("APP1", autres)];
    for (const b of boutons(await rendre())) expect(b).toContain("disabled");
  });

  it("lecture des avenants en échec : tout est bloqué, et la page le dit", async () => {
    for (const a of h.apporteurs) a["signatureApporteur"] = { version: "2.8" };
    h.erreurAvenants = true;
    const html = await rendre();
    for (const b of boutons(html)) expect(b).toContain("disabled");
    expect(html).toContain("Les avenants n&#x27;ont pas pu être lus");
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

describe("primes de la console : accord du règlement", () => {
  const compte = (html: string) => html.split("Accord pas encore donné").length - 1;

  it("demandé : la ligne le dit avant tout clic, pour celui qui ne l'a pas donné", async () => {
    process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED = "true";
    h.reglement = "Vous acceptez ce règlement dans votre espace avant le versement d’une prime.";
    h.accords = [{ apporteurId: "APP1" }];
    // APP3 n'a rien donné ; APP1 l'a donné ; la prime d'APP2 est déjà validée.
    expect(compte(await rendre())).toBe(1);
  });

  it("non demandé ou niveaux éteints : rien de plus à l'écran", async () => {
    expect(compte(await rendre())).toBe(0);
    h.reglement = "Vous acceptez ce règlement dans votre espace avant le versement d’une prime.";
    expect(compte(await rendre())).toBe(0);
  });
});
