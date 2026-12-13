// @vitest-environment jsdom
// Après un envoi réussi, la page serveur repasse à « en relecture » (`peutEnvoyer` faux) : le « Merci, c'est
// envoyé » ne doit pas partir avec le formulaire. Regression de 16.7 (le message n'était visible qu'un instant).
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("./actions", () => ({ demanderMaPageAction: vi.fn(async () => ({ ok: true })) }));

import { FormulairePage } from "./FormulairePage";
import { TEXTES_PAGE as T } from "./textes";

const props = {
  id: "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b",
  jeton: "jeton",
  prenom: "Marie",
  questions: [],
  aDejaUnePhoto: true,
  presentationMin: 10,
  criteres: [],
  clause: { titre: "Clause", texte: "Texte" },
};

afterEach(cleanup);

describe("FormulairePage — après l'envoi", () => {
  it("garde le « Merci » quand la page serveur n'autorise plus l'envoi", async () => {
    const { container, rerender } = render(<FormulairePage {...props} peutEnvoyer />);
    fireEvent.click(screen.getByRole("checkbox", { name: /Je confirme la clause/ }));
    await act(async () => {
      fireEvent.submit(container.querySelector("form")!);
    });
    expect(refresh).toHaveBeenCalled();
    rerender(<FormulairePage {...props} peutEnvoyer={false} />);
    expect(screen.getByRole("status").textContent).toContain(T.merci);
  });

  it("n'affiche rien quand l'envoi n'est pas possible et que rien n'a été envoyé", () => {
    const { container } = render(<FormulairePage {...props} peutEnvoyer={false} />);
    expect(container.innerHTML).toBe("");
  });
});
