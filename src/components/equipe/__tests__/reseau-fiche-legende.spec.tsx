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
    expect(container.querySelectorAll(".cf .pt-m")).toHaveLength(2);
    expect(container.querySelector(".cm-svg .pt-m, .cm-svg svg")).toBeNull();
  });
});

describe("ReseauFiche : le point de la fiche", () => {
  it("rend le point « ici » (département seul, sans ville) et sa légende", () => {
    const { container } = render(
      <ReseauFiche prenom="Camille" carte={carte} ici={{ x: 321, y: 123 }} />,
    );
    // L'épingle est un élément HTML hors du SVG de la carte (taille fixe 38 px, comme la maquette).
    expect(container.querySelector("svg.cm-svg use")).toBeNull();
    const pin = container.querySelector<HTMLElement>(".cf > .pin-ici-h");
    expect(pin).not.toBeNull();
    const svg = pin?.querySelector("svg");
    expect(svg?.getAttribute("width")).toBe("38");
    expect(svg?.getAttribute("height")).toBe("38");
    expect(svg?.getAttribute("viewBox")).toBe("0 0 36 36");
    expect(svg?.querySelector("use")?.getAttribute("href")).toBe("#m-pin");
    // L'étiquette et l'épingle partagent la même position (--x/--y) : l'étiquette est calée sur l'épingle.
    const lab = container.querySelector<HTMLElement>(".ici-l");
    expect(lab?.style.getPropertyValue("--x")).toBe(pin?.style.getPropertyValue("--x"));
    expect(lab?.style.getPropertyValue("--y")).toBe(pin?.style.getPropertyValue("--y"));
    expect(pin?.style.getPropertyValue("--x")).toBe("32.1%");
    expect(container.querySelector(".ici-l")?.textContent).toBe("Camille · vous êtes ici");
    expect(container.querySelector(".leg")?.textContent).toContain("Vous êtes ici");
  });
});

describe("ReseauFiche : CSS du curseur", () => {
  it("épingle 38 px, points 26 px, étiquette à 44 px au-dessus du point et bornée à la carte", async () => {
    const { CSS_FICHE_V4_AJOUTS } = await import("../fiche-v4-ajouts-css");
    expect(CSS_FICHE_V4_AJOUTS).toContain(
      ".fv4 .pin-ici-h{z-index:3;width:38px;height:38px;translate:-50% -100%",
    );
    expect(CSS_FICHE_V4_AJOUTS).toContain(".fv4 .pt-m{z-index:2;width:26px;height:26px");
    expect(CSS_FICHE_V4_AJOUTS).toContain(
      "top:calc(var(--y) - 44px);translate:calc(-1 * var(--x)) -100%;max-width:100%",
    );
  });
});
