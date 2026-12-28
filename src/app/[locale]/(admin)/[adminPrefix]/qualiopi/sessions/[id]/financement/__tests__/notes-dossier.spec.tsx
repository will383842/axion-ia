/** Page Financement d'une session : les notes du dossier OPCO s'affichent, rien si elles sont vides. */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({
  notes: null as string | null,
  select: null as Record<string, unknown> | null,
}));

vi.mock("next/navigation", () => ({ notFound: vi.fn() }));
vi.mock("@/server/auth/garde-page", () => ({
  gardePage: () => Promise.resolve({ autorise: true, peutEcrire: false, role: "admin" }),
}));
vi.mock("@/components/admin/qualiopi/AcompteFormationPanel", () => ({
  AcompteFormationPanel: () => null,
}));
vi.mock("@/components/admin/qualiopi/SessionMontantForm", () => ({
  SessionMontantForm: () => null,
}));
vi.mock("@/components/admin/qualiopi/SetFinancementForm", () => ({
  SetFinancementForm: () => null,
}));
vi.mock("@/components/admin/qualiopi/PriseEnChargeForm", () => ({ PriseEnChargeForm: () => null }));
vi.mock("@/components/admin/qualiopi/GenererFactureButton", () => ({
  GenererFactureButton: () => null,
}));
vi.mock("@/components/admin/qualiopi/DepotOpcoPanel", () => ({ DepotOpcoPanel: () => null }));
vi.mock("@/components/admin/qualiopi/BandeauEtatFonds", () => ({ BandeauEtatFonds: () => null }));
vi.mock("@/server/qualiopi/financements/validation-service", () => ({
  getFinancementValidations: () => Promise.resolve([]),
}));
vi.mock("@/server/qualiopi/financements/regime-paiement-session", () => ({
  regimePaiementDeSession: () =>
    Promise.resolve({ regime: "inconnu", motif: "", dossierId: "d-1", confirmeParAccord: false }),
}));
vi.mock("@/server/qualiopi/financements/dossier-pret-a-deposer-lecture", () => ({
  chargerDossierPretADeposer: () => Promise.resolve({ bandeau: null, encart: {}, pieces: [] }),
}));
vi.mock("@/server/qualiopi/financements/suivi-entreprise/lecture", () => ({
  lireContexteSuivi: () => Promise.resolve(null),
}));
vi.mock("@/server/qualiopi/financements/estimation-opco-session", () => ({
  estimationOpcoDeSession: () => Promise.resolve(null),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    trainingSession: {
      findUnique: () =>
        Promise.resolve({
          id: "s-1",
          dateDebut: new Date("2027-03-01T09:00:00Z"),
          dateFin: new Date("2027-03-01T17:00:00Z"),
          financementType: "opco",
          opcoStatut: "refuse",
          opcoSubrogation: false,
          acompteDateVersement: null,
          conventionTripartiteSigneeAt: null,
          ftPoeiAccordFinancementAt: null,
          ftPoeiEngagementSigneAt: null,
          montantHtCents: 100_000,
          facturesFormation: [],
        }),
    },
    documentGenere: { count: () => Promise.resolve(0) },
    dossierFinancement: {
      findUnique: (a: { select: Record<string, unknown> }) => {
        etat.select = a.select;
        return Promise.resolve({
          depotFaitLe: null,
          numeroDossierExterne: null,
          accordEcritLe: null,
          notes: etat.notes,
        });
      },
    },
  },
}));

import FinancementSessionPage from "../page";

afterEach(cleanup);

const afficher = async (notes: string | null) => {
  etat.notes = notes;
  return render(
    await FinancementSessionPage({
      params: Promise.resolve({ locale: "fr", adminPrefix: "adm", id: "s-1" }),
    }),
  );
};

describe("notes du dossier de financement", () => {
  it("🔴 affichées en texte brut", async () => {
    const { container } = await afficher("Refus déclaré.\n<i>À vérifier</i>");
    expect(etat.select).toMatchObject({ notes: true });
    expect(screen.getByText(/Refus déclaré/).textContent).toBe("Refus déclaré.\n<i>À vérifier</i>");
    expect(container.querySelector("i")).toBeNull();
  });

  it("vides : rien", async () => {
    await afficher(null);
    expect(screen.queryByText("Notes du dossier")).toBeNull();
  });
});
