import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { EtatKbis } from "../EtatKbis";

describe("EtatKbis : la raison du registre est branchée sur la fiche", () => {
  it.each([
    ["indisponible", "Registre : indisponible, ne répond pas"],
    [undefined, "Registre : indisponible, ne répond pas"],
    [null, "Registre : indisponible, ne répond pas"],
    ["", "Registre : indisponible, ne répond pas"],
  ])("raison %s", (raison, libelle) => {
    render(<EtatKbis raison={raison} piece="aucune" />);
    expect(screen.getByTestId("etat-kbis")).toHaveTextContent(libelle);
    expect(screen.getByTestId("etat-kbis")).toHaveTextContent(
      "Justificatif d'immatriculation (Kbis, extrait RNE ou avis de situation SIRENE) non reçu",
    );
  });

  it("introuvable : un Kbis ne suffit pas, sans mention de Kbis ni de case", () => {
    for (const piece of ["aucune", "deposee", "a_retransmettre", "conforme"] as const) {
      const { unmount } = render(<EtatKbis raison="introuvable" piece={piece} />);
      const el = screen.getByTestId("etat-kbis");
      expect(el).toHaveTextContent("Registre : numéro introuvable");
      expect(el).toHaveTextContent("un Kbis ne suffit pas");
      expect(el).not.toHaveTextContent(
        "Justificatif d'immatriculation (Kbis, extrait RNE ou avis de situation SIRENE) non reçu",
      );
      expect(el).not.toHaveTextContent(/case/);
      unmount();
    }
  });

  it("l'état de la pièce se lit dans l'encart", () => {
    const { rerender } = render(<EtatKbis raison="indisponible" piece="deposee" />);
    expect(screen.getByTestId("etat-kbis")).toHaveTextContent("jugez-le");
    rerender(<EtatKbis raison="indisponible" piece="a_retransmettre" />);
    expect(screen.getByTestId("etat-kbis")).toHaveTextContent("à retransmettre");
    rerender(<EtatKbis raison="indisponible" piece="conforme" />);
    expect(screen.getByTestId("etat-kbis")).toHaveTextContent(
      "Justificatif d'immatriculation conforme",
    );
  });
});
