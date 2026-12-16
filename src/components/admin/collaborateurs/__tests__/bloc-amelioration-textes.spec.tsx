import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/server/actions/equipe/plafonds", () => ({ enregistrerPlafondsAction: async () => {} }));
vi.mock("../EtatInterrupteursEquipe", () => ({
  EtatInterrupteursEquipe: () => <p>Éteint</p>,
}));
vi.mock("@/server/equipe/textes/plafonds", () => ({
  lirePlafonds: async () => ({ pageMoisUsd: 5, moisUsd: 450 }),
  coutDuMois: async () => 2.5,
  debutDuMoisParis: () => new Date(0),
}));

import {
  BlocAmeliorationTextes,
  formaterDollars,
  libelleEtatAmelioration,
} from "../BlocAmeliorationTextes";

describe("BlocAmeliorationTextes", () => {
  it("affiche montant et plafonds, sans bouton d'allumage", async () => {
    const { container } = render(await BlocAmeliorationTextes({ retour: "/x", superAdmin: true }));
    const t = container.textContent ?? "";
    expect(t).toContain("Amélioration automatique des textes");
    expect(t).toContain("Dépensé ce mois-ci, toutes pages : 2,50 $ sur 450,00 $");
    expect(t).toContain("Plafond par page et par mois : 5,00 $");
    const boutons = [...container.querySelectorAll("button")].map((b) => b.textContent);
    expect(boutons).toEqual(["Enregistrer les plafonds"]);
    expect(t).not.toMatch(/allumer|éteindre/i);
  });
  it("pas de formulaire pour un simple administrateur", async () => {
    const { container } = render(await BlocAmeliorationTextes({ retour: "/x", superAdmin: false }));
    expect(container.querySelector("form")).toBeNull();
  });
  it("format et mots", () => {
    expect(formaterDollars(0)).toBe("0,00 $");
    expect(libelleEtatAmelioration("repli")).toBe("Amélioration à refaire");
  });
  it("aucun use client", () => {
    const src = readFileSync(join(__dirname, "..", "BlocAmeliorationTextes.tsx"), "utf8");
    expect(src).not.toContain("use client");
    expect(src).not.toContain("content-gen");
  });
});
