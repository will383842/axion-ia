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
  it("camille-v2 : années de métier, « Tous les secteurs » par exemple ; plus de carte d'arrivée", () => {
    const l = lignes(camille);
    expect(l).toHaveLength(2);
    expect(l[0]).toBe("22 ans de métier");
    expect(l[1]).toMatch(/^Tous les secteurs/);
    expect(l[1]).toMatch(/par exemple$/);
    // Ni nombre de secteurs, ni « depuis » (l'arrivée est dite dans le sous-titre du haut de page).
    expect(l.join(" ")).not.toMatch(/\b\d+ secteurs?\b|depuis/);
  });
  it("les trois accords donnent la même carte, un nombre de secteurs n'est jamais écrit", () => {
    const f = lignes(camille, "f")[1];
    expect(lignes(camille, "m")[1]).toBe(f);
    expect(lignes(camille, "n")[1]).toBe(f);
    const cinq = {
      ...camille,
      secteurs: ["a", "b", "c", "d", "e"].map((nom) => ({ nom, phrase: "x" })),
    };
    const { container } = rendu(cinq);
    expect(container.querySelectorAll(".mp svg")).toHaveLength(3);
    expect(container.textContent).not.toMatch(/\b5\b/);
  });
  it("les icônes sont décoratives : un texte réservé aux lecteurs d'écran nomme les secteurs", () => {
    const { container } = rendu({
      ...camille,
      secteurs: [
        { nom: "Droit : avocats, notaires, huissiers", phrase: "x" },
        camille.secteurs[1]!,
      ],
    });
    const sr = container.querySelector("dd .sr");
    expect(sr?.textContent).toContain("par exemple : le droit, Négoce de matériaux");
    expect(container.querySelector(".mp")?.getAttribute("aria-hidden")).toBe("true");
  });
  it("une valeur en lettres (« Tous ») a sa propre taille ; un nombre garde la sienne", () => {
    const { container } = rendu({ ...camille, langues: ["Français", "Anglais"] });
    expect([...container.querySelectorAll("dd")].map((d) => d.className)).toEqual(["", "mot", ""]);
  });
  it("trois cartes au plus : jamais une carte seule sur une deuxième ligne", () => {
    expect(lignes({ ...camille, langues: ["Français", "Anglais"] })).toHaveLength(3);
  });
  it("sans année de parcours : les langues complètent", () => {
    const sans = {
      ...camille,
      etapes: [{ periode: "récemment", texte: "a" }],
      langues: ["Français", "Anglais"],
    };
    const l = lignes(sans);
    expect(l).toHaveLength(2);
    expect(l[0]).toMatch(/^Tous les secteurs/);
    expect(l[1]).toBe("2 langues parlées");
  });
  it("deux repères seulement : classe nums2 (deux colonnes)", () => {
    const sans = { ...camille, langues: ["Français", "Anglais"], etapes: [] };
    expect(lignes(sans)).toHaveLength(2);
    expect(rendu(sans).container.querySelector("dl")?.className).toContain("nums2");
  });
  it("aria-label « Repères », aucun titre, valeurs en origine « personne », mots fixes en commun", () => {
    const { container } = rendu(camille);
    expect(container.querySelector("[aria-label='Repères']")).not.toBeNull();
    expect(container.querySelector("h1,h2,h3,h4,h5,h6")).toBeNull();
    const valeurs = Array.from(container.querySelectorAll('[data-origine="personne"]')).map(
      (e) => e.textContent,
    );
    expect(valeurs[0]).toBe("22 ans");
    expect(container.querySelector("dl > div")?.getAttribute("data-origine")).toBe("commun");
  });
  it("le mot « réseau » n'apparaît pas", () => {
    expect(lignes(camille).join(" ")).not.toMatch(/r[ée]seau/i);
  });
  it("aucun chiffre d'activité", () => {
    expect(lignes(camille).join(" ")).not.toMatch(/client|demande|vente|contact/i);
  });
});
