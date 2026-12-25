/**
 * Les tableaux du contrat lisible sont dans une région défilante : atteignable au clavier et nommée
 * (règle d'accessibilité « scrollable-region-focusable »).
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { ContratLisible } from "../ContratLisible";

afterEach(cleanup);

describe("ContratLisible : tableaux", () => {
  it("chaque tableau est une région nommée, atteignable au clavier", () => {
    render(
      <ContratLisible
        tableauxAuClavier
        texte={"| A | B |\n| - | - |\n| 1 | 2 |\n\nTexte.\n\n| C |\n| - |\n| 3 |"}
      />,
    );
    const regions = screen.getAllByRole("region", { name: /Tableau du contrat/ });
    expect(regions).toHaveLength(2);
    for (const r of regions) {
      expect(r.getAttribute("tabindex")).toBe("0");
      expect(r.querySelector("table")).not.toBeNull();
    }
  });

  it("sans l'option : le rendu d'avant, aucune région ajoutée", () => {
    render(<ContratLisible texte={"| A |\n| - |\n| 1 |"} />);
    expect(screen.queryByRole("region")).toBeNull();
  });
});
