import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";

import type { FichePublique } from "@/lib/equipe";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...rest }: { href: string; children?: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { CartePersonne } from "../SectionsHub";

const fiche: FichePublique = {
  slug: "alice",
  categorie: "apporteur",
  estDirigeantPrincipal: false,
  accord: "n",
  fonction: "",
  reponseQui: "",
  afficherSurCarte: true,
  nom: "Alice",
  initiales: "A",
};

describe("CartePersonne — lien vers la fiche", () => {
  it("le href est celui reçu, sans second préfixe de langue", () => {
    const { container } = render(<CartePersonne fiche={fiche} href="/fr/equipe/alice" />);
    const a = container.querySelector("a.voir");
    expect(a?.getAttribute("href")).toBe("/fr/equipe/alice");
    expect(container.innerHTML).not.toContain("/fr/fr/");
  });
});
