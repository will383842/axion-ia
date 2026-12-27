// Contrat 2.11 ALLUMÉ : la fiche (`BlocAvenant` avec `aProposer`) et « Proposer à tous » à deux blocs.
// Éteint (`aProposer` absent) : le rendu d'avant, mot pour mot.
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  apercu: vi.fn(),
  proposer: vi.fn(),
  relancer: vi.fn(),
  retirer: vi.fn(),
  enregistrer: vi.fn(),
  apercuTous: vi.fn(),
  proposerTous: vi.fn(),
}));
vi.mock("@/features/apporteurs-reseau/avenant/console-actions", () => ({
  apercuAvenantAction: m.apercu,
  proposerAvenantAction: m.proposer,
  relancerAvenantAction: m.relancer,
  retirerPropositionAvenantAction: m.retirer,
  enregistrerAcceptationAvenantAction: m.enregistrer,
  apercuTousEligiblesAction: m.apercuTous,
  proposerAvenantATousAction: m.proposerTous,
}));

import { BlocAvenant, type LigneAvenantAffichee } from "../BlocAvenant";
import { ProposerAvenantATous } from "../ProposerAvenantATous";

const ligne = (o: Partial<LigneAvenantAffichee> = {}): LigneAvenantAffichee => ({
  statut: "propose",
  proposeLe: "01/02/2027",
  relanceLe: null,
  accepteLe: null,
  enregistreLe: null,
  aPreuve: false,
  pdfHref: null,
  ...o,
});
const bloc = (o: Record<string, unknown> = {}) => (
  <BlocAvenant
    apporteurId="a1"
    eligibilite
    versionSignee="2.6"
    ligne={null}
    relancePossible={false}
    enregistrable={false}
    {...o}
  />
);
const bouton = async (nom: string | RegExp) => {
  const b = await screen.findByRole("button", { name: nom });
  await waitFor(() => expect((b as HTMLButtonElement).disabled).toBe(false));
  return b;
};

beforeEach(() => {
  for (const f of Object.values(m)) f.mockReset();
  m.proposer.mockResolvedValue({ ok: true, message: "Avenant proposé." });
  m.apercuTous.mockResolvedValue({
    ok: true,
    eligibles: [{ id: "a1", nom: "Alice", versionSignee: "2.9" }],
  });
  m.proposerTous.mockResolvedValue({ ok: true, message: "1 avenant proposé." });
});
afterEach(cleanup);

