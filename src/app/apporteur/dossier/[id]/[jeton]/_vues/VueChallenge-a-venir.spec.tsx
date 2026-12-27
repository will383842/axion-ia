// @vitest-environment jsdom
// Lot 5-D4 : l'onglet « Challenge » (où mène le bouton de l'e-mail) montre TOUS les challenges « À venir ».
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { VueEncartChallenge } from "@/features/apporteurs-reseau/challenge-donnees";

import { VueChallenge } from "./VueChallenge";

const vue = (id: string, titre: string): VueEncartChallenge => ({
  id,
  titre,
  produit: "journee-ia",
  seuil: 3,
  primeHtCents: 1_000,
  debutLe: "2027-04-01",
  finLe: "2027-04-30",
  paiementJusquAu: null,
  affiche: null,
});

describe("onglet « Challenge » : plusieurs challenges à venir", () => {
  it("une affiche par challenge, chacune avec son règlement et son identifiant", () => {
    const { container } = render(
      <VueChallenge
        ctx={{ mode: "apporteur", id: "i", jeton: "j", base: "/b" }}
        affiche={{
          enCours: null,
          aVenir: { ...vue("un", "Premier"), suivants: [vue("deux", "Second")] },
        }}
      />,
    );
    expect(screen.getByRole("heading", { name: "Premier" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Second" })).toBeTruthy();
    for (const id of ["un", "deux"])
      expect(container.querySelector(`a[href="/b/challenge/reglement/${id}"]`)).not.toBeNull();
    const ids = [...container.querySelectorAll("[id]")].map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
