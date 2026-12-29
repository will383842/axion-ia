// Ce que la console dit des primes : le nombre par challenge, et la suite de chaque ligne simulée.
// Personnes et montants INVENTÉS.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  panne: false,
  primes: [] as Array<{ challengeId: string; _count: { _all: number } }>,
}));

vi.mock("@/server/auth/garde-page", () => ({
  gardePage: async () => ({ autorise: true, role: "super_admin" }),
}));
vi.mock("../challenge-mois-suivant", () => ({ moisSuivantSansChallenge: async () => null }));
vi.mock("../challenge-donnees", () => ({
  lireChallenge: async () => null,
  listerChallenges: async () =>
    ["c1", "c2"].map((id) => ({
      id,
      titre: `Challenge ${id}`,
      produit: "journee-ia",
      debutLe: "2027-01-01",
      finLe: "2027-01-31",
      primeHtCents: 11_100,
      statut: "publie",
    })),
}));
vi.mock("../complements-a-valider", () => ({
  lireComplementsAValider: async () => [
    { creeAt: new Date(0), challengeId: "c1" },
    { creeAt: new Date(0), challengeId: "c2" },
  ],
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    challengePrime: {
      groupBy: async () => {
        if (h.panne) throw new Error("panne");
        return h.primes;
      },
    },
  },
}));

import ListePage from "@/app/[locale]/(admin)/[adminPrefix]/apporteurs/challenges/page";
import { SimulationPrimes } from "@/components/admin/apporteurs/challenges/SimulationPrimes";

import type { LigneSimulation } from "../challenge-simulation";

const rendre = async () =>
  renderToStaticMarkup(
    await ListePage({
      params: Promise.resolve({ adminPrefix: "x" }),
      searchParams: Promise.resolve({}),
    }),
  );

beforeEach(() => {
  h.panne = false;
  h.primes = [{ challengeId: "c1", _count: { _all: 2 } }];
  for (const n of ["CONSOLE", "PRIMES", "PALIERS"])
    vi.stubEnv(`APPORTEUR_CHALLENGES_${n}_ENABLED`, "true");
});
afterEach(() => vi.unstubAllEnvs());

describe("liste des challenges : le nombre de primes à valider", () => {
  it("compte aussi les compléments, comme la fiche", async () => {
    const html = await rendre();
    expect(html).toContain("3 prime(s) à valider");
    expect(html).toContain("1 prime(s) à valider");
    expect(html).not.toContain("indisponible");
  });

  it("panne : dite, jamais montrée comme un zéro", async () => {
    h.panne = true;
    const html = await rendre();
    expect(html).toContain("Le nombre de primes à valider est indisponible");
    expect(html).not.toContain("prime(s) à valider");
  });
});

describe("« Qui toucherait quoi » : chaque ligne dit ce qu'elle ajoute au total", () => {
  const ligne = (id: string, plus: Partial<LigneSimulation>): LigneSimulation => ({
    apporteurId: id,
    nbJournees: 6,
    palierRang: 2,
    montantHtCents: 33_300,
    atteintLe: "2027-01-20",
    primeStatut: null,
    aValiderHtCents: 0,
    autrePrimeSurLaPeriode: false,
    ...plus,
  });
  const texte = (l: LigneSimulation) =>
    renderToStaticMarkup(
      <SimulationPrimes
        s={{ ok: true, creation: "ouverte", lignes: [l], totalHtCents: l.aValiderHtCents }}
        noms={new Map()}
      />,
    ).replace(/[\s\u00a0\u202f]+/g, " ");

  it.each([
    [{ aValiderHtCents: 33_300 }, "(à valider : 333 € HT)"],
    [
      { primeStatut: "validee", aValiderHtCents: 22_200 },
      "(prime déjà validée, à valider : 222 € HT)",
    ],
    [{ primeStatut: "validee" }, "(prime déjà validée, rien de plus à valider)"],
    [{ primeStatut: "refusee" }, "(prime refusée, rien de plus à valider)"],
    [{}, "(délai de création terminé, rien de plus à valider)"],
    [{ autrePrimeSurLaPeriode: true }, "(une autre prime couvre déjà la période, rien à valider)"],
  ])("%j", (plus, attendu) => {
    expect(texte(ligne("a1", plus))).toContain(`333 € HT en tout ${attendu}`);
  });
});
