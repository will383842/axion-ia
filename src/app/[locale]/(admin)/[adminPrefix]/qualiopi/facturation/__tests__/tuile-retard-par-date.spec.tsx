/** La tuile « En retard » et les tranches comptent la même chose : par la date d'échéance. */
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

interface Ligne {
  montantHtCents: number;
  montantTvaCents: number;
  montantTtcCents: number | null;
}
type Where = Record<string, unknown>;
const etat = vi.hoisted(() => ({
  lignes: [] as Ligne[],
  filtres: [] as Record<string, unknown>[],
  ouvertes: [] as unknown[],
}));

vi.mock("next/navigation", () => ({ notFound: vi.fn(), useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/server/actions/qualiopi/facturation-hub", () => ({
  envoyerRelanceAction: vi.fn(),
  traiterRelanceAction: vi.fn(),
}));
vi.mock("@/server/qualiopi/config/flag", () => ({ isFacturationHubEnabled: () => true }));
vi.mock("@/server/auth/garde-page", () => ({
  gardePage: () => Promise.resolve({ autorise: true, role: "admin" }),
}));
vi.mock("@/server/qualiopi/crm/clients", () => ({ listClients: () => Promise.resolve([]) }));
vi.mock("@/server/qualiopi/financements/relance-contexte", () => ({
  getDetailsRelances: () => Promise.resolve(new Map()),
  getFraicheurPointageBancaire: () =>
    Promise.resolve({ dernierEncaissementAt: null, joursDepuis: null, avertissement: null }),
}));
vi.mock("@/components/admin/qualiopi/DossiersFinancementPanel", () => ({
  DossiersFinancementPanel: () => null,
}));
vi.mock("@/lib/prisma", () => {
  // Somme à la manière de Prisma : `montantTtcCents: null` filtre, les NULL ne s'additionnent pas.
  const agreger = (args: { where: Where; _sum: Record<string, boolean> }) => {
    etat.filtres.push(args.where);
    const lignes = etat.lignes.filter(
      (l) => args.where["montantTtcCents"] !== null || l.montantTtcCents === null,
    );
    const somme = Object.fromEntries(
      Object.keys(args._sum).map((champ) => {
        const valeurs = lignes
          .map((l) => l[champ as keyof Ligne])
          .filter((v): v is number => v !== null);
        return [champ, valeurs.length > 0 ? valeurs.reduce((a, b) => a + b, 0) : null];
      }),
    );
    return Promise.resolve({ _sum: somme });
  };
  const modele = (nom: string) =>
    new Proxy(
      {},
      {
        get: (_c, methode: string) => (args: { where: Where; _sum: Record<string, boolean> }) => {
          if (methode === "count") return Promise.resolve(0);
          if (methode === "aggregate") {
            return nom === "factureFormation" ? agreger(args) : Promise.resolve({ _sum: {} });
          }
          // Seule la lecture des créances ouvertes sélectionne `echeanceAt` sans `id`.
          const select = (args as { select?: Record<string, unknown> } | undefined)?.select;
          if (nom === "factureFormation" && select?.["echeanceAt"] && !select["id"]) {
            return Promise.resolve(etat.ouvertes);
          }
          if (methode === "findMany" || methode === "groupBy") return Promise.resolve([]);
          return Promise.resolve(null);
        },
      },
    );
  return { prisma: new Proxy({}, { get: (_c, nom: string) => modele(nom) }) };
});

import FacturationHubPage from "../page";

afterEach(() => {
  cleanup();
  etat.lignes = [];
  etat.filtres = [];
});

/** Texte de la page, espaces insécables d'Intl ramenés à une espace simple. */
async function page(): Promise<string> {
  const { container } = render(
    await FacturationHubPage({
      params: Promise.resolve({ locale: "fr", adminPrefix: "adm" }),
      searchParams: Promise.resolve({}),
    }),
  );
  return (container.textContent ?? "").replace(/\s/g, " ");
}

const facture = (statut: string, echeanceAt: Date) => ({
  statut,
  echeanceAt,
  montantTtcCents: 578_000,
  montantHtCents: 481_667,
  montantTvaCents: 96_333,
  payments: [],
  avoirs: [],
});

describe("tuile « En retard »", () => {
  it("compte une facture échue dont le statut n'a pas encore changé", async () => {
    etat.ouvertes = [facture("emise", new Date(Date.now() - 3 * 86_400_000))];
    expect(await page()).toMatch(/En retard \(1\)\D*5 780,00 €/);
  });

  it("ne compte pas une facture non échue, quel que soit son statut", async () => {
    etat.ouvertes = [facture("en_retard", new Date(Date.now() + 3 * 86_400_000))];
    expect(await page()).toMatch(/En retard \(0\)\D*0,00 €/);
  });
});

describe("tuile « En retard » : le jour de l'échéance", () => {
  it("une facture échue aujourd'hui, l'heure passée, n'est pas en retard", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-03-10T13:00:00Z"));
    try {
      etat.ouvertes = [facture("en_retard", new Date("2026-03-10T08:00:00Z"))];
      expect(await page()).toMatch(/En retard \(0\)\D*0,00 €/);
    } finally {
      vi.useRealTimers();
    }
  });
});
