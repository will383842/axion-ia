import { describe, expect, it } from "vitest";
import {
  REDIRECTIONS_DOUBLONS,
  RENOMMAGES_SLUG,
  cheminRedirectionGalerie,
  cibleSlugGalerie,
} from "../redirections-g9-3";

const paires = Object.entries(REDIRECTIONS_DOUBLONS);

describe("redirections G9-3 (doublons de la galerie)", () => {
  it("contient exactement 53 entrées et aucun renommage en PR-1", () => {
    expect(paires).toHaveLength(53);
    expect(Object.keys(RENOMMAGES_SLUG)).toHaveLength(0);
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
