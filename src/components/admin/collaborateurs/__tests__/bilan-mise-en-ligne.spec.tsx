/**
 * Bilan affiché après une mise en ligne : phrases de l'annonce, du plan du site, avis, zone d'annonce.
 */
import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import {
  annoncerMiseEnLigne,
  BilanMiseEnLigne,
  phraseDesConseils,
  phrasesDuBilan,
  type MiseEnLigneReussie,
} from "../bilan-mise-en-ligne";

const REUSSIE: MiseEnLigneReussie = {
  slug: "camille-lyon",
  moteurs: { indexnow: "accepte", bing: "accepte" },
  annonceEteinte: false,
  avis: [],
  adresseCorrigee: false,
  planDuSite: true,
};
const bilan = (o: Partial<MiseEnLigneReussie> = {}) => phrasesDuBilan({ ...REUSSIE, ...o });

afterEach(() => act(() => annoncerMiseEnLigne(null)));

describe("phrases du bilan", () => {
  it("réussite : annoncée aux moteurs, plan du site", () => {
    expect(bilan()).toContain("Page en ligne : /fr/equipe/camille-lyon.");
    expect(bilan()).toContain("Page annoncée aux moteurs : Bing et IndexNow.");
    expect(bilan()).toContain("plan du site");
    expect(bilan()).not.toContain("indexée");
  });
  it("annonce éteinte", () => {
    expect(bilan({ annonceEteinte: true })).toContain("Annonce non envoyée");
  });
  it("annonce inconnue : aucune promesse de nouvel essai", () => {
    const t = bilan({ moteurs: { indexnow: "inconnu", bing: "inconnu" } });
    expect(t).toContain("Annonce non confirmée.");
    expect(t).not.toContain("demain");
  });
  it("annonce échouée : nouvel essai demain", () => {
    expect(bilan({ moteurs: { indexnow: "refuse", bing: "non_tente" } })).toContain(
      "Annonce en échec. Nouvel essai automatique demain.",
    );
  });
  it("hors du plan du site : la phrase du plan disparaît", () => {
    expect(bilan({ planDuSite: false })).not.toContain("plan du site");
  });
  it("avis : des conseils, sans bloquer ; adresse corrigée signalée", () => {
    expect(phraseDesConseils(REUSSIE)).toBeNull();
    expect(phraseDesConseils({ ...REUSSIE, avis: ["Un."] })).toBe("Conseils, sans bloquer : Un.");
    expect(bilan({ adresseCorrigee: true })).toContain("Adresse corrigée");
  });
});

describe("zone d'annonce", () => {
  it("toujours rendue ; elle reçoit le texte et le focus", () => {
    render(<BilanMiseEnLigne />);
    const zone = screen.getByRole("status");
    expect(zone).toBeEmptyDOMElement();
    expect(zone.getAttribute("tabindex")).toBe("-1");
    act(() =>
      annoncerMiseEnLigne({
        prenom: "Camille",
        bilan: "Page en ligne.",
        conseils: null,
        avertissement: null,
      }),
    );
    expect(screen.getByRole("status")).toBe(zone);
    expect(zone.textContent).toContain("Camille. Page en ligne.");
    expect(document.activeElement).toBe(zone);
  });
  it("refus : rien n'est annoncé", () => {
    render(<BilanMiseEnLigne />);
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });
});
