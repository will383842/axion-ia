/**
 * Page « À traiter » : la mention unique lue avant de contresigner un LOT nomme chaque pièce prête,
 * devis compris. Une pièce que le client n'a pas signée n'entre ni dans le lot, ni dans la mention.
 * Le bouton et le choix des pièces (`estContresignable`) sont les vrais.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({
  signatures: [] as unknown[],
  peutSigner: true,
  lot: vi.fn(),
}));

vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "u1", role: "admin" } }) }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/server/qualiopi/alertes/routage", () => ({ peutLireLesAlertes: () => true }));
vi.mock("@/server/admin/qualiopi-nav-counts", () => ({
  compterQualiopiNav: async () => ({ emails: 0, relances: 0, total: 0 }),
}));
vi.mock("@/server/qualiopi/alertes/alertes-service", () => ({
  listAlertes: async () => [],
}));
vi.mock("@/server/qualiopi/documents/signature/pieces-en-attente", () => ({
  listerPiecesEnAttente: async () => etat.signatures,
}));
vi.mock("@/server/qualiopi/satisfaction/retours-en-attente", () => ({
  listerRetoursEnAttente: async () => [],
}));
vi.mock("@/server/qualiopi/parcours/echeances-service", () => ({
  prochainesEcheances: async () => ({
    echeances: [],
    parSession: new Map(),
    troncature: null,
  }),
}));
vi.mock("@/server/qualiopi/sessions/dossiers-rouverts", () => ({
  DELAI_ALERTE_ROUVERT_JOURS: 7,
  listerDossiersRouvertsAnciens: async () => [],
}));
vi.mock("@/server/qualiopi/documents/signature/lire-horodatages", () => ({
  listerHorodatagesEnRetard: async () => [],
}));
vi.mock("@/server/qualiopi/sessions/verrou-dossier", () => ({
  chargerEtatsVerrou: async () => new Map(),
  dateHeureParis: () => "01/11/2026 09:00",
  dossierFige: () => false,
}));
vi.mock("@/server/qualiopi/documents/signature/garde-engagement", () => ({
  peutSignerPourOrganisme: () => etat.peutSigner,
}));
vi.mock("@/server/qualiopi/documents/signature/relance-partie", () => ({
  partieARelancer: () => "client",
}));
vi.mock("@/server/qualiopi/parcours/cible-etape", () => ({ hrefEtape: () => "/cible" }));
vi.mock("@/server/qualiopi/parcours/etape-dossier-clos", () => ({
  etapeBloqueeParLeVerrou: () => false,
  MENTION_GESTE_VERROUILLE: "verrouillé",
}));
vi.mock("@/server/qualiopi/parcours/session-parcours", () => ({ CIBLE_SIGNATURE_PIECES: "sig" }));
vi.mock("@/components/admin/qualiopi/BlocHorodatagesEnRetard", () => ({
  BlocHorodatagesEnRetard: () => null,
}));
vi.mock("@/components/admin/qualiopi/RelancerSignatureButton", () => ({
  RelancerSignatureButton: () => <button type="button">Relancer la signature</button>,
}));
vi.mock("@/server/qualiopi/documents/organisme", () => ({
  getOrganismeIdentite: async () => ({ raisonSociale: "Organisme Essai" }),
}));
vi.mock("@/components/admin/qualiopi/RelancerQuestionnaireButton", () => ({
  RelancerQuestionnaireButton: () => <button type="button">Relancer le questionnaire</button>,
}));
vi.mock("@/server/actions/qualiopi/piece-signature", () => ({
  contresignerParLotAction: etat.lot,
}));

import { mentionContresignatureLot } from "@/server/qualiopi/documents/signature/mention-contresignature";
import ATraiterPage from "../page";

const piece = (id: string, type: string, numero: string, parties: string[]) => ({
  id,
  type,
  numero,
  statutSignature: parties.length > 0 ? "partielle" : "en_attente",
  updatedAt: new Date(),
  sessionId: null,
  trainerId: null,
  session: null,
  signatures: parties.map((partie) => ({ partie })),
});
const DEVIS = piece("d1", "devis", "AXI-DEV-1", ["client"]);
const CONVENTION = piece("d2", "convention", "AXI-CV-2", ["client"]);
const NON_SIGNE = piece("d3", "devis", "AXI-DEV-3", []);

async function rendre() {
  render(await ATraiterPage({ params: Promise.resolve({ locale: "fr", adminPrefix: "admin" }) }));
}

beforeEach(() => {
  etat.signatures = [DEVIS, CONVENTION, NON_SIGNE];
  etat.peutSigner = true;
  etat.lot.mockReset().mockResolvedValue({ ok: false, message: "Rechargez." });
});
afterEach(cleanup);

describe("page À traiter : mention lue avant de contresigner un lot", () => {
  it("devis et convention prêts : mention entière après le premier clic, puis envoi", async () => {
    const attendue = mentionContresignatureLot([DEVIS, CONVENTION], "Organisme Essai")!;
    await rendre();
    expect(screen.queryByTestId("mention-avant-signature")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Contresigner les 2 pièces/ }));

    const bloc = screen.getByTestId("mention-avant-signature");
    expect([...bloc.querySelectorAll("p")].map((p) => p.textContent)).toEqual([...attendue.textes]);
    expect(bloc.textContent).toContain("AXI-DEV-1");
    expect(bloc.textContent).toContain("AXI-CV-2");
    expect(bloc.textContent).not.toContain("AXI-DEV-3");

    fireEvent.click(screen.getByRole("button", { name: /Confirmer/ }));
    await waitFor(() =>
      expect(etat.lot).toHaveBeenCalledWith({
        ids: ["d1", "d2"],
        methode: "confirmation_accessible",
        mentionVersionAffichee: attendue.version,
      }),
    );
  });

  it("rôle qui ne signe pas pour l'organisme : ni bouton de lot, ni mention", async () => {
    etat.peutSigner = false;
    await rendre();
    expect(screen.getByText(/AXI-DEV-1/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Contresigner les/ })).toBeNull();
    expect(screen.queryByTestId("mention-avant-signature")).toBeNull();
  });
});
