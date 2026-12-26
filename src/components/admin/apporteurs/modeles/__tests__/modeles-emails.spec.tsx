import { render, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ apercu: vi.fn(), enregistrer: vi.fn(), reinit: vi.fn() }));
vi.mock("@/features/apporteurs-reseau/actions-modeles-emails", () => ({
  apercuModeleAction: (i: unknown) => h.apercu(i),
  enregistrerModeleAction: (i: unknown) => h.enregistrer(i),
  reinitialiserModeleAction: (i: unknown) => h.reinit(i),
}));

import { ModelesEmails, type ModeleAffiche } from "../ModelesEmails";

const M: ModeleAffiche = {
  gabarit: "apporteur-kbis-a-deposer",
  libelle: "Apporteur : Kbis à déposer",
  objetDefaut: "Un Kbis et on repart",
  texteDefaut: "Merci !\n\n{lien}",
  objet: null,
  texte: null,
  variables: ["{prenom}", "{lien}"],
};

beforeEach(() => {
  vi.clearAllMocks();
  h.enregistrer.mockResolvedValue({ ok: true, message: "Modèle enregistré." });
  h.reinit.mockResolvedValue({ ok: true, message: "Modèle d'origine rétabli." });
  h.apercu.mockResolvedValue({
    ok: true,
    sujet: "Un Kbis et on repart",
    empreinte: "vue",
    apercu: { html: "<p>ok</p>", texte: "ok", objet: "Un Kbis et on repart" },
  });
});

describe("Modèles d'e-mails (console)", () => {
  it("part du défaut du code, enregistre l'objet et le texte modifiés", async () => {
    const u = userEvent.setup();
    render(<ModelesEmails modeles={[M]} />);
    const objet = screen.getByLabelText("Objet") as HTMLInputElement;
    expect(objet.value).toBe("Un Kbis et on repart");
    await u.clear(objet);
    await u.type(objet, "Coucou, un Kbis ?");
    await u.click(screen.getByRole("button", { name: "Voir l'aperçu" }));
    await u.click(screen.getByRole("button", { name: "Enregistrer" }));
    await waitFor(() =>
      expect(h.enregistrer).toHaveBeenCalledWith({
        gabarit: "apporteur-kbis-a-deposer",
        objet: "Coucou, un Kbis ?",
        texte: "Merci !\n\n{lien}",
        empreinte: "vue",
      }),
    );
    expect(await screen.findByText("Modèle enregistré.")).toBeTruthy();
  });
  it("affiche l'aperçu exact", async () => {
    const u = userEvent.setup();
    render(<ModelesEmails modeles={[M]} />);
    await u.click(screen.getByRole("button", { name: "Voir l'aperçu" }));
    expect(await screen.findByTitle("Aperçu : Un Kbis et on repart")).toBeTruthy();
  });
  it("« Revenir au modèle d'origine » rétablit le défaut", async () => {
    const u = userEvent.setup();
    render(<ModelesEmails modeles={[{ ...M, objet: "Autre", texte: "Autre texte" }]} />);
    const retour = screen.getByRole("button", { name: "Revenir au modèle d'origine" });
    await u.click(retour);
    await waitFor(() => expect(h.reinit).toHaveBeenCalledWith({ gabarit: M.gabarit }));
    await waitFor(() =>
      expect((screen.getByLabelText("Objet") as HTMLInputElement).value).toBe(M.objetDefaut),
    );
  });
  it("une erreur du serveur est montrée, sans rien changer", async () => {
    h.enregistrer.mockResolvedValue({ ok: false, message: "Variable inconnue : {prénom}." });
    const u = userEvent.setup();
    render(<ModelesEmails modeles={[M]} />);
    await u.click(screen.getByRole("button", { name: "Voir l'aperçu" }));
    await u.click(screen.getByRole("button", { name: "Enregistrer" }));
    expect((await screen.findByRole("alert")).textContent).toContain("{prénom}");
  });
  it("boutons toujours dans le même ordre (action, puis secondaires) et badge « Modèle modifié »", () => {
    render(<ModelesEmails modeles={[{ ...M, objet: "Autre", texte: "Autre texte" }]} />);
    const noms = screen.getAllByRole("button").map((b) => b.textContent);
    expect(noms).toEqual(["Enregistrer", "Voir l'aperçu", "Revenir au modèle d'origine"]);
    expect(screen.getByText("Modèle modifié")).toBeTruthy();
  });
  it("version à relire : alerte, texte d'origine lisible, signalements", () => {
    render(
      <ModelesEmails
        modeles={[
          {
            ...M,
            objet: "Autre",
            texte: "Autre texte",
            aRelire: true,
            signalements: ["Signalement d'essai."],
          },
        ]}
      />,
    );
    expect(screen.getByRole("alert").textContent).toContain("À relire");
    expect(screen.getByRole("alert").textContent).toContain(M.objetDefaut);
    expect(screen.getByText("Signalement d'essai.")).toBeTruthy();
  });
  it("« Enregistrer » est bloqué sans aperçu, et de nouveau après une retouche", async () => {
    const u = userEvent.setup();
    render(<ModelesEmails modeles={[M]} />);
    const bouton = screen.getByRole("button", { name: "Enregistrer" }) as HTMLButtonElement;
    expect(bouton.disabled).toBe(true);
    await u.click(screen.getByRole("button", { name: "Voir l'aperçu" }));
    await waitFor(() => expect(bouton.disabled).toBe(false));
    await u.type(screen.getByLabelText("Objet"), "!");
    expect(bouton.disabled).toBe(true);
  });
});
