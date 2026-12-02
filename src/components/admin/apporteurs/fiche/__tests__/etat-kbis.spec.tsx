import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { EtatKbis } from "../EtatKbis";

describe("EtatKbis : la raison du registre est branchée sur la fiche", () => {
  it.each([
    ["introuvable", "Registre : numéro introuvable"],
    ["indisponible", "Registre : indisponible, ne répond pas"],
    [undefined, "Registre indisponible ou introuvable"],
  ])("raison %s", (raison, libelle) => {
    render(<EtatKbis raison={raison} piece="aucune" />);
    expect(screen.getByTestId("etat-kbis")).toHaveTextContent(libelle);
    expect(screen.getByTestId("etat-kbis")).toHaveTextContent("Kbis non reçu");
  });

  it("l'état de la pièce se lit dans l'encart", () => {
    const { rerender } = render(<EtatKbis raison="introuvable" piece="deposee" />);
    expect(screen.getByTestId("etat-kbis")).toHaveTextContent("jugez-le");
    rerender(<EtatKbis raison="introuvable" piece="a_retransmettre" />);
    expect(screen.getByTestId("etat-kbis")).toHaveTextContent("à retransmettre");
    rerender(<EtatKbis raison="introuvable" piece="conforme" />);
    expect(screen.getByTestId("etat-kbis")).toHaveTextContent("Kbis conforme");
  });
});
