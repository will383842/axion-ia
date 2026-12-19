/**
 * F131 — décision pure : photo changée à la main, avec son vrai crédit.
 */
import { describe, expect, it } from "vitest";
import { decidePhotoCouverture } from "../photo-couverture";

const UNSPLASH = "https://images.unsplash.com/photo-123?w=1200";
const AUTRE = "https://exemple.fr/photo.jpg";
const VIDE = { photographe: "", lienPhotographe: "", alt: "" };

describe("URL inchangée", () => {
  it("rien n'est écrit, même sans crédit (article existant enregistrable)", () => {
    expect(decidePhotoCouverture({ url: UNSPLASH }, { url: UNSPLASH, ...VIDE })).toEqual({
      ok: true,
      ecrire: null,
    });
  });
  it("création sans photo : rien n'est écrit", () => {
    expect(decidePhotoCouverture(null, { url: "", ...VIDE })).toEqual({ ok: true, ecrire: null });
  });
});

describe("URL Unsplash changée", () => {
  const complet = {
    photographe: "Jeanne Martin",
    lienPhotographe: "https://unsplash.com/@jeanne?utm_source=axion",
    alt: "Une équipe relit un document autour d'une table.",
  };
  it("refuse sans nom de photographe", () => {
    const r = decidePhotoCouverture(
      { url: AUTRE },
      { url: UNSPLASH, ...complet, photographe: " " },
    );
    expect(r).toMatchObject({ ok: false });
    expect((r as { error: string }).error).toContain("Rien n'a été enregistré");
  });
  it("refuse sans lien de photographe Unsplash", () => {
    expect(
      decidePhotoCouverture(
        { url: AUTRE },
        { url: UNSPLASH, ...complet, lienPhotographe: "https://exemple.fr/@x" },
      ),
    ).toMatchObject({ ok: false });
  });
  it("refuse sans alt, ou avec un alt anglais", () => {
    expect(
      decidePhotoCouverture({ url: AUTRE }, { url: UNSPLASH, ...complet, alt: "" }),
    ).toMatchObject({ ok: false });
    expect(
      decidePhotoCouverture(
        { url: AUTRE },
        { url: UNSPLASH, ...complet, alt: "a man sitting at a desk with a laptop" },
      ),
    ).toMatchObject({ ok: false });
  });
  it("écrit URL, crédit et alt ensemble (jamais l'ancien crédit)", () => {
    expect(decidePhotoCouverture({ url: AUTRE }, { url: UNSPLASH, ...complet })).toEqual({
      ok: true,
      ecrire: {
        featuredImage: UNSPLASH,
        featuredImageAltFr: complet.alt,
        featuredImageAltEn: null,
        featuredImagePhotographerName: "Jeanne Martin",
        featuredImagePhotographerUrl: complet.lienPhotographe,
      },
    });
  });
});

describe("URL non Unsplash changée", () => {
  it("vide l'ancien crédit et l'ancien alt", () => {
    expect(decidePhotoCouverture({ url: UNSPLASH }, { url: AUTRE, ...VIDE })).toEqual({
      ok: true,
      ecrire: {
        featuredImage: AUTRE,
        featuredImageAltFr: null,
        featuredImageAltEn: null,
        featuredImagePhotographerName: null,
        featuredImagePhotographerUrl: null,
      },
    });
  });
  it("prend l'alt saisi", () => {
    const r = decidePhotoCouverture({ url: UNSPLASH }, { url: AUTRE, ...VIDE, alt: "Un bureau." });
    expect(r).toMatchObject({ ok: true, ecrire: { featuredImageAltFr: "Un bureau." } });
  });
  it("URL vidée : tout est vidé", () => {
    expect(decidePhotoCouverture({ url: UNSPLASH }, { url: "", ...VIDE })).toMatchObject({
      ok: true,
      ecrire: { featuredImage: null, featuredImagePhotographerName: null },
    });
  });
});
