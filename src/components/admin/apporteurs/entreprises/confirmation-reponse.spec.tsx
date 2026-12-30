// La confirmation d'une réponse doit survivre au retrait de la carte (liste rafraîchie par l'action).
// On simule le retour de l'action : la carte est démontée au moment où la réponse arrive.
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ repondre: vi.fn(), apercu: vi.fn(), renvoyer: vi.fn() }));

vi.mock("@/features/apporteurs-reseau/actions-presentations", () => ({
  apercuReponseAction: (...a: unknown[]) => h.apercu(...a),
  repondreAction: (...a: unknown[]) => h.repondre(...a),
  renvoyerReponseAction: (...a: unknown[]) => h.renvoyer(...a),
}));
vi.mock("@/components/admin/ui/LecteurEmail", () => ({
  LecteurEmail: ({ titre }: { titre: string }) => <div>{titre}</div>,
}));

import { ReponsePresentation } from "./ReponsePresentation";

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

/** Une liste qui retire la carte dès que l'action rend sa réponse, comme le fait le rafraîchissement. */
function Liste() {
  const [presente] = useState(true);
  return (
    <div>
      {presente ? (
        <article>
          <ReponsePresentation id="p1" nomFamilleSuggere="Dupont" entreprise="ACME (essai)" />
        </article>
      ) : null}
    </div>
  );
}

async function repondre() {
  h.apercu.mockResolvedValue({
    etat: "apercu",
    emails: [{ destinataire: "x@exemple.invalid", sujet: "Sujet", apercu: {} }],
  });
  // L'action réussit ; au même moment la carte quitte la liste.
  h.repondre.mockImplementation(async () => ({ etat: "ok", message: "Réponse envoyée." }));
  fireEvent.click(screen.getByRole("button", { name: "Bien reçu" }));
  fireEvent.click(screen.getByRole("button", { name: "Voir les e-mails avant envoi" }));
  fireEvent.click(await screen.findByRole("button", { name: "Envoyer" }));
  await waitFor(() => expect(h.repondre).toHaveBeenCalledTimes(1));
}

