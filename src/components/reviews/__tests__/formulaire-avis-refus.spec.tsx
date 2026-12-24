// @vitest-environment jsdom
// Refus du serveur : rien n'est perdu, le message est en tête du formulaire et reçoit le focus.
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FormulaireAvisClient } from "../FormulaireAvisClient";
import { FormulaireAvisCollaborateur } from "../FormulaireAvisCollaborateur";
import type { ActionFormulaireAvis } from "../etat-formulaire";

afterEach(cleanup);

const refus = () =>
  vi.fn<ActionFormulaireAvis>(async () => ({ message: "La photo est trop lourde.", saisie: {} }));
const envoi = { invitationId: "i", jeton: "j", locale: "fr" };

describe.each([
  [
    "client",
    (action: ActionFormulaireAvis) => (
      <FormulaireAvisClient {...envoi} action={action} replie valeurs={{ prenom: "Camille" }} />
    ),
  ],
  [
    "collaborateur",
    (action: ActionFormulaireAvis) => (
      <FormulaireAvisCollaborateur {...envoi} action={action} prenom={null} />
    ),
  ],
] as const)("formulaire %s", (_nom, monter) => {
  it("garde la saisie, la note et la case ; message en tête avec le focus, à chaque refus", async () => {
    const action = refus();
    const { container } = render(monter(action));
    const form = container.querySelector("form")!;
    const avis = container.querySelector<HTMLTextAreaElement>("#comment")!;
    const nom = container.querySelector<HTMLInputElement>("#lastName")!;
    const note = container.querySelector<HTMLInputElement>("#note-4")!;
    const accord = container.querySelector<HTMLInputElement>('[name="consent"]')!;
    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.change(avis, { target: { value: "Mon avis bien long" } });
    fireEvent.change(nom, { target: { value: "Durand" } });
    fireEvent.click(note);
    fireEvent.click(accord);

    for (const essai of [1, 2]) {
      nom.focus();
      fireEvent.submit(form);
      await waitFor(() => expect(action).toHaveBeenCalledTimes(essai));
      await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("alert")));
      expect(form.firstElementChild).toBe(screen.getByRole("alert"));
      expect(avis.value).toBe("Mon avis bien long");
      expect(nom.value).toBe("Durand");
      expect(note.checked).toBe(true);
      expect(accord.checked).toBe(true);
    }
    expect(action.mock.calls[0]![1].get("comment")).toBe("Mon avis bien long");
    expect(action.mock.calls[0]![1].get("jeton")).toBe("j");
  });
});
