/** « En retard » : le compteur et la liste filtrée écartent la facture éteinte par avoir. */
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({ factures: [] as Array<Record<string, unknown>> }));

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
  EncaisserRapideButton: () => <button data-testid="encaisser">Encaisser</button>,
}));
vi.mock("@/components/admin/qualiopi/PiecesFacturationOpcoButton", () => ({
  PiecesFacturationOpcoButton: () => null,
}));
vi.mock("@/components/admin/qualiopi/RegenererFacturePdfButton", () => ({
  RegenererFacturePdfButton: () => null,
}));
vi.mock("@/lib/prisma", () => {
  type Where = { statut?: unknown; id?: { in?: string[] } };
  const lire = (where: Where = {}) =>
    etat.factures.filter(
      (f) =>
        (typeof where.statut !== "string" || f["statut"] === where.statut) &&
        (where.id?.in === undefined || where.id.in.includes(f["id"] as string)),
    );
  const modele = (nom: string) =>
    new Proxy(
      {},
      {
        get: (_c, methode: string) => (args?: { where?: Where }) => {
          if (nom === "factureFormation" && methode === "findMany") {
            return Promise.resolve(lire(args?.where));
          }
          if (methode === "count") {
            return Promise.resolve(nom === "factureFormation" ? lire(args?.where).length : 0);
          }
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

const facture = (id: string, avoirTtcCents: number | null, avoirHtCents = -100_000) => ({
  id,
  numero: `AXI-FAC-${id}`,
  statut: "en_retard",
  activite: null,
  destinataire: "entreprise",
  destinataireNom: "Société Test",
  refClient: null,
  montantHtCents: 100_000,
  montantTvaCents: 20_000,
  montantTtcCents: 120_000,
  emiseAt: null,
  echeanceAt: new Date("2020-01-01T00:00:00Z"),
  avoirDeId: null,
  regimeTva: null,
  client: null,
  payments: [],
  avoirs:
    avoirTtcCents === null
      ? []
      : [
          {
            montantHtCents: avoirHtCents,
            montantTvaCents: avoirHtCents / 5,
            montantTtcCents: avoirTtcCents,
          },
        ],
});

const cartes = () =>
  [...document.querySelectorAll("li[data-statut]")].map((li) => li.getAttribute("data-statut"));

const afficher = async (searchParams: Record<string, string>) => {
  const { container } = render(
    await FacturationHubPage({
      params: Promise.resolve({ locale: "fr", adminPrefix: "adm" }),
      searchParams: Promise.resolve(searchParams),
    }),
  );
  return (container.textContent ?? "").replace(/\s/g, " ");
};

describe("facturation — factures éteintes par avoir", () => {
  // HT entièrement annulé ; l'arrondi de TVA laisse 1 centime de TTC.
  const jeu = () => [
    facture("DUE", null),
    facture("CENTIME", -119_999),
    facture("ANNULEE", -120_000),
  ];

  it("le compteur « En retard » ne compte que la facture due", async () => {
    etat.factures = jeu();
    const page = await afficher({});
    expect(page).toContain("En retard (1)");
    expect(page).toContain("AXI-FAC-CENTIME");
  });

  it("la liste complète dit « Annulée par avoir », jamais « En retard », d'une facture éteinte", async () => {
    etat.factures = [facture("ANNULEE", -120_000), facture("CENTIME", -119_999)];
    const page = await afficher({});
    expect(page.match(/Annulée par avoir/g)).toHaveLength(2);
    expect(cartes()).toEqual(["annulee", "annulee"]);
  });

  it("une facture partiellement créditée reste « En retard »", async () => {
    etat.factures = [facture("PARTIELLE", -60_000, -50_000)];
    const page = await afficher({});
    expect(page).not.toContain("Annulée par avoir");
    expect(page).toContain("En retard (1)");
    expect(cartes()).toEqual(["en_retard"]);
  });

  // 1 200 TTC : encaissement partiel puis avoir partiel de 600.
  const completee = (encaisseCents: number) => ({
    ...facture("COMPLEMENT", -60_000, -50_000),
    payments: [{ amountCents: encaisseCents }],
  });

  it("un encaissement et un avoir partiel qui se complètent : « Rien à réclamer », jamais « En retard »", async () => {
    etat.factures = [completee(60_000)];
    const page = await afficher({});
    expect(page).toContain("Rien à réclamer");
    expect(page).not.toContain("Soldée");
    expect(page).toContain("En retard (0)");
    // Ton neutre, jamais celui d'une facture payée.
    expect(cartes()).toEqual(["brouillon"]);
  });

  it("avec 1 centime restant, la facture reste « En retard »", async () => {
    etat.factures = [completee(59_999)];
    const page = await afficher({});
    expect(page).not.toContain("Soldée");
    expect(page).not.toContain("Rien à réclamer");
    expect(page).toContain("En retard (1)");
    expect(cartes()).toEqual(["en_retard"]);
  });

  it("une facture réellement payée garde « Payée »", async () => {
    etat.factures = [{ ...completee(60_000), statut: "payee" }];
    const page = await afficher({});
    expect(page).not.toContain("Rien à réclamer");
    expect(cartes()).toEqual(["payee"]);
  });

  it("la liste filtrée « En retard » dit la même chose que le compteur", async () => {
    etat.factures = jeu();
    const page = await afficher({ statut: "en_retard" });
    expect(page).toContain("AXI-FAC-DUE");
    expect(page).not.toContain("AXI-FAC-CENTIME");
    expect(page).not.toContain("AXI-FAC-ANNULEE");
    expect(page).toContain("1 facture · page 1 / 1");
  });
});

describe("facturation — filtre et badge « En retard » suivent la date", () => {
  const jeu = () => [
    { ...facture("ECHUE", null), statut: "emise" },
    { ...facture("AVENIR", null), echeanceAt: new Date("2999-01-01T00:00:00Z") },
  ];

  it("la liste filtrée garde l'échue encore « émise » et écarte la non échue", async () => {
    etat.factures = jeu();
    const page = await afficher({ statut: "en_retard" });
    expect(page).toContain("AXI-FAC-ECHUE");
    expect(page).not.toContain("AXI-FAC-AVENIR");
    expect(cartes()).toEqual(["en_retard"]);
  });

  it("le badge d'une ligne dit la même chose", async () => {
    etat.factures = jeu();
    await afficher({});
    expect(cartes()).toEqual(["en_retard", "emise"]);
  });
});

describe("facturation — « Encaisser » selon le reste réclamable", () => {
  // 1 200 TTC, avoir de 120.
  const ouverte = (statut: string, encaisseCents: number) => ({
    ...facture("ENCAISSER", -12_000, -10_000),
    statut,
    payments: [{ amountCents: encaisseCents }],
  });
  const boutons = () => document.querySelectorAll('[data-testid="encaisser"]');

  it("partiellement payée au reste nul : pas d'« Encaisser »", async () => {
    etat.factures = [ouverte("partiellement_payee", 108_000)];
    await afficher({});
    expect(cartes()).toEqual(["partiellement_payee"]);
    expect(boutons()).toHaveLength(0);
  });

  it("émise au reste négatif : pas d'« Encaisser »", async () => {
    etat.factures = [ouverte("emise", 110_000)];
    await afficher({});
    expect(cartes()).toEqual(["emise"]);
    expect(boutons()).toHaveLength(0);
  });

  it("avec 1 centime restant : « Encaisser » présent", async () => {
    etat.factures = [ouverte("partiellement_payee", 107_999)];
    await afficher({});
    expect(boutons()).toHaveLength(1);
  });

  it("avoir annulé : « Encaisser » présent", async () => {
    const f = ouverte("partiellement_payee", 108_000);
    etat.factures = [{ ...f, avoirs: f.avoirs.map((a) => ({ ...a, statut: "annulee" })) }];
    await afficher({});
    expect(boutons()).toHaveLength(1);
  });

  it("TTC absent, TVA restant due : « Encaisser » présent", async () => {
    etat.factures = [
      {
        ...facture("SANS-TTC", null),
        statut: "partiellement_payee",
        montantTtcCents: null,
        payments: [{ amountCents: 100_000 }],
      },
    ];
    await afficher({});
    expect(boutons()).toHaveLength(1);
  });
});
