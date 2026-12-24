/** Tuile « Émis (TTC) » : une facture sans TTC compte HT + TVA (second agrégat). */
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

const AVEC: Ligne = { montantHtCents: 50_000, montantTvaCents: 10_000, montantTtcCents: 60_000 };
const SANS: Ligne = { montantHtCents: 100_000, montantTvaCents: 20_000, montantTtcCents: null };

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

describe("tuile « Émis (TTC) »", () => {
  it("compte une facture sans TTC en HT + TVA", async () => {
    etat.lignes = [SANS];
    expect(await page()).toMatch(/Émis \(TTC\)\D*1 200,00 €/);
  });

  it("additionne une facture avec TTC et une sans", async () => {
    etat.lignes = [AVEC, SANS];
    expect(await page()).toMatch(/Émis \(TTC\)\D*1 800,00 €/);
  });

  it("TTC renseigné partout : chiffre inchangé", async () => {
    etat.lignes = [AVEC, AVEC];
    expect(await page()).toMatch(/Émis \(TTC\)\D*1 200,00 €/);
  });

  it("le second agrégat reprend le filtre du premier, plus « TTC absent »", async () => {
    await page();
    expect(etat.filtres).toHaveLength(2);
    expect(etat.filtres[1]).toEqual({ ...etat.filtres[0], montantTtcCents: null });
  });
});
