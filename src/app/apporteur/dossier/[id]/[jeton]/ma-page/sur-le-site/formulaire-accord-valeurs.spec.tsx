/**
 * Recette LOT-6, défaut 1 (bloquant) : l'accord donné depuis l'espace était toujours refusé, car les cases
 * envoyaient « on » alors que `actions.ts` exige « 1 ». Ici la FormData vient du VRAI formulaire rendu
 * (`new FormData(form)`), jamais fabriquée à la main.
 */
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render } from "@testing-library/react";

vi.mock("./actions", () => ({ accorderSurLeSiteAction: vi.fn() }));

import { FormulaireSurLeSite } from "./FormulaireSurLeSite";

const DEPARTEMENTS = [{ code: "38", nom: "Isère" }];

describe("FormulaireSurLeSite : ce que le serveur reçoit vraiment", () => {
  it("case cochée + département : pageProvisoire=1 ; ville cochée : provisoireVille=1", () => {
    const { container } = render(
      <FormulaireSurLeSite id="abc" jeton="tok" departements={DEPARTEMENTS} />,
    );
    fireEvent.click(container.querySelector('input[name="pageProvisoire"]')!);
    fireEvent.change(container.querySelector('select[name="provisoireDepartement"]')!, {
      target: { value: "38" },
    });
    fireEvent.click(container.querySelector('input[name="provisoireVille"]')!);
    fireEvent.change(container.querySelector('input[name="provisoireCommune"]')!, {
      target: { value: "Voiron" },
    });
    const fd = new FormData(container.querySelector("form")!);
    expect(fd.get("pageProvisoire")).toBe("1");
    expect(fd.get("provisoireVille")).toBe("1");
    expect(fd.get("provisoireDepartement")).toBe("38");
    expect(fd.get("provisoireCommune")).toBe("Voiron");
    expect(fd.get("id")).toBe("abc");
  });

  it("case non cochée : rien n'est envoyé", () => {
    const { container } = render(
      <FormulaireSurLeSite id="abc" jeton="tok" departements={DEPARTEMENTS} />,
    );
    const fd = new FormData(container.querySelector("form")!);
    expect(fd.get("pageProvisoire")).toBeNull();
  });
});
