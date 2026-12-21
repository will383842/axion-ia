import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";

import type { FichePublique } from "@/lib/equipe";

import { CarteHub } from "../CarteHub";

const fiche = (
  slug: string,
  departement: string,
  extra: Partial<FichePublique> = {},
): FichePublique => ({
  slug,
  categorie: "partenaire",
  estDirigeantPrincipal: false,
  accord: "n",
  fonction: "",
  reponseQui: "",
  afficherSurCarte: true,
  nom: slug,
  initiales: "X",
  departement,
  ...extra,
});

describe("carte : siège et rôles ouverts", () => {
  it("montre le point « Siège » distinct, lié à Williams", () => {
    const { container } = render(<CarteHub fiches={[fiche("alice", "69")]} jsonLd={false} />);
    const s = container.querySelector("[data-siege] a");
    expect(s?.getAttribute("href")).toBe("/fr/equipe/williams");
    expect(s?.getAttribute("aria-label")).toContain("Williams Jullin, CEO, Direction");
    expect(container.querySelector(".leg .r-siege")?.textContent).toContain("Siège");
  });
  it("pas de siège sur une carte filtrée hors Isère", () => {
    const { container } = render(
      <CarteHub fiches={[fiche("alice", "69")]} filtre={{ departement: "69" }} jsonLd={false} />,
    );
    expect(container.querySelector("[data-siege]")).toBeNull();
  });
  it("un rôle ouvert a sa couleur, sa forme et sa légende", () => {
    const roleOuvert = {
      slug: "comptable",
      libelle: "Comptable",
      libellePluriel: "Comptables",
      jeton: "sage",
      forme: "losange" as const,
    };
    const { container } = render(
      <CarteHub fiches={[fiche("alice", "69", { roleOuvert })]} jsonLd={false} />,
    );
    const li = container.querySelector(".leg li.r-ouvert");
    expect(li?.textContent).toContain("Comptables");
    expect((li as HTMLElement).style.getPropertyValue("--rc")).toBe("var(--color-sage)");
    expect(container.querySelector(".leg li.r-part")).toBeNull();
    expect(container.querySelector('a.dot[aria-label*="Comptable"]')).not.toBeNull();
  });
});
