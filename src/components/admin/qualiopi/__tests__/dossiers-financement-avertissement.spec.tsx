/**
 * Décision du financeur enregistrée, parts du dossier non recalculées : le panneau dit les deux.
 * Il montre aussi les notes du dossier et ses parts, que l'avertissement demande de vérifier.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
const a = vi.hoisted(() => ({ transition: vi.fn() }));
vi.mock("@/server/actions/qualiopi/facturation-hub", () => ({
  creerDossierFinancementAction: vi.fn(),
  transitionnerDossierAction: (...x: unknown[]) => a.transition(...x),
}));

import { DossiersFinancementPanel } from "../DossiersFinancementPanel";

const dossier = {
  id: "d-1",
  type: "opco",
  statut: "envoye",
  financeurNom: "Atlas",
  clientRaisonSociale: "Acme",
  numeroDossierExterne: null,
  montantDemandeCents: 100_000,
  montantAccordeCents: null,
  subrogation: true,
  nbPayeurs: 1,
};
const refuser = () => {
  render(<DossiersFinancementPanel dossiers={[dossier]} clients={[]} canWrite />);
  fireEvent.click(screen.getByRole("button", { name: "→ Refusé" }));
};

beforeEach(() => a.transition.mockReset());
afterEach(cleanup);

describe("DossiersFinancementPanel — parts non recalculées", () => {
  it("le statut est annoncé ET l'avertissement s'affiche", async () => {
    a.transition.mockResolvedValue({
      data: { statut: "refuse", avertissement: "Parts à vérifier." },
    });
    refuser();
    expect((await screen.findByRole("alert")).textContent).toBe("Parts à vérifier.");
    expect(screen.getByText("Dossier → Refusé.")).toBeTruthy();
  });

  it("parts recalculées : aucun avertissement", async () => {
    a.transition.mockResolvedValue({ data: { statut: "refuse" } });
    refuser();
    expect(await screen.findByText("Dossier → Refusé.")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("DossiersFinancementPanel — notes et parts du dossier", () => {
  const afficher = (p: object) =>
    render(
      <DossiersFinancementPanel dossiers={[{ ...dossier, ...p }]} clients={[]} canWrite={false} />,
    );

  it("🔴 les notes s'affichent en texte brut, sauts de ligne gardés", () => {
    const notes = "[01/12/2026] Refus déclaré : à vérifier.\n[02/12/2026] <b>Parts</b> à vérifier.";
    const { container } = afficher({ notes });
    const p = screen.getByText(/Refus déclaré/);
    expect(p.textContent).toBe(notes);
    expect(p.className).toContain("whitespace-pre-line");
    expect(container.querySelector("b")).toBeNull();
  });

  it.each([undefined, null, "", " \n "])("notes vides (%j) : rien d'affiché", (notes) => {
    afficher(notes === undefined ? {} : { notes });
    expect(screen.queryByText("Notes du dossier")).toBeNull();
    expect(screen.queryByRole("list", { name: "Parts du dossier" })).toBeNull();
  });

  it("🔴 chaque part dit qui paie, combien, et si une facture l'engage", () => {
    afficher({
      parts: [
        { id: "p1", payeur: "OPCO (Atlas)", montantCents: 60_000, factureCents: 60_000 },
        { id: "p2", payeur: "Entreprise (Acme)", montantCents: 40_000, factureCents: null },
        { id: "p3", payeur: "France Travail", montantCents: 30_000, factureCents: 10_000 },
      ],
    });
    const lignes = [...screen.getByRole("list", { name: "Parts du dossier" }).children].map((l) =>
      l.textContent?.replace(/\s/g, " "),
    );
    expect(lignes).toEqual([
      "OPCO (Atlas) : 600,00 € HT · déjà facturée",
      "Entreprise (Acme) : 400,00 € HT · non facturée",
      "France Travail : 300,00 € HT · déjà facturée pour 100,00 € HT",
    ]);
  });
});
