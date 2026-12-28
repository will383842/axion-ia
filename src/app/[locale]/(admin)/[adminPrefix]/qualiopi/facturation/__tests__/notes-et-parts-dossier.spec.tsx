/** Hub facturation : les notes et les parts lues en base arrivent jusqu'au panneau des dossiers. */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

const lu = vi.hoisted(() => ({
  select: null as Record<string, unknown> | null,
  sansMontant: null as Record<string, unknown> | null,
}));

vi.mock("next/navigation", () => ({
  notFound: vi.fn(),
  useRouter: () => ({ refresh: vi.fn() }),
}));
vi.mock("@/server/actions/qualiopi/facturation-hub", () => ({
  creerDossierFinancementAction: vi.fn(),
  enregistrerMontantAccordeAction: vi.fn(),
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
        get:
          (_c, methode: string) =>
          (args?: { select?: Record<string, unknown>; where?: Record<string, unknown> }) => {
            if (nom === "dossierFinancement" && methode === "findMany") {
              // Seconde lecture : les dossiers accordés sans montant.
              if (args?.where?.["montantAccordeCents"] === null) {
                lu.sansMontant = args.where;
                return Promise.resolve([
                  {
                    id: "d-2",
                    financeurNom: "Akto",
                    montantDemandeCents: 80_000,
                    client: { raisonSociale: "Société Factice" },
                  },
                ]);
              }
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

const afficher = async () =>
  render(
    await FacturationHubPage({
      params: Promise.resolve({ locale: "fr", adminPrefix: "adm" }),
      searchParams: Promise.resolve({}),
    }),
  );

it("🔴 un accord sans montant se complète ici, même hors des 10 dossiers listés", async () => {
  await afficher();
  expect(lu.sansMontant).toEqual({
    statut: { in: ["accord_recu", "facture", "paiement_recu"] },
    montantAccordeCents: null,
  });
  const bloc = screen.getByRole("region", { name: "Montants accordés à saisir" });
  expect(bloc.textContent).toContain("Société Factice · Akto");
  expect(screen.getByLabelText("Montant accordé en euros HT, Société Factice")).toBeTruthy();
});

it("🔴 affiche les notes et les parts du dossier", async () => {
  await afficher();
  expect(lu.select).toMatchObject({ notes: true });
  expect(screen.getByText("Refus déclaré (essai).")).toBeTruthy();
  const parts = screen.getByRole("list", { name: "Parts du dossier" });
  expect(parts.textContent?.replace(/\s/g, " ")).toBe("OPCO (Atlas) : 600,00 € HT · déjà facturée");
});
