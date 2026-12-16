// @vitest-environment node
import { describe, expect, it } from "vitest";

import { GET } from "../../../app/api/og/images/[slug]/route";
import { CARTES, SLUGS_CARTES, altCarte, imageObjectCarte, urlCarte } from "../cartes";
import { SCHEMAS } from "../regles";
import { IMAGES_VERSION } from "../cache";

import { dimensionsPng } from "./aide";

const appeler = (slug: string, query = "") =>
  GET(new Request(`https://axion-ia.com/api/og/images/${slug}${query}`), {
    params: Promise.resolve({ slug }),
  });

describe("cartes du lot 4 (service, offre, événement)", () => {
  it("chaque carte du catalogue passe les règles de contenu de son rôle", () => {
    for (const slug of SLUGS_CARTES) {
      const c = CARTES[slug];
      expect(SCHEMAS[c.role].safeParse(c.donnees).success, slug).toBe(true);
    }
  });

  it("« Gratuit » ne s'écrit jamais seul sur un cachet", () => {
    for (const cachet of ["Gratuit", " gratuite ", "GRATUITS"]) {
      expect(SCHEMAS.offre.safeParse({ titre: "Un guide pour vous", cachet }).success).toBe(false);
    }
    expect(
      SCHEMAS.offre.safeParse({ titre: "Un guide pour vous", cachet: "Guide PDF" }).success,
    ).toBe(true);
  });

  it("aucun prix, aucun chiffre, jamais « réseau » dans les textes ni les alt", () => {
    for (const slug of SLUGS_CARTES) {
      const texte = `${JSON.stringify(CARTES[slug].donnees)} ${altCarte(slug)}`;
      expect(texte, slug).not.toMatch(/[€$£\d]|\br[ée]seaux?\b/i);
    }
  });

  it("chaque alt nomme Axion-IA.com et décrit l'image", () => {
    for (const slug of SLUGS_CARTES) {
      expect(altCarte(slug), slug).toMatch(/Axion-IA\.com/);
      expect(altCarte(slug).length, slug).toBeGreaterThan(60);
    }
  });

  it("l'ImageObject porte l'URL de la carte, ses dimensions et son alt", () => {
    const o = imageObjectCarte("guide-ia", "https://axion-ia.com");
    expect(o["@type"]).toBe("ImageObject");
    expect(o.contentUrl).toBe(`https://axion-ia.com${urlCarte("guide-ia")}`);
    expect(o.contentUrl).toContain("/api/og/images/");
    expect([o.width, o.height]).toEqual([1200, 675]);
    expect(o.caption).toBe(altCarte("guide-ia"));
  });

  it("la route sert un PNG 1200 × 675 de moins de 300 Ko par carte, cache immuable si versionné", async () => {
    for (const slug of SLUGS_CARTES) {
      const r = await appeler(slug, `?v=${IMAGES_VERSION}`);
      expect(r.status, slug).toBe(200);
      const octets = Buffer.from(await r.arrayBuffer());
      expect(dimensionsPng(octets), slug).toEqual({ l: 1200, h: 675 });
      expect(octets.length, slug).toBeLessThan(300 * 1024);
      expect(r.headers.get("cache-control"), slug).toContain("immutable");
    }
  }, 60_000);

  it("un slug inconnu rend 404", async () => {
    expect((await appeler("inconnu")).status).toBe(404);
  });
});

describe("objet incliné de la carte offre : aucun mot ne déborde", () => {
  it("la taille diminue avec le mot le plus long, sans descendre sous le plancher", async () => {
    const { tailleObjet } = await import("../roles/offre");
    expect(tailleObjet("Guide IA", 230, 1)).toBe(58);
    expect(tailleObjet("Diagnostic IA", 230, 1)).toBeLessThan(58);
    // « Diagnostic » (10 caractères) tient : 10 × 0,56 × taille ≤ largeur utile.
    expect(10 * 0.56 * tailleObjet("Diagnostic IA", 230, 1)).toBeLessThanOrEqual(230);
    expect(tailleObjet("Anticonstitutionnellement", 230, 1)).toBe(26);
  });
});
