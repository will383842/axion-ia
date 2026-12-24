/** TTC non renseigné (pièces anciennes) : la liste et la fiche comptent HT + TVA. */
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({ facture: null as Record<string, unknown> | null }));

vi.mock("next/navigation", () => ({
  notFound: vi.fn(),
  useRouter: () => ({ refresh: vi.fn() }),
}));
vi.mock("@/server/actions/qualiopi/facturation-hub", () => ({
  envoyerRelanceAction: vi.fn(),
  traiterRelanceAction: vi.fn(),
}));
vi.mock("@/server/actions/qualiopi/financements", () => ({ genererFacturePdfAction: vi.fn() }));
vi.mock("@/server/qualiopi/config/flag", () => ({ isFacturationHubEnabled: () => true }));
vi.mock("@/server/auth/garde-page", () => ({
  gardePage: () => Promise.resolve({ autorise: true, role: "admin" }),
}));
vi.mock("@/server/qualiopi/crm/clients", () => ({ listClients: () => Promise.resolve([]) }));
vi.mock("@/server/qualiopi/financements/relance-contexte", () => ({
  getDetailsRelances: () => Promise.resolve(new Map()),
  getHistoriqueRelancesFacture: () => Promise.resolve([]),
  getFraicheurPointageBancaire: () =>
    Promise.resolve({ dernierEncaissementAt: null, joursDepuis: null, avertissement: null }),
}));
vi.mock("@/components/admin/qualiopi/FactureFormationActions", () => ({
  FactureFormationActions: () => null,
}));
vi.mock("@/components/admin/qualiopi/DossiersFinancementPanel", () => ({
  DossiersFinancementPanel: () => null,
}));
vi.mock("@/components/admin/qualiopi/EncaisserRapideButton", () => ({
  EncaisserRapideButton: ({ resteDuCents }: { resteDuCents: number }) => (
    <span>reste-a-encaisser={resteDuCents}</span>
  ),
}));
vi.mock("@/components/admin/qualiopi/PiecesFacturationOpcoButton", () => ({
  PiecesFacturationOpcoButton: () => null,
}));
vi.mock("@/components/admin/qualiopi/RegenererFacturePdfButton", () => ({
  RegenererFacturePdfButton: () => null,
}));
vi.mock("@/lib/prisma", () => {
  const modele = (nom: string) =>
    new Proxy(
      {},
      {
        get: (_c, methode: string) => () => {
          if (nom === "factureFormation" && methode === "findMany") {
            return Promise.resolve([etat.facture]);
          }
          if (nom === "factureFormation" && methode === "findUnique") {
            return Promise.resolve(etat.facture);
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
import FactureDetailPage from "../[id]/page";

afterEach(cleanup);

etat.facture = {
  id: "f1",
  numero: "AXI-FAC-TEST-1",
  statut: "emise",
  activite: null,
  destinataire: "entreprise",
  destinataireNom: "Société Test",
  refClient: null,
  montantHtCents: 100_000,
  montantTvaCents: 20_000,
  montantTtcCents: null,
  emiseAt: null,
  echeanceAt: null,
  createdAt: new Date("2030-01-01T00:00:00Z"),
  avoirDeId: null,
  avoirDe: null,
  regimeTva: null,
  client: null,
  session: null,
  devis: null,
  document: null,
  documentId: null,
  lignes: [],
  payments: [],
  avoirs: [],
};

/** Espaces insécables d'Intl ramenés à une espace simple. */
const texte = (c: HTMLElement) => (c.textContent ?? "").replace(/\s/g, " ");

describe("facture sans TTC", () => {
  it("liste : montant et retards à échoir en HT + TVA", async () => {
    const { container } = render(
      await FacturationHubPage({
        params: Promise.resolve({ locale: "fr", adminPrefix: "adm" }),
        searchParams: Promise.resolve({}),
      }),
    );
    expect(texte(container)).toContain("1 200,00 €");
    expect(texte(container)).not.toContain("1 000,00 €");
  });

  it("fiche : TTC et reste dû en HT + TVA", async () => {
    const { container } = render(
      await FactureDetailPage({
        params: Promise.resolve({ locale: "fr", adminPrefix: "adm", id: "f1" }),
      }),
    );
    // HT affiché une fois ; TTC et reste dû valent 1 200.
    expect(texte(container).split("1 200,00 €").length - 1).toBeGreaterThanOrEqual(2);
    expect(texte(container).split("1 000,00 €").length - 1).toBe(1);
  });
});

/** Avoir partiel dont le TTC n'est pas renseigné non plus : il compte HT + TVA. */
describe("facture sans TTC avec avoir sans TTC", () => {
  const avecAvoir = () => {
    etat.facture = {
      ...etat.facture,
      avoirs: [
        {
          id: "a1",
          numero: "AXI-AV-TEST-1",
          statut: "emise",
          montantHtCents: -50_000,
          montantTvaCents: -10_000,
          montantTtcCents: null,
          emiseAt: null,
          createdAt: new Date("2030-01-02T00:00:00Z"),
          document: null,
          documentId: null,
        },
      ],
    };
  };

  it("liste : le reste à encaisser déduit l'avoir TVA comprise", async () => {
    avecAvoir();
    const { container } = render(
      await FacturationHubPage({
        params: Promise.resolve({ locale: "fr", adminPrefix: "adm" }),
        searchParams: Promise.resolve({}),
      }),
    );
    expect(texte(container)).toContain("reste-a-encaisser=60000");
  });

  it("fiche : le reste dû déduit l'avoir TVA comprise", async () => {
    avecAvoir();
    const { container } = render(
      await FactureDetailPage({
        params: Promise.resolve({ locale: "fr", adminPrefix: "adm", id: "f1" }),
      }),
    );
    expect(texte(container)).toContain("600,00 €");
    expect(texte(container)).not.toContain("700,00 €");
  });
});
