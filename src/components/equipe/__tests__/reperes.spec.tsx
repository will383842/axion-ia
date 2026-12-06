import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import type { ContenuV2 } from "@/lib/equipe";
import { RepereCollaborateur } from "../RepereCollaborateur";

const base: ContenuV2 = {
  langues: [],
  etapes: [],
  secteurs: [],
  citations: [],
};
const camille: ContenuV2 = {
  ...base,
  etapes: [
    { periode: "2009 – 2024", texte: "a", annee: 2009 },
    { periode: "2004 – 2009", texte: "b", annee: 2004 },
  ],
  secteurs: [
    { nom: "Artisans du bâtiment", phrase: "x" },
    { nom: "Négoce de matériaux", phrase: "y" },
  ],
  anneeArrivee: 2026,
};

const lignes = (v2: ContenuV2) =>
  Array.from(render(<RepereCollaborateur v2={v2} />).container.querySelectorAll("li")).map(
    (li) => li.textContent,
  );

describe("RepereCollaborateur", () => {
  it("un seul repère : rien", () => {
    const { container } = render(<RepereCollaborateur v2={{ ...base, anneeArrivee: 2026 }} />);
    expect(container.innerHTML).toBe("");
  });
  it("aucun repère : rien", () => {
    expect(render(<RepereCollaborateur v2={base} />).container.innerHTML).toBe("");
  });
  it("camille-v2 + anneeArrivee 2026 : trois repères aux libellés exacts", () => {
    expect(lignes(camille)).toEqual([
      "Parcours depuis 2004",
      "2 secteurs connus",
      "Dans le réseau depuis 2026",
    ]);
  });
  it("singulier, langues (≥ 2 seulement), quatre repères au plus", () => {
    const un = { ...camille, secteurs: [camille.secteurs[0]!], langues: ["Français"] };
    expect(lignes(un)).toEqual([
      "Parcours depuis 2004",
      "1 secteur connu",
      "Dans le réseau depuis 2026",
    ]);
    expect(lignes({ ...camille, langues: ["Français", "Anglais"] })).toEqual([
      "Parcours depuis 2004",
      "2 secteurs connus",
      "Dans le réseau depuis 2026",
      "2 langues",
    ]);
  });
  it("étapes sans année : pas de repère « Parcours »", () => {
    const sans = { ...camille, etapes: [{ periode: "récemment", texte: "a" }] };
    expect(lignes(sans)).toEqual(["2 secteurs connus", "Dans le réseau depuis 2026"]);
  });
  it("aria-label « Repères », aucun titre, valeurs en origine « personne », mots fixes en commun", () => {
    const { container } = render(<RepereCollaborateur v2={camille} />);
    const liste = container.querySelector("[aria-label='Repères']");
    expect(liste).not.toBeNull();
    expect(container.querySelector("h1,h2,h3,h4,h5,h6")).toBeNull();
    const valeurs = Array.from(container.querySelectorAll('[data-origine="personne"]')).map(
      (e) => e.textContent,
    );
    expect(valeurs).toEqual(["2004", "2", "2026"]);
    expect(container.querySelector("li")?.getAttribute("data-origine")).toBe("commun");
  });
  it("aucun chiffre d'activité", () => {
    expect(lignes(camille).join(" ")).not.toMatch(/client|demande|vente|contact/i);
  });
});
