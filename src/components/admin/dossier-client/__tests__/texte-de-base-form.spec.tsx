// Un refus ne doit pas effacer la saisie : message ET texte saisi restent à l'écran.
import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ action: vi.fn() }));
vi.mock("@/features/questionnaire-preaudit/actions", () => ({
  enregistrerGabaritInvitationAction: h.action,
}));

import { TexteDeBaseForm } from "../TexteDeBaseForm";

const rendre = () =>
  render(
    <TexteDeBaseForm
      objet="Objet enregistré"
      corps="Texte enregistré"
      classeChamp="c"
      classeLibelle="l"
    >
      {null}
    </TexteDeBaseForm>,
  );

describe("formulaire du texte de base", () => {
  it("texte refusé : le message s'affiche et le texte saisi est toujours là", async () => {
    h.action.mockImplementation(async (_p: unknown, fd: FormData) => ({
      ok: false,
      message: "Aucun délai dans un modèle d'e-mail.",
      saisie: { objet: String(fd.get("base_objet")), corps: String(fd.get("base_corps")) },
    }));
    const u = userEvent.setup();
    rendre();
    const corps = screen.getByRole("textbox", { name: /Texte de base/ }) as HTMLTextAreaElement;
    const objet = screen.getByRole("textbox", { name: /Objet de base/ }) as HTMLInputElement;
    await u.clear(corps);
    await u.type(corps, "Réponse sous 48 h");
    await u.clear(objet);
    await u.type(objet, "Mon objet");
    await u.click(screen.getByRole("button", { name: "Enregistrer le texte de base" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Aucun délai");
    expect(corps.value).toBe("Réponse sous 48 h");
    expect(objet.value).toBe("Mon objet");
  });
});
