/** Fiche d'une facture : un encaissement et un avoir partiel qui se complètent ne laissent rien en retard. */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({ facture: null as Record<string, unknown> | null }));

vi.mock("next/navigation", () => ({
  notFound: vi.fn(),
  useRouter: () => ({ refresh: vi.fn() }),
}));
vi.mock("@/server/actions/qualiopi/financements", () => ({ genererFacturePdfAction: vi.fn() }));
vi.mock("@/server/qualiopi/config/flag", () => ({ isFacturationHubEnabled: () => true }));
vi.mock("@/server/auth/garde-page", () => ({
  gardePage: () => Promise.resolve({ autorise: true, role: "admin" }),
}));
vi.mock("@/server/qualiopi/financements/relance-contexte", () => ({
  getHistoriqueRelancesFacture: () => Promise.resolve([]),
}));
vi.mock("@/server/qualiopi/financements/avoir-commission-apporteur", () => ({
  factureCommissionneeParApporteur: () => Promise.resolve(false),
}));
// Le vrai panneau d'actions est rendu : on regarde le bouton « Marquer payé ».
vi.mock("@/server/actions/qualiopi/facturation-hub", () => ({
  enregistrerPaiementFactureAction: vi.fn(),
  genererAvoirAction: vi.fn(),
  emettreFactureBrouillonAction: vi.fn(),
}));
vi.mock("@/server/actions/qualiopi/facturation-emails", () => ({
  envoyerFactureEmailAction: vi.fn(),
}));
vi.mock("@/components/admin/qualiopi/PiecesFacturationOpcoButton", () => ({
  PiecesFacturationOpcoButton: () => null,
}));
vi.mock("@/components/admin/qualiopi/RegenererFacturePdfButton", () => ({
  RegenererFacturePdfButton: () => null,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: { factureFormation: { findUnique: () => Promise.resolve(etat.facture) } },
}));

import FacturePage from "../[id]/page";

afterEach(cleanup);

const facture = (encaisseCents: number, avecAvoir = true) => ({
  id: "f1",
  numero: "AXI-FAC-1",
  activite: null,
  statut: "en_retard",
  refClient: null,
  destinataire: "entreprise",
  destinataireNom: "Société Test",
  destinataireSiret: null,
  montantHtCents: 100_000,
  montantTvaCents: 20_000,
  montantTtcCents: 120_000,
  regimeTva: null,
  lignes: [],
  avoirDeId: null,
  documentId: null,
  session: null,
  emiseAt: null,
  echeanceAt: new Date("2020-01-01T00:00:00Z"),
  paidAt: null,
  client: null,
  payments: [
    { id: "p1", amountCents: encaisseCents, status: "succeeded", paidAt: null, mode: null },
  ],
  avoirs: avecAvoir
    ? [
        {
          id: "a1",
          numero: "AXI-AV-1",
          statut: "emise",
          montantHtCents: -50_000,
          montantTvaCents: -10_000,
          montantTtcCents: -60_000,
          documentId: null,
          createdAt: new Date("2026-01-01T00:00:00Z"),
        },
      ]
    : [],
});

const afficher = async () => {
  const { container } = render(
    await FacturePage({
      params: Promise.resolve({ locale: "fr", adminPrefix: "adm", id: "f1" }),
    }),
  );
  return (container.textContent ?? "").replace(/\s/g, " ");
};

describe("fiche facture — reste nul par encaissement et avoir partiel", () => {
  const marquerPaye = () => screen.queryByRole("button", { name: /Marquer payé/ });

  it("dit « Rien à réclamer », jamais « En retard », sans « Marquer payé »", async () => {
    etat.facture = facture(60_000);
    const page = await afficher();
    expect(page).toContain("Rien à réclamer");
    expect(page).not.toContain("Soldée");
    expect(page).not.toContain("En retard");
    expect(marquerPaye()).toBeNull();
    expect(screen.queryByRole("button", { name: /Envoyer par email/ })).not.toBeNull();
    expect(screen.queryByRole("button", { name: /Émettre un avoir/ })).not.toBeNull();
  });

  it("reste négatif : « Rien à réclamer », sans « Marquer payé »", async () => {
    etat.facture = facture(60_001);
    expect(await afficher()).toContain("Rien à réclamer");
    expect(marquerPaye()).toBeNull();
  });

  it("une facture réellement payée garde « Payée »", async () => {
    etat.facture = { ...facture(60_000), statut: "payee" };
    const page = await afficher();
    expect(page).toContain("Payée");
    expect(page).not.toContain("Rien à réclamer");
  });

  it("annulée par avoir : « Annulée par avoir »", async () => {
    const f = facture(0);
    f.avoirs = [
      {
        ...f.avoirs[0]!,
        montantHtCents: -100_000,
        montantTvaCents: -20_000,
        montantTtcCents: -120_000,
      },
    ];
    etat.facture = f;
    const page = await afficher();
    expect(page).toContain("Annulée par avoir");
    expect(page).not.toContain("Rien à réclamer");
    expect(marquerPaye()).toBeNull();
  });

  it("avec 1 centime restant, reste « En retard »", async () => {
    etat.facture = facture(59_999);
    const page = await afficher();
    expect(page).toContain("En retard");
    expect(page).not.toContain("Soldée");
    expect(page).not.toContain("Rien à réclamer");
    expect(marquerPaye()).not.toBeNull();
  });

  it("trop-perçu : nommé et en positif, pas « Reste dû : -300 € »", async () => {
    etat.facture = { ...facture(150_000, false), statut: "payee" };
    const page = await afficher();
    expect(page).toContain("Trop-perçu300,00 €");
    expect(page).not.toContain("Reste dû (net)");
  });

  it("sans avoir, rien ne change", async () => {
    etat.facture = facture(60_000, false);
    expect(await afficher()).toContain("En retard");
  });
});
