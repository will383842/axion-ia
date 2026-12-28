// @vitest-environment jsdom
// Le formulaire des challenges à niveaux : chaque type n'ouvre que ses champs, et un brouillon repris les
// rend remplis. Valeurs inventées.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/features/apporteurs-reseau/actions-challenges-console", () => ({
  creerChallengePaliersAction: vi.fn(),
  modifierChallengePublieAction: vi.fn(),
}));

import { FormulaireChallengePaliers } from "../FormulaireChallengePaliers";
import {
  CLES_PROPRES,
  niveauxAProposer,
} from "@/features/apporteurs-reseau/challenge-reglement-genere";

let racine: Root;
let boite: HTMLElement;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  boite = document.body.appendChild(document.createElement("div"));
  racine = createRoot(boite);
});
afterEach(async () => {
  await act(async () => racine.unmount());
  boite.remove();
  vi.unstubAllGlobals();
});

const afficher = (textes: Record<string, string>) =>
  act(async () =>
    racine.render(
      <FormulaireChallengePaliers
        initial={{ textes, marches: [{ seuil: "2", montant: "111", type: "argent", libelle: "" }] }}
        niveaux={niveauxAProposer(true)}
        types={[{ value: "argent", label: "Prime en argent" }]}
        marchesMax={3}
      />,
    ),
  );
const choisir = (type: string) =>
  act(async () => {
    const liste = boite.querySelector<HTMLSelectElement>('select[name="niveau"]')!;
    liste.value = type;
    liste.dispatchEvent(new Event("change", { bubbles: true }));
  });
const ouverts = () => CLES_PROPRES.filter((k) => boite.querySelector(`[name="${k}"]`));

describe("champs propres à un type", () => {
  it("s'ouvrent et se ferment avec le type choisi", async () => {
    await afficher({});
    expect(ouverts()).toEqual([]);
    await choisir("demarrage");
    expect(ouverts()).toEqual(["dureeIndividuelleJours", "departAuPlusTotLe", "entrantsJusquAu"]);
    await choisir("cooptation");
    expect(ouverts()).toEqual(["fenetreMois", "plafondBeneficiaires"]);
    await choisir("mensuel");
    expect(ouverts()).toEqual([]);
  });

  it("un brouillon repris garde ses valeurs", async () => {
    await afficher({ niveau: "cooptation", fenetreMois: "4", plafondBeneficiaires: "7" });
    const valeur = (k: string) => boite.querySelector<HTMLInputElement>(`[name="${k}"]`)?.value;
    expect([valeur("fenetreMois"), valeur("plafondBeneficiaires")]).toEqual(["4", "7"]);
  });
});
