import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Ameliorations } from "../_v2/Ameliorations";

describe("Ameliorations", () => {
  it("drapeau éteint : rien ne s'affiche", () => {
    const { container } = render(<Ameliorations donnees={{ etat: "eteint" }} />);
    expect(container.innerHTML).toBe("");
  });
  it("source illisible : « indisponible », pas 0", () => {
    render(<Ameliorations donnees={{ etat: "indisponible" }} />);
    expect(screen.getByText("indisponible")).toBeTruthy();
  });
  it("un rapport jamais vu renvoie à la Search Console, sans afficher zéro", () => {
    render(
      <Ameliorations
        donnees={{
          etat: "ok",
          pagesInspectees: 3,
          pagesAvecResultat: 1,
          pagesTronquees: 0,
          rapports: [
            {
              id: "offres-emploi",
              libelle: "Offres d'emploi",
              attendu: "à vérifier",
              pages: 0,
              pagesEnErreur: 0,
              pagesAvecAvertissement: 0,
              messages: [],
            },
          ],
          autresTypes: [],
        }}
      />,
    );
    expect(screen.getByText("non vu : à lire dans la Search Console")).toBeTruthy();
  });
});
