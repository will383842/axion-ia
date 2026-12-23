import { describe, expect, it } from "vitest";
import {
  REDIRECTIONS_DOUBLONS,
  RENOMMAGES_SLUG,
  SLUG_HISTORIQUE,
  cheminRedirectionGalerie,
  cibleSlugGalerie,
} from "../redirections-g9-3";

const paires = Object.entries(REDIRECTIONS_DOUBLONS);

describe("redirections G9-3 (doublons de la galerie)", () => {
  it("contient exactement 53 doublons (les 12 renommages sont testés à part)", () => {
    expect(paires).toHaveLength(53);
  });

  it("aucune valeur n'est aussi une clé (un seul saut) et aucune clé ne vaut sa valeur", () => {
    const cles = new Set(Object.keys(REDIRECTIONS_DOUBLONS));
    for (const [source, cible] of paires) {
      expect(cles.has(cible), cible).toBe(false);
      expect(cible).not.toBe(source);
    }
  });

  it("tous les slugs sont bien formés (préfixe axion-ia-)", () => {
    for (const [source, cible] of paires) {
      expect(source).toMatch(/^axion-ia-[a-z0-9-]+$/);
      expect(cible).toMatch(/^axion-ia-[a-z0-9-]+$/);
    }
  });

  it("redirige /fr/galerie/<src>, /galerie/<src>/ et /telecharger vers la bonne cible", () => {
    for (const [source, cible] of paires) {
      expect(cheminRedirectionGalerie(`/fr/galerie/${source}`)).toBe(`/fr/galerie/${cible}`);
      expect(cheminRedirectionGalerie(`/galerie/${source}/`)).toBe(`/fr/galerie/${cible}`);
      expect(cheminRedirectionGalerie(`/fr/galerie/${source}/telecharger`)).toBe(
        `/fr/galerie/${cible}/telecharger`,
      );
    }
  });

  it("ne touche ni un slug inconnu, ni les pages de liste, ni /en/gallery", () => {
    const [source] = paires[0] as [string, string];
    expect(cheminRedirectionGalerie("/fr/galerie/slug-inconnu")).toBeNull();
    expect(cheminRedirectionGalerie("/fr/galerie")).toBeNull();
    expect(cheminRedirectionGalerie("/fr/galerie/audits")).toBeNull();
    expect(cheminRedirectionGalerie(`/en/gallery/${source}`)).toBeNull();
  });

  it("__proto__ et autres clés héritées ne redirigent pas", () => {
    expect(cibleSlugGalerie("__proto__")).toBeNull();
    expect(cibleSlugGalerie("constructor")).toBeNull();
    expect(cheminRedirectionGalerie("/fr/galerie/__proto__")).toBeNull();
  });

  it("un encodage invalide ne lève pas d'erreur", () => {
    expect(cheminRedirectionGalerie("/fr/galerie/%E0%A4%A")).toBeNull();
  });
});

describe("renommages de slug G9-3 (12 lignes)", () => {
  const renommages = Object.entries(RENOMMAGES_SLUG);

  it("contient exactement 12 entrées, slugs bien formés, ancien différent du nouveau", () => {
    expect(renommages).toHaveLength(12);
    for (const [ancien, nouveau] of renommages) {
      expect(ancien).toMatch(/^axion-ia-[a-z0-9-]+$/);
      expect(nouveau).toMatch(/^axion-ia-[a-z0-9-]+$/);
      expect(nouveau).not.toBe(ancien);
    }
  });

  it("aucune clé commune avec les doublons, aucune valeur de l'une n'est clé de l'autre", () => {
    const clesDoublons = new Set(Object.keys(REDIRECTIONS_DOUBLONS));
    const clesRenommages = new Set(Object.keys(RENOMMAGES_SLUG));
    for (const k of clesRenommages) expect(clesDoublons.has(k), k).toBe(false);
    for (const v of Object.values(REDIRECTIONS_DOUBLONS))
      expect(clesRenommages.has(v), v).toBe(false);
    for (const v of Object.values(RENOMMAGES_SLUG)) {
      expect(clesDoublons.has(v), v).toBe(false);
      expect(clesRenommages.has(v), v).toBe(false);
    }
  });

  it("SLUG_HISTORIQUE est la carte inverse exacte (12 entrées)", () => {
    expect(Object.keys(SLUG_HISTORIQUE)).toHaveLength(12);
    for (const [ancien, nouveau] of renommages) expect(SLUG_HISTORIQUE[nouveau]).toBe(ancien);
  });

  it("redirige les anciens slugs renommés vers le nouveau, en un saut, y compris /telecharger", () => {
    for (const [ancien, nouveau] of renommages) {
      expect(cibleSlugGalerie(ancien)).toBe(nouveau);
      expect(cheminRedirectionGalerie(`/fr/galerie/${ancien}`)).toBe(`/fr/galerie/${nouveau}`);
      expect(cheminRedirectionGalerie(`/galerie/${ancien}/`)).toBe(`/fr/galerie/${nouveau}`);
      expect(cheminRedirectionGalerie(`/fr/galerie/${ancien}/telecharger`)).toBe(
        `/fr/galerie/${nouveau}/telecharger`,
      );
      expect(cheminRedirectionGalerie(`/fr/galerie/${nouveau}`)).toBeNull();
    }
  });
});
