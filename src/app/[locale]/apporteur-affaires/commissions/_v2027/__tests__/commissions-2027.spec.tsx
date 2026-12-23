// `/fr/apporteur-affaires/commissions` v2027 : la grille reste réservée aux apporteurs, sans AUCUN chiffre.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { GRILLE_RESERVEE } from "@/features/apporteurs-reseau/grille-reservee";

import { INTERDITS, fautesDeFeuille, feuille, texteVisible } from "../../../_v2027/essais-communs";
import { CorpsCommissions2027 } from "../Corps";

const html = renderToStaticMarkup(<CorpsCommissions2027 locale="fr" />);
const texte = texteVisible(html);

describe("commissions v2027", () => {
  it("porte le marqueur de la refonte, la clé et un seul h1", () => {
    expect(html).toContain('data-refonte="2027"');
    expect(html).toContain('data-page="apporteur-commissions"');
    expect(html.match(/<h1/g)).toHaveLength(1);
  });

  it("🔴 aucun pourcentage, aucun montant, aucun nombre dans le texte visible", () => {
    expect(texte).not.toMatch(/\d\s?%|%|€|\d{3}/);
    expect(texte).not.toMatch(/\d/);
    expect(html).not.toContain("Formations collectives");
  });

  it("dit le message « réservée aux apporteurs » et mène à la page du réseau", () => {
    expect(texte).toContain(GRILLE_RESERVEE.titre);
    expect(texte).toContain(GRILLE_RESERVEE.texte);
    expect(html).toContain('href="/fr/apporteur-affaires"');
    expect(html.match(/class="p27-btn"/g)).toHaveLength(1);
  });

  it("garde le tunnel : menu et pied du site masqués, pied légal présent", () => {
    expect(html).toContain("tunnel-facebook");
    expect(html).toContain('header[data-chrome="entete-public"]');
    expect(html).toContain('href="/fr/mentions-legales"');
    expect(html).toContain('href="/fr/politique-confidentialite"');
    expect(html).toContain('href="/fr/cookies"');
  });

  it("aucun interdit public", () => {
    for (const re of INTERDITS) expect(texte).not.toMatch(re);
  });

  it("feuille : jetons seulement, tout sous .p27", () => {
    expect(fautesDeFeuille(feuille("apporteur-commissions"))).toEqual([]);
  });
});
