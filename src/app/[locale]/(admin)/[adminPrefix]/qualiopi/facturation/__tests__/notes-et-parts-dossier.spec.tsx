/** Hub facturation : les notes et les parts lues en base arrivent jusqu'au panneau des dossiers. */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

const lu = vi.hoisted(() => ({ select: null as Record<string, unknown> | null }));

vi.mock("next/navigation", () => ({
  notFound: vi.fn(),
  useRouter: () => ({ refresh: vi.fn() }),
}));
vi.mock("@/server/actions/qualiopi/facturation-hub", () => ({
  creerDossierFinancementAction: vi.fn(),
  transitionnerDossierAction: vi.fn(),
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
vi.mock("@/components/admin/qualiopi/EncaisserRapideButton", () => ({
  EncaisserRapideButton: () => null,
}));
vi.mock("@/lib/prisma", () => {
  const dossier = {
    id: "d-1",
    type: "opco",
    statut: "facture",
    financeurNom: "Atlas",
    numeroDossierExterne: null,
    depotFaitLe: null,
    accordEcritLe: null,
    montantDemandeCents: 100_000,
    montantAccordeCents: 60_000,
    subrogation: true,
    notes: "Refus déclaré (essai).",
    client: null,
    payeurs: [
      {
        id: "p-1",
        payeurType: "opco_subroge",
        payeurNom: "Atlas",
        montantAttenduCents: 60_000,
        factureFormationId: "f-1",
        factureFormation: { statut: "emise", montantHtCents: 60_000, avoirs: [] },
      },
    ],
  };
  const modele = (nom: string) =>
    new Proxy(
      {},
      {
        get: (_c, methode: string) => (args?: { select?: Record<string, unknown> }) => {
          if (nom === "dossierFinancement" && methode === "findMany") {
            lu.select = args?.select ?? null;
            return Promise.resolve([dossier]);
          }
          if (methode === "count") return Promise.resolve(0);
          if (methode === "aggregate") return Promise.resolve({ _sum: {} });
          if (methode === "findMany" || methode === "groupBy") return Promise.resolve([]);
          return Promise.resolve(null);
        },
      },
    );
  return { prisma: new Proxy({}, { get: (_c, nom: string) => modele(nom) }) };
});

import FacturationHubPage from "../page";

afterEach(cleanup);

it("🔴 affiche les notes et les parts du dossier", async () => {
  render(
    await FacturationHubPage({
      params: Promise.resolve({ locale: "fr", adminPrefix: "adm" }),
      searchParams: Promise.resolve({}),
    }),
  );
  expect(lu.select).toMatchObject({ notes: true });
  expect(screen.getByText("Refus déclaré (essai).")).toBeTruthy();
  const parts = screen.getByRole("list", { name: "Parts du dossier" });
  expect(parts.textContent?.replace(/\s/g, " ")).toBe("OPCO (Atlas) : 600,00 € HT · déjà facturée");
});
