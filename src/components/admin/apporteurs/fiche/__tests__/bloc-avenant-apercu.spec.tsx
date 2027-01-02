// « Proposer l'avenant », « Relancer », « Retirer la proposition » : aperçu AVANT l'envoi.
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  apercu: vi.fn(),
  proposer: vi.fn(),
  relancer: vi.fn(),
  retirer: vi.fn(),
  enregistrer: vi.fn(),
}));
vi.mock("@/features/apporteurs-reseau/avenant/console-actions", () => ({
  apercuAvenantAction: m.apercu,
  proposerAvenantAction: m.proposer,
  relancerAvenantAction: m.relancer,
  retirerPropositionAvenantAction: m.retirer,
  enregistrerAcceptationAvenantAction: m.enregistrer,
}));

import { BlocAvenant } from "../BlocAvenant";

const ligne = {
  statut: "propose" as const,
  proposeLe: "01/11/2026",
  relanceLe: null,
  accepteLe: null,
  enregistreLe: null,
  aPreuve: false,
  pdfHref: null,
};
const rendre = (over: Record<string, unknown> = {}) =>
  render(
    <BlocAvenant
      apporteurId="a1"
      eligibilite
      versionSignee="2.6"
      ligne={null}
      relancePossible={false}
      enregistrable={false}
      {...over}
    />,
  );
const email = {
  sujet: "Un avenant à votre contrat",
  html: "<p>x</p>",
  destinataire: "camille@exemple.test",
  apercu: {
    html: "<p>x</p>",
    texte: "x",
    objet: "Un avenant à votre contrat",
    a: "camille@exemple.test",
  },
};

// Les boutons restent grisés tant que la transition de l'aperçu n'est pas terminée.
const bouton = async (nom: string | RegExp) => {
  const b = await screen.findByRole("button", { name: nom });
  await waitFor(() => expect((b as HTMLButtonElement).disabled).toBe(false));
  return b;
};

beforeEach(() => {
  for (const f of Object.values(m)) f.mockReset();
  m.proposer.mockResolvedValue({ ok: true, message: "Avenant proposé, e-mail en file." });
  m.relancer.mockResolvedValue({ ok: true, message: "Relance envoyée." });
  m.retirer.mockResolvedValue({ ok: true, message: "Proposition retirée." });
});
afterEach(cleanup);

describe("BlocAvenant : aperçu avant envoi", () => {
  it("« Proposer » : le premier clic montre l'aperçu, rien ne part ; « Confirmer » envoie", async () => {
    m.apercu.mockResolvedValue({ ok: true, geste: "proposer", email, lignes: [] });
    rendre();
    fireEvent.click(screen.getByRole("button", { name: /Proposer l'avenant 2.8/ }));
    await waitFor(() =>
      expect(screen.getAllByText(/camille@exemple.test/).length).toBeGreaterThan(0),
    );
    expect(m.apercu).toHaveBeenCalledWith({ apporteurId: "a1", geste: "proposer" });
    expect(m.proposer).not.toHaveBeenCalled();
    fireEvent.click(await bouton(/Confirmer/));
    await waitFor(() => expect(m.proposer).toHaveBeenCalledWith({ apporteurId: "a1" }));
  });

  it("« Déposer dans son espace, sans e-mail » : le choix part avec la version montrée", async () => {
    m.apercu.mockResolvedValue({
      ok: true,
      geste: "proposer",
      email,
      lignes: [],
      versionCible: "2.13",
    });
    rendre();
    fireEvent.click(screen.getByRole("button", { name: /Proposer l'avenant 2.8/ }));
    fireEvent.click(await bouton("Déposer dans son espace, sans e-mail"));
    await waitFor(() =>
      expect(m.proposer).toHaveBeenCalledWith({
        apporteurId: "a1",
        versionAffichee: "2.13",
        sansEmail: true,
      }),
    );
  });

  it("« Relancer » ne propose pas le dépôt sans e-mail", async () => {
    m.apercu.mockResolvedValue({ ok: true, geste: "relancer", email, lignes: [] });
    rendre({ ligne, relancePossible: true });
    fireEvent.click(screen.getByRole("button", { name: "Relancer" }));
    await bouton(/Confirmer/);
    expect(screen.queryByRole("button", { name: /sans e-mail/ })).toBeNull();
  });

  it("« Annuler » ferme l'aperçu sans rien envoyer", async () => {
    m.apercu.mockResolvedValue({ ok: true, geste: "proposer", email, lignes: [] });
    rendre();
    fireEvent.click(screen.getByRole("button", { name: /Proposer l'avenant 2.8/ }));
    fireEvent.click(await bouton("Annuler"));
    await waitFor(() => expect(screen.queryByRole("button", { name: /Confirmer/ })).toBeNull());
    expect(m.proposer).not.toHaveBeenCalled();
  });

  it("« Relancer » : aperçu puis confirmation", async () => {
    m.apercu.mockResolvedValue({ ok: true, geste: "relancer", email, lignes: [] });
    rendre({ ligne, relancePossible: true });
    fireEvent.click(screen.getByRole("button", { name: "Relancer" }));
    await bouton(/Confirmer/);
    expect(m.relancer).not.toHaveBeenCalled();
    fireEvent.click(await bouton(/Confirmer/));
    await waitFor(() => expect(m.relancer).toHaveBeenCalledWith({ apporteurId: "a1" }));
  });

  it("« Retirer » : l'aperçu dit qu'aucun e-mail ne part, puis confirmation", async () => {
    m.apercu.mockResolvedValue({
      ok: true,
      geste: "retirer",
      email: null,
      lignes: ["Aucun e-mail ne part."],
    });
    rendre({ ligne });
    fireEvent.click(screen.getByRole("button", { name: "Retirer la proposition" }));
    await waitFor(() => expect(screen.getByText(/Aucun e-mail ne part/)).toBeTruthy());
    expect(m.retirer).not.toHaveBeenCalled();
    fireEvent.click(await bouton(/Confirmer/));
    await waitFor(() => expect(m.retirer).toHaveBeenCalledWith({ apporteurId: "a1" }));
  });

  it("aperçu refusé : le message s'affiche et rien ne part", async () => {
    m.apercu.mockResolvedValue({ ok: false, message: "Pas éligible." });
    rendre();
    fireEvent.click(screen.getByRole("button", { name: /Proposer l'avenant 2.8/ }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("Pas éligible"));
    expect(m.proposer).not.toHaveBeenCalled();
  });
});
