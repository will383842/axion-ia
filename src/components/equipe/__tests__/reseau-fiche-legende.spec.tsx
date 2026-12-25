import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { ReseauFiche } from "../ReseauFiche";
import type { DonneesCarte } from "../carte-donnees";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...props }: { href: unknown; children?: unknown }) => (
    <a href={typeof href === "string" ? href : JSON.stringify(href)} {...(props as object)}>
      {children as never}
    </a>
  ),
}));

const fiche = (categorie: string, slug: string) =>
  ({ slug, nom: slug, categorie }) as unknown as DonneesCarte["amas"][number]["personnes"][number];

const carte: DonneesCarte = {
  amas: [
    {
      ancre: "a",
      libelle: "Lyon",
      lieux: {},
      positions: {},
      centre: { x: 500, y: 400 },
      personnes: [fiche("apporteur", "camille")],
      decalages: [{ x: 0, y: 0 }],
      outreMer: null,
    },
    {
      ancre: "b",
      libelle: "Nantes",
      lieux: {},
      positions: {},
      centre: { x: 300, y: 300 },
      personnes: [fiche("partenaire", "pierre")],
      decalages: [{ x: 0, y: 0 }],
      outreMer: null,
    },
  ],
  regions: [{ cle: "ara", ancre: "r", libelle: "Auvergne-Rhône-Alpes", villes: [] }],
  total: 2,
  parCategorie: [
    { categorie: "apporteur", nombre: 1 },
    { categorie: "partenaire", nombre: 1 },
  ],
  outreMerPresent: false,
};

const LEGENDE = 'ul[aria-label="Légende de la carte"] li';

describe("ReseauFiche : légende de la carte (vraies données)", () => {
  it("légende des rôles présents, « Vous êtes ici », aucun compteur de personnes ni de rôles", () => {
    const { container } = render(
      <ReseauFiche ville="Lyon" carte={carte} ici={{ x: 500, y: 400 }} />,
    );
    const legende = Array.from(container.querySelectorAll(LEGENDE)).map((li) => li.textContent);
    expect(legende).toEqual(["Collaborateurs et collaboratrices", "Partenaires", "Vous êtes ici"]);
    expect(container.querySelector("h2")?.textContent).toBe("Axion-IA.com partout en France");
    expect(container.querySelector("dl")).toBeNull();
    expect(container.textContent).not.toMatch(/(?:personne|rôle)s?\s*\d|\d\s*(?:personne|rôle)/i);
    expect(container.textContent).not.toMatch(/r[ée]seau/i);
  });
  it("sans ville choisie : pas de « Vous êtes ici »", () => {
    const { container } = render(<ReseauFiche carte={carte} />);
    expect(container.textContent).not.toContain("Vous êtes ici");
  });
  it("aucune personne fictive : seuls les points de la carte transmise sont tracés", () => {
    const { container } = render(<ReseauFiche carte={carte} />);
    expect(container.querySelectorAll("[data-repere]")).toHaveLength(2);
  });
  it("le dessin vient de la carte unique (fond sombre, un seul svg de carte)", () => {
    const { container } = render(<ReseauFiche carte={carte} />);
    expect(container.querySelectorAll("[data-carte-france-unique]")).toHaveLength(1);
  });
});

describe("ReseauFiche : le point de la fiche", () => {
  it("rend le point « ici » (département seul, sans ville) et sa légende", () => {
    const { container } = render(
      <ReseauFiche prenom="Camille" carte={carte} ici={{ x: 321, y: 123 }} />,
    );
    expect(container.querySelector("[data-ici-epingle]")).not.toBeNull();
    expect(container.querySelector("[data-ici-etiquette]")?.textContent).toBe(
      "Camille · vous êtes ici",
    );
    expect(container.querySelector('ul[aria-label="Légende de la carte"]')?.textContent).toContain(
      "Vous êtes ici",
    );
  });
});