describe("BlocAvenant, contrat 2.11 allumé", () => {
  it("n° 1 à proposer : le bouton, la mention et la confirmation portent le n° 1 (2.8)", async () => {
    m.apercu.mockResolvedValue({ ok: true, geste: "proposer", email: null, lignes: ["x"] });
    render(bloc({ aProposer: { numero: 1, versionCible: "2.8" } }));
    fireEvent.click(screen.getByRole("button", { name: "Proposer l'avenant n° 1 (version 2.8)" }));
    expect(screen.getByText(/Version en vigueur → 2.8/)).toBeTruthy();
    fireEvent.click(await bouton("Confirmer : proposer l'avenant n° 1 (version 2.8)"));
    await waitFor(() => expect(m.proposer).toHaveBeenCalledWith({ apporteurId: "a1" }));
  });

  it("n° 1 enregistré, n° 2 à proposer : le bouton dit n° 2 (2.11) et la ligne dit « Dernier avenant (version 2.8) »", () => {
    render(
      bloc({
        versionSignee: "2.6",
        ligne: ligne({ statut: "enregistre", versionCible: "2.8", enregistreLe: "05/11/2026" }),
        aProposer: { numero: 2, versionCible: "2.11" },
      }),
    );
    expect(
      screen.getByRole("button", { name: "Proposer l'avenant n° 2 (version 2.11)" }),
    ).toBeTruthy();
    expect(screen.getByText(/Dernier avenant \(version 2.8\) — état :/)).toBeTruthy();
    expect(screen.getByText(/Version en vigueur → 2.11/)).toBeTruthy();
  });

  it("n° 2 déjà proposé : aucun bouton « Proposer », « Retirer » et « Relancer » restent", () => {
    render(
      bloc({
        ligne: ligne({ versionCible: "2.11" }),
        aProposer: null,
        relancePossible: true,
      }),
    );
    expect(screen.queryByRole("button", { name: /Proposer l'avenant/ })).toBeNull();
    expect(screen.getByRole("button", { name: "Retirer la proposition" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Relancer" })).toBeTruthy();
    expect(screen.getByText(/Dernier avenant \(version 2.11\) — état :/)).toBeTruthy();
  });

  it("rien à proposer (2.10 ou plus) : pas de bouton, et la raison est dite", () => {
    render(bloc({ versionSignee: "2.10", aProposer: null }));
    expect(screen.queryByRole("button", { name: /Proposer/ })).toBeNull();
    expect(screen.getByText(/aucun avenant à proposer pour la version en vigueur/)).toBeTruthy();
  });

  it("non éligible : pas de bouton même si un avenant serait à proposer", () => {
    render(bloc({ eligibilite: false, aProposer: { numero: 2, versionCible: "2.11" } }));
    expect(screen.queryByRole("button", { name: /Proposer/ })).toBeNull();
  });

  it("n° 2 enregistré avec son PDF : le lien dit « Avenant n° 2 (PDF) » ; le n° 1, « Avenant 2.8 (PDF) »", () => {
    const html2 = renderToStaticMarkup(
      bloc({
        ligne: ligne({ statut: "enregistre", versionCible: "2.11", pdfHref: "/pdf?ligne=2" }),
        aProposer: null,
      }),
    );
    expect(html2).toContain("Avenant n° 2 (PDF)");
    const html1 = renderToStaticMarkup(
      bloc({
        ligne: ligne({ statut: "enregistre", versionCible: "2.8", pdfHref: "/pdf" }),
        aProposer: null,
      }),
    );
    expect(html1).toContain("Avenant 2.8 (PDF)");
  });

  it("ÉTEINT (`aProposer` absent) : le rendu d'avant, sans mot de l'avenant n° 2", () => {
    const html = renderToStaticMarkup(bloc());
    expect(html).toContain("Proposer l&#x27;avenant 2.8");
    expect(html).toContain("Version signée 2.6 → 2.8");
    expect(html).not.toContain("n° 2");
    expect(html).not.toContain("Version en vigueur");
    // Une ligne n° 1 enregistrée garde le rendu d'avant.
    const n1 = renderToStaticMarkup(
      bloc({ ligne: ligne({ statut: "enregistre", versionCible: "2.8", pdfHref: "/pdf" }) }),
    );
    expect(n1).toContain("Avenant 2.8 (PDF)");
    expect(n1).not.toContain("Dernier avenant");
  });

  it("ÉTEINT après un avenant n° 2 enregistré : le libellé suit la version de la ligne, jamais « 2.8 »", () => {
    const avecLigne = renderToStaticMarkup(
      bloc({ ligne: ligne({ statut: "enregistre", versionCible: "2.11", pdfHref: "/pdf" }) }),
    );
    expect(avecLigne).toContain("Avenant n° 2 (PDF)");
    expect(avecLigne).not.toContain("Avenant 2.8 (PDF)");
  });
});

describe("« Proposer à tous » : un bloc par avenant", () => {
  it("deux blocs côte à côte : chacun interroge SON numéro et n'envoie que SON numéro", async () => {
    render(
      <>
        <section aria-label="b1">
          <ProposerAvenantATous numero={1} />
        </section>
        <section aria-label="b2">
          <ProposerAvenantATous numero={2} />
        </section>
      </>,
    );
    expect(
      screen.getByRole("button", { name: "Aperçu des éligibles à l'avenant n° 1 (version 2.8)" }),
    ).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: "Aperçu des éligibles à l'avenant n° 2 (version 2.11)" }),
    );
    await waitFor(() => expect(screen.getByText(/Alice/)).toBeTruthy());
    expect(m.apercuTous).toHaveBeenCalledTimes(1);
    expect(m.apercuTous).toHaveBeenCalledWith(2);

    const envoyer = screen.getByRole("button", {
      name: "Proposer l'avenant n° 2 (version 2.11) à tous",
    });
    expect((envoyer as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByLabelText(/relu la liste/));
    fireEvent.click(screen.getByLabelText(/e-mail « avenant proposé »/));
    fireEvent.click(envoyer);
    await waitFor(() => expect(m.proposerTous).toHaveBeenCalledTimes(1));
    expect(m.proposerTous).toHaveBeenCalledWith(2);
    // Le bloc du n° 1 n'a rien fait.
    expect(
      screen.getByRole("button", { name: "Aperçu des éligibles à l'avenant n° 1 (version 2.8)" }),
    ).toBeTruthy();
  });

  it("le bloc du n° 1 envoie le numéro 1", async () => {
    render(<ProposerAvenantATous numero={1} />);
    fireEvent.click(screen.getByRole("button", { name: /Aperçu des éligibles à l'avenant n° 1/ }));
    await waitFor(() => expect(screen.getByText(/Alice/)).toBeTruthy());
    fireEvent.click(screen.getByLabelText(/relu la liste/));
    fireEvent.click(screen.getByLabelText(/e-mail « avenant proposé »/));
    fireEvent.click(screen.getByRole("button", { name: /Proposer l'avenant n° 1 .* à tous/ }));
    await waitFor(() => expect(m.proposerTous).toHaveBeenCalledWith(1));
  });

  it("l'envoi reste fermé tant que les deux cases ne sont pas cochées, pour chaque bloc", async () => {
    render(<ProposerAvenantATous numero={2} />);
    fireEvent.click(screen.getByRole("button", { name: /Aperçu/ }));
    await waitFor(() => expect(screen.getByText(/Alice/)).toBeTruthy());
    const envoyer = screen.getByRole("button", { name: /à tous/ }) as HTMLButtonElement;
    fireEvent.click(screen.getByLabelText(/relu la liste/));
    expect(envoyer.disabled).toBe(true);
    expect(m.proposerTous).not.toHaveBeenCalled();
  });

  it("éteint (sans numéro) : le bloc d'avant, appel sans argument", async () => {
    render(<ProposerAvenantATous />);
    fireEvent.click(screen.getByRole("button", { name: "Aperçu des éligibles à l'avenant 2.8" }));
    await waitFor(() => expect(screen.getByText(/Alice/)).toBeTruthy());
    expect(m.apercuTous).toHaveBeenCalledWith();
    fireEvent.click(screen.getByLabelText(/relu la liste/));
    fireEvent.click(screen.getByLabelText(/e-mail « avenant proposé »/));
    fireEvent.click(screen.getByRole("button", { name: "Proposer l'avenant à tous" }));
    await waitFor(() => expect(m.proposerTous).toHaveBeenCalledWith());
  });
});

describe("avenant n° 4 sur la fiche", () => {
  it("nomme le n° 4 et son PDF", () => {
    const html = renderToStaticMarkup(
      bloc({
        ligne: ligne({ statut: "enregistre", versionCible: "2.13", pdfHref: "/pdf" }),
        aProposer: null,
      }),
    );
    expect(html).toContain("version 2.13");
    expect(html).toContain("Avenant n° 4 (PDF)");
    expect(html).not.toContain("Avenant 2.8 (PDF)");
  });

  it("refusé : la preuve gardée est celle du refus, jamais une acceptation", () => {
    const rendu = (statut: LigneAvenantAffichee["statut"]) =>
      renderToStaticMarkup(
        bloc({ ligne: ligne({ statut, versionCible: "2.13", aPreuve: true }), aProposer: null }),
      );
    expect(rendu("decline")).toContain("Preuve du refus enregistrée.");
    expect(rendu("decline")).not.toContain("acceptation");
    expect(rendu("accepte")).toContain("acceptation enregistrée.");
  });
});
