/**
 * Recette LOT-6 : sur une page provisoire, la case de rappel ne cite pas la personne (elle ne reçoit pas les
 * coordonnées) : seulement Axion-IA.com. Page validée : inchangé.
 */
import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";

vi.mock("next/dynamic", () => ({ default: () => () => null }));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
}));
vi.mock("@/components/forms/TurnstileWidget", () => ({
  useTurnstileToken: () => ({ token: "", widget: null, reset: () => undefined, blocked: false }),
}));

import { FormulaireEcrireA } from "../FormulaireEcrireA";

const action = vi.fn();

function libelleRappel(provisoire: boolean): string {
  const { container, unmount } = render(
    <FormulaireEcrireA
      action={action}
      prenom="Léa"
      accord="f"
      depuisAppel="x"
      provisoire={provisoire}
    />,
  );
  const t = container.querySelector('label[for="ecrire-rappel"]')?.textContent?.trim() ?? "";
  unmount();
  return t;
}

describe("case de rappel du formulaire « Écrire à »", () => {
  it("page provisoire : Axion-IA.com seulement, jamais le prénom", () => {
    const t = libelleRappel(true);
    expect(t).toBe("J'accepte d'être rappelé(e) par Axion-IA.com au sujet de cette demande.");
    expect(t).not.toContain("Léa");
  });
  it("page validée : la personne ou Axion-IA.com", () => {
    expect(libelleRappel(false)).toContain("par Léa ou par Axion-IA.com");
  });
});
