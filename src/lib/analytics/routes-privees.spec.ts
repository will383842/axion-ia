/**
 * Tests — la garde qui empêche un jeton d'émargement de partir chez un tiers.
 *
 * Le jeton vit DANS le chemin et reste rejouable jusqu'à la fin de session
 * + 48 h. Une garde trop étroite le laisse fuir ; une garde trop large éteint
 * la mesure d'audience du site. Les deux cas sont testés.
 */

import { describe, it, expect } from "vitest";
import {
  requetePorteUnSecret,
  siAdresseSansJeton,
  urlPorteUnSecret,
  urlSansMesureDePerformance,
} from "./routes-privees";

describe("urlPorteUnSecret", () => {
  it.each([
    "/fr/portail/emarger/eyJhbGciOi.c2lnbmF0dXJl",
    "/en/portail/emarger/abc.def",
    "/fr/portail",
    "/fr/portail/",
    "/portail/emarger/abc.def",
  ])("protège %s", (p) => {
    expect(urlPorteUnSecret(p)).toBe(true);
  });

  it.each([
    "/fr",
    "/fr/formations",
    "/fr/blog/ia-et-pme",
    "/fr/espace-formateur/sessions/abc",
    "/fr/contact",
  ])("laisse mesurer %s", (p) => {
    expect(urlPorteUnSecret(p)).toBe(false);
  });

  it("🔴 ne se laisse pas contourner par un segment qui COMMENCE par « portail »", () => {
    // `portailleurs` n'est pas le portail : sans la frontière `(?:\/|$)`, la
    // garde s'étendrait à des pages publiques et éteindrait leur mesure.
    expect(urlPorteUnSecret("/fr/portailleurs")).toBe(false);
  });

  it("🔴 protège AVANT comme APRÈS la résolution de locale", () => {
    // La garde s'exécute côté client, où le chemin peut porter ou non le
    // préfixe de langue selon le moment du rendu.
    expect(urlPorteUnSecret("/portail/emarger/x.y")).toBe(true);
    expect(urlPorteUnSecret("/fr/portail/emarger/x.y")).toBe(true);
  });

  it.each(["signer", "documents"])("protège %s, y compris en adresse encodée", (page) => {
    for (const p of [
      `/fr/portail/${page}/x.y`,
      `/en/portail/${page}/x.y?utm_source=z`,
      `/portail/${page}/x.y`,
      `/fr/portail%2F${page}%2Fx.y`,
      `/fr%2fportail%2f${page}%2fx.y`,
    ]) {
      expect(urlPorteUnSecret(p), p).toBe(true);
    }
  });

  it("une adresse encodée publique ou illisible reste mesurée", () => {
    expect(urlPorteUnSecret("/fr/blog%2Fportail")).toBe(false);
    expect(urlPorteUnSecret("/fr/blog/%E0%A4%A")).toBe(false);
  });

  it("ne casse pas sur une valeur absente", () => {
    // `usePathname()` peut rendre `null` au tout premier rendu.
    expect(urlPorteUnSecret(null)).toBe(false);
    expect(urlPorteUnSecret(undefined)).toBe(false);
    expect(urlPorteUnSecret("")).toBe(false);
  });
});

describe("urlSansMesureDePerformance (Score IA TPE-PME)", () => {
  it("coupe la mesure sur /diagnostic, avec ou sans locale", () => {
    expect(urlSansMesureDePerformance("/fr/diagnostic")).toBe(true);
    expect(urlSansMesureDePerformance("/diagnostic")).toBe(true);
    expect(urlSansMesureDePerformance("/fr/diagnostic/")).toBe(true);
  });

  it("ne coupe PAS la mesure des pages voisines (garde étroite)", () => {
    expect(urlSansMesureDePerformance("/fr/diagnostic-gratuit")).toBe(false);
    expect(urlSansMesureDePerformance("/fr/roi")).toBe(false);
    expect(urlSansMesureDePerformance("/fr/appel")).toBe(false);
    expect(urlSansMesureDePerformance("/")).toBe(false);
  });

  it("ne casse pas sur une valeur absente", () => {
    expect(urlSansMesureDePerformance(null)).toBe(false);
    expect(urlSansMesureDePerformance(undefined)).toBe(false);
    expect(urlSansMesureDePerformance("")).toBe(false);
  });
});

describe("urlPorteUnSecret : liens à jeton de l'équipe (A2)", () => {
  const J = "Abcdefghijklmnopqrstuvwxyz0123456789_-ABCDE"; // 43 caractères base64url

  it("est vrai pour le questionnaire et le retrait, avec ou sans locale", () => {
    expect(J).toHaveLength(43);
    expect(urlPorteUnSecret(`/fr/equipe/questionnaire/${J}`)).toBe(true);
    expect(urlPorteUnSecret(`/equipe/retrait/${J}`)).toBe(true);
    expect(urlPorteUnSecret(`/fr/equipe/retrait/${J}?x=1`)).toBe(true);
  });

  it("reste faux pour les pages publiques de l'équipe", () => {
    expect(urlPorteUnSecret("/fr/equipe")).toBe(false);
    expect(urlPorteUnSecret("/fr/equipe/camille-lyon")).toBe(false);
    expect(urlPorteUnSecret("/fr/equipe/questionnaires-utiles")).toBe(false);
  });
});

describe("jeton en paramètre d'adresse", () => {
  it.each([
    "?token=abc",
    "?jeton=abc",
    "?token=abc&email=a%40b.fr",
    "?utm_source=x&j=abc.def",
    "?t=abc.def",
    "?t=9f3a",
    "?apercu=abc",
  ])("écarte %s", (r) => {
    expect(requetePorteUnSecret(r)).toBe(true);
  });

  it.each(["", "?", "?t=42", "?t=42&utm_source=x", "?page=2", "?rdv=projet&depuis=j", "?token="])(
    "laisse mesurer « %s »",
    (r) => {
      expect(requetePorteUnSecret(r)).toBe(false);
    },
  );

  it("le script d'un tiers ne s'exécute pas sur une adresse à jeton", () => {
    const executer = (search: string) => {
      const vu: string[] = [];
      new Function("location", "vu", siAdresseSansJeton("vu.push('a');vu.push('b');"))(
        { search },
        vu,
      );
      return vu;
    };
    expect(executer("?token=abc")).toEqual([]);
    expect(executer("?utm_source=x")).toEqual(["a", "b"]);
  });
});
