// @vitest-environment jsdom
// « Ma page » v2, étape Secteurs : le champ « précisez le secteur » n'est PAS « facultatif » (la validation répond
// « Précisez votre secteur. » quand « Autre » est coché) : l'étiquette dit quand il est nécessaire.
import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("./actions-v2", () => ({
  enregistrerBrouillonAction: vi.fn(),
  enregistrerBrouillonAutoAction: vi.fn(),
  preparerMaPageAction: vi.fn(),
}));

import { FormulaireMaPageV2 } from "./FormulaireMaPageV2";

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(cleanup);

describe("secteur « Autre »", () => {
  it("l'étiquette dit « nécessaire si vous cochez « Autre » », jamais « facultatif »", () => {
    const { container } = render(
      <FormulaireMaPageV2
        id="6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b"
        jeton="jeton"
        brouillon={{
          reponses: { secteurs_choix: "Autre" },
          afficherVille: false,
          aUnePhoto: false,
          photoAvertissement: null,
          majAt: new Date("2026-12-05T10:00:00Z"),
        }}
        lienExemple="/fr/equipe/camille-lyon"
      />,
    );
    const champ = container.querySelector<HTMLInputElement>("#q-secteur_autre")!;
    const etiquette = container.querySelector<HTMLLabelElement>('label[for="q-secteur_autre"]')!;
    expect(etiquette.textContent).toContain("nécessaire si vous cochez « Autre »");
    expect(etiquette.textContent).not.toContain("facultatif");
    expect(champ.getAttribute("aria-required")).toBe("true");
  });
});
