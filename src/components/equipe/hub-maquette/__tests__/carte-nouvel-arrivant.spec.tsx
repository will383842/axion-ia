import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";

import type { FichePublique } from "@/lib/equipe";
import { CarteFrance } from "../../CarteFrance";
import { CarteHub } from "../CarteHub";

const MENTION = "Vient de rejoindre Axion-IA.com";

const fiche = (slug: string, departement: string, nouvel = false): FichePublique => ({
  slug,
  categorie: "apporteur",
  estDirigeantPrincipal: false,
  accord: "n",
  fonction: "",
  reponseQui: "",
  afficherSurCarte: true,
  nom: slug.charAt(0).toUpperCase() + slug.slice(1),
  initiales: "X",
  departement,
  ...(nouvel ? { nouvelArrivant: true } : {}),
});

const AVEC = [fiche("alice", "38", true), fiche("bruno", "69"), fiche("chloe", "13")];
const SANS = [fiche("alice", "38"), fiche("bruno", "69"), fiche("chloe", "13")];

describe("CarteHub : nouvel arrivant", () => {
  it("point framboise avec anneau sur la seule personne concernée, jamais la couleur seule", () => {
    const { container } = render(<CarteHub fiches={AVEC} jsonLd={false} miniFiches />);
    const points = container.querySelectorAll(".pt a.dot .nv-pt");
    expect(points).toHaveLength(1);
    expect(points[0]?.closest("a")?.getAttribute("aria-label")).toContain(MENTION);
  });

  it("la mention est dans la mini-fiche, la liste texte et la légende", () => {
    const { container } = render(<CarteHub fiches={AVEC} jsonLd={false} miniFiches />);
    expect(container.querySelector("#carte-mf-alice .nv-txt")?.textContent).toBe(MENTION);
    expect(container.querySelector("#carte-mf-bruno .nv-txt")).toBeNull();
    expect(container.querySelector(".liste .nv-l")?.textContent).toBe(MENTION);
    expect(container.querySelectorAll(".liste .nv-l")).toHaveLength(1);
    expect(container.querySelector(".leg li.nv-leg")?.textContent).toContain(MENTION);
    expect(container.querySelector(".leg li.nv-leg")?.textContent).not.toMatch(/\d/);
  });

  it("la liste garde autant de vrais liens que de points", () => {
    const { container } = render(<CarteHub fiches={AVEC} jsonLd={false} />);
    expect(container.querySelectorAll(".liste a")).toHaveLength(AVEC.length);
  });

  it("personne de récent : aucune marque, aucune entrée de légende, aucune mention", () => {
    const { container } = render(<CarteHub fiches={SANS} jsonLd={false} miniFiches />);
    expect(container.querySelector(".nv-pt")).toBeNull();
    expect(container.querySelector(".nv-leg")).toBeNull();
    expect(container.textContent).not.toContain(MENTION);
  });

  it("aucun JavaScript client : pas de script, seuls des booléens ont servi", () => {
    const { container } = render(<CarteHub fiches={AVEC} jsonLd={false} miniFiches />);
    expect(container.querySelector("script")).toBeNull();
    expect(container.innerHTML).not.toMatch(/signeParSocieteAt|contresign/i);
  });
});

describe("CarteFrance (accueil, vraies personnes) : nouvel arrivant", () => {
  it("accueil : point à anneau, nom accessible, légende et liste", () => {
    const { container } = render(<CarteFrance fiches={AVEC} pointsEnLiens />);
    expect(container.querySelectorAll("a [data-nouvel-arrivant]")).toHaveLength(1);
    expect(container.querySelector("a[aria-label*='Alice']")?.getAttribute("aria-label")).toContain(
      MENTION,
    );
    expect(container.querySelector("ul[aria-label='Légende de la carte']")?.textContent).toContain(
      MENTION,
    );
    expect(container.querySelector("#equipe-liste")?.textContent).toContain(MENTION);
  });

  it("petites fiches : la mention est dans la bulle de la personne seulement", () => {
    const { container } = render(<CarteFrance fiches={AVEC} miniFiches />);
    expect(container.querySelector("#mf-alice")?.textContent).toContain(MENTION);
    expect(container.querySelector("#mf-bruno")?.textContent).not.toContain(MENTION);
  });

  it("personne de récent : rien", () => {
    const { container } = render(<CarteFrance fiches={SANS} pointsEnLiens />);
    expect(container.textContent).not.toContain(MENTION);
    expect(container.querySelector("[data-nouvel-arrivant]")).toBeNull();
  });
});