describe("confirmation d'une réponse à une entreprise présentée", () => {
  it("la cause : sans fournisseur, une carte retirée au retour de l'action emporte sa confirmation", async () => {
    function ListeQuiRetire() {
      const [presente, setPresente] = useState(true);
      return presente ? (
        <article>
          <ReponsePresentation id="p1" nomFamilleSuggere="Dupont" />
          <button type="button" onClick={() => setPresente(false)}>
            retirer
          </button>
        </article>
      ) : null;
    }
    h.repondre.mockImplementation(async () => {
      queueMicrotask(() => fireEvent.click(screen.getByRole("button", { name: "retirer" })));
      return { etat: "ok", message: "Réponse envoyée." };
    });
    h.apercu.mockResolvedValue({
      etat: "apercu",
      emails: [{ destinataire: "x@exemple.invalid", sujet: "Sujet", apercu: {} }],
    });
    render(<ListeQuiRetire />);
    fireEvent.click(screen.getByRole("button", { name: "Bien reçu" }));
    fireEvent.click(screen.getByRole("button", { name: "Voir les e-mails avant envoi" }));
    fireEvent.click(await screen.findByRole("button", { name: "Envoyer" }));
    await waitFor(() => expect(screen.queryByRole("article")).toBeNull());
    // Rien ne reste à l'écran : la confirmation est perdue.
    expect(screen.queryByText("Réponse envoyée.")).toBeNull();
  });

  it("reste visible quand la carte est retirée de la liste", async () => {
    const { FournisseurConfirmation, ZoneConfirmation } = await import("./ConfirmationReponse");
    function Page() {
      const [presente, setPresente] = useState(true);
      return (
        <FournisseurConfirmation onglet="a-traiter">
          <ZoneConfirmation />
          {presente ? (
            <article>
              <ReponsePresentation id="p1" nomFamilleSuggere="Dupont" entreprise="ACME (essai)" />
              <button type="button" onClick={() => setPresente(false)}>
                retirer
              </button>
            </article>
          ) : null}
        </FournisseurConfirmation>
      );
    }
    // La carte est démontée DÈS le retour de l'action.
    h.repondre.mockImplementation(async () => {
      queueMicrotask(() => fireEvent.click(screen.getByRole("button", { name: "retirer" })));
      return { etat: "ok", message: "Réponse envoyée." };
    });
    h.apercu.mockResolvedValue({
      etat: "apercu",
      emails: [{ destinataire: "x@exemple.invalid", sujet: "Sujet", apercu: {} }],
    });
    render(<Page />);
    const zone = screen.getByRole("status");
    expect(zone.textContent).toBe("");
    fireEvent.click(screen.getByRole("button", { name: "Bien reçu" }));
    fireEvent.click(screen.getByRole("button", { name: "Voir les e-mails avant envoi" }));
    fireEvent.click(await screen.findByRole("button", { name: "Envoyer" }));
    await waitFor(() => expect(screen.queryByRole("article")).toBeNull());
    expect(screen.getByRole("status").textContent).toContain("ACME (essai)");
    expect(screen.getByRole("status").textContent).toContain("Réponse envoyée.");
  });

  it("sans fournisseur : la confirmation reste dans la carte (affichage actuel)", async () => {
    render(<Liste />);
    await repondre();
    expect(await screen.findByText("Réponse envoyée.")).toBeTruthy();
    expect(screen.getByRole("status")).toBeTruthy();
  });

  it("l'erreur reste dans la carte, en alerte", async () => {
    const { FournisseurConfirmation, ZoneConfirmation } = await import("./ConfirmationReponse");
    h.apercu.mockResolvedValue({
      etat: "apercu",
      emails: [{ destinataire: "x@exemple.invalid", sujet: "Sujet", apercu: {} }],
    });
    h.repondre.mockResolvedValue({ etat: "erreur", message: "Envoi impossible." });
    render(
      <FournisseurConfirmation onglet="a-traiter">
        <ZoneConfirmation />
        <ReponsePresentation id="p1" nomFamilleSuggere="Dupont" entreprise="ACME (essai)" />
      </FournisseurConfirmation>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Bien reçu" }));
    fireEvent.click(screen.getByRole("button", { name: "Voir les e-mails avant envoi" }));
    fireEvent.click(await screen.findByRole("button", { name: "Envoyer" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Envoi impossible.");
    expect(screen.getByRole("status").textContent).toBe("");
  });

  it("refusée parce que déjà répondue : la carte part, la page dit pourquoi", async () => {
    const { FournisseurConfirmation, ZoneConfirmation } = await import("./ConfirmationReponse");
    h.apercu.mockResolvedValue({
      etat: "apercu",
      emails: [{ destinataire: "x@exemple.invalid", sujet: "Sujet", apercu: {} }],
    });
    h.repondre.mockResolvedValue({ etat: "erreur", message: "Déjà répondue." });
    const page = (presente: boolean) => (
      <FournisseurConfirmation onglet="a-traiter">
        <ZoneConfirmation />
        {presente ? (
          <ReponsePresentation id="p1" nomFamilleSuggere="Dupont" entreprise="ACME (essai)" />
        ) : null}
      </FournisseurConfirmation>
    );
    const { rerender } = render(page(true));
    fireEvent.click(screen.getByRole("button", { name: "Bien reçu" }));
    fireEvent.click(screen.getByRole("button", { name: "Voir les e-mails avant envoi" }));
    fireEvent.click(await screen.findByRole("button", { name: "Envoyer" }));
    await screen.findByRole("alert");
    rerender(page(false));
    expect(screen.getByRole("status").textContent).toContain("ACME (essai) : Déjà répondue.");
  });
});

describe("réponse enregistrée mais e-mail non parti", () => {
  it("avertissement et « Renvoyer l'e-mail de réponse », qui survivent à la carte", async () => {
    const { FournisseurConfirmation, ZoneConfirmation } = await import("./ConfirmationReponse");
    h.apercu.mockResolvedValue({
      etat: "apercu",
      emails: [{ destinataire: "x@exemple.invalid", sujet: "Sujet", apercu: {} }],
    });
    h.repondre.mockResolvedValue({
      etat: "ok",
      message: "Statut enregistré, mais l'e-mail n'est pas parti (indisponible).",
      aRenvoyer: true,
    });
    h.renvoyer.mockResolvedValue({ etat: "ok", message: "E-mail de réponse envoyé." });
    render(
      <FournisseurConfirmation onglet="a-traiter">
        <ZoneConfirmation />
        <ReponsePresentation id="p1" nomFamilleSuggere="Dupont" />
      </FournisseurConfirmation>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Déjà connue" }));
    fireEvent.click(screen.getByRole("button", { name: "Voir les e-mails avant envoi" }));
    fireEvent.click(await screen.findByRole("button", { name: "Envoyer" }));
    const renvoyer = await screen.findByRole("button", { name: "Renvoyer l'e-mail de réponse" });
    expect(screen.getByRole("status").className).toContain("warning");
    fireEvent.click(renvoyer);
    await waitFor(() =>
      expect(screen.getByRole("status").textContent).toContain("E-mail de réponse envoyé."),
    );
    expect(h.renvoyer).toHaveBeenCalledWith(
      expect.objectContaining({ id: "p1", reponse: "deja_connue" }),
    );
    expect(screen.queryByRole("button", { name: "Renvoyer l'e-mail de réponse" })).toBeNull();
  });
});
