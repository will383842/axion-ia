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
      centre: { x: 500, y: 400 },
      personnes: [fiche("apporteur", "camille")],
      decalages: [{ x: 0, y: 0 }],
      outreMer: null,
    },
    {
      ancre: "b",
      libelle: "Nantes",
      lieux: {},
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

describe("ReseauFiche : légende de la carte (vraies données)", () => {
  it("légende des rôles présents, « Vous êtes ici », trois chiffres réels", () => {
    const { container } = render(
      <ReseauFiche ville="Lyon" carte={carte} ici={{ x: 500, y: 400 }} />,
    );
    const legende = Array.from(container.querySelectorAll(".leg li")).map((li) => li.textContent);
    expect(legende).toEqual(["Collaborateurs et collaboratrices", "Partenaires", "Vous êtes ici"]);
    expect(container.querySelector("h2")?.textContent).toBe("Axion-IA.com partout en France");
    const chiffres = Array.from(container.querySelectorAll(".rn div")).map((d) => d.textContent);
    expect(chiffres).toEqual(["personnes2", "rôles2", "région1"]);
    expect(container.textContent).not.toMatch(/r[ée]seau/i);
  });
  it("sans ville choisie : pas de « Vous êtes ici »", () => {
    const { container } = render(<ReseauFiche carte={carte} />);
    expect(container.textContent).not.toContain("Vous êtes ici");
  });
  it("aucune personne fictive : seuls les points de la carte transmise sont tracés", () => {
    const { container } = render(<ReseauFiche carte={carte} />);
    expect(container.querySelectorAll(".cm-svg g")).toHaveLength(2);
  });
});

describe("ReseauFiche : le point de la fiche", () => {
  it("rend le point « ici » (département seul, sans ville) et sa légende", () => {
    const { container } = render(
      <ReseauFiche prenom="Camille" carte={carte} ici={{ x: 321, y: 123 }} />,
    );
    // L'épingle des maquettes (`#m-pin`), posée sur le point : sa pointe est au point de la carte.
    const pt = container.querySelector("svg.cm-svg use.pin-ici-u[href='#m-pin']");
    expect(pt).not.toBeNull();
    expect(Number(pt?.getAttribute("x")) + Number(pt?.getAttribute("width")) / 2).toBe(321);
    expect(Number(pt?.getAttribute("y")) + Number(pt?.getAttribute("height"))).toBe(123);
    expect(container.querySelector(".ici-l")?.textContent).toBe("Camille · vous êtes ici");
    expect(container.querySelector(".leg")?.textContent).toContain("Vous êtes ici");
  });
});
