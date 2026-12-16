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
  arrivee: {
    moisAnnee: "décembre 2026",
    moisAnneeCourt: "déc. 2026",
    aaaaMm: "2026-12",
    annee: 2026,
  },
};

const REF = 2026;
const rendu = (v2: ContenuV2, accord: "f" | "m" | "n" = "f") =>
  render(<RepereCollaborateur v2={v2} accord={accord} anneeReference={REF} />);
const lignes = (v2: ContenuV2, accord: "f" | "m" | "n" = "f") =>
  Array.from(rendu(v2, accord).container.querySelectorAll("dl > div")).map(
    (c) =>
      `${c.querySelector("dd")?.textContent ?? ""} ${c.querySelector("dt")?.textContent ?? ""}`,
  );

describe("RepereCollaborateur", () => {
  it("un seul repère : rien", () => {
    expect(rendu({ ...base, arrivee: camille.arrivee! }).container.innerHTML).toBe("");
  });
  it("aucun repère : rien", () => {
    expect(rendu(base).container.innerHTML).toBe("");
  });
  it("camille-v2 : années de métier, secteurs qu'elle connaît, arrivée chez Axion-IA.com", () => {
    expect(lignes(camille)).toEqual([
      "22 ans de métier",
      "2 secteurs qu'elle connaît",
      "déc. 2026 Collaboratrice d'Axion-IA.com depuis",
    ]);
  });
  it("accord masculin, neutre et singulier", () => {
    expect(lignes(camille, "m")[1]).toBe("2 secteurs qu'il connaît");
    expect(lignes(camille, "n")[1]).toBe("2 secteurs connus");
    const un = { ...camille, secteurs: [camille.secteurs[0]!] };
    expect(lignes(un)[1]).toBe("1 secteur qu'elle connaît");
  });
  it("trois cartes au plus : jamais une carte seule sur une deuxième ligne", () => {
    expect(lignes({ ...camille, langues: ["Français", "Anglais"] })).toHaveLength(3);
  });
  it("sans langues : sans année de parcours, les langues complètent jusqu'à trois", () => {
    const sans = {
      ...camille,
      etapes: [{ periode: "récemment", texte: "a" }],
      langues: ["Français", "Anglais"],
    };
    expect(lignes(sans)).toEqual([
      "2 secteurs qu'elle connaît",
      "déc. 2026 Collaboratrice d'Axion-IA.com depuis",
      "2 langues parlées",
    ]);
  });
  it("deux repères seulement : classe nums2 (deux colonnes)", () => {
    const sans = { ...camille, etapes: [{ periode: "récemment", texte: "a" }] };
    expect(lignes(sans)).toEqual([
      "2 secteurs qu'elle connaît",
      "déc. 2026 Collaboratrice d'Axion-IA.com depuis",
    ]);
    expect(rendu(sans).container.querySelector("dl")?.className).toContain("nums2");
  });
  it("aria-label « Repères », aucun titre, valeurs en origine « personne », mots fixes en commun", () => {
    const { container } = rendu(camille);
    expect(container.querySelector("[aria-label='Repères']")).not.toBeNull();
    expect(container.querySelector("h1,h2,h3,h4,h5,h6")).toBeNull();
    const valeurs = Array.from(container.querySelectorAll('[data-origine="personne"]')).map(
      (e) => e.textContent,
    );
    expect(valeurs).toEqual(["22 ans", "2", "déc. 2026"]);
    expect(container.querySelector("dl > div")?.getAttribute("data-origine")).toBe("commun");
  });
  it("le mot « réseau » n'apparaît pas", () => {
    expect(lignes(camille).join(" ")).not.toMatch(/r[ée]seau/i);
  });
  it("aucun chiffre d'activité", () => {
    expect(lignes(camille).join(" ")).not.toMatch(/client|demande|vente|contact/i);
  });
});
