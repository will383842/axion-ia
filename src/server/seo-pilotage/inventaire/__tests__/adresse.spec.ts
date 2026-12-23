import { describe, expect, it } from "vitest";
import { normaliserAdresse } from "../adresse";

describe("normaliserAdresse", () => {
  it("décode &amp;, retire le fragment, trie la requête", () => {
    const n = normaliserAdresse("https://axion-ia.com/fr/galerie?b=2&amp;a=1#haut");
    expect(n?.adresse).toBe("https://axion-ia.com/fr/galerie?a=1&b=2");
    expect(n?.chemin).toBe("/fr/galerie?a=1&b=2");
  });

  it("met l'hôte en minuscules", () => {
    expect(normaliserAdresse("https://AXION-IA.com/fr")?.adresse).toBe("https://axion-ia.com/fr");
  });

  it("refuse un hôte étranger, un autre schéma et un port", () => {
    expect(normaliserAdresse("https://exemple.org/fr/a")).toBeNull();
    expect(normaliserAdresse("https://axion-ia.com.evil.org/fr")).toBeNull();
    expect(normaliserAdresse("ftp://axion-ia.com/fr")).toBeNull();
    expect(normaliserAdresse("https://axion-ia.com:8443/fr")).toBeNull();
    expect(normaliserAdresse("")).toBeNull();
  });

  it("garde http:// et www. (ce sont des familles « redirection »)", () => {
    const n = normaliserAdresse("http://www.axion-ia.com/fr");
    expect(n).toMatchObject({
      adresse: "http://www.axion-ia.com/fr",
      schema: "http",
      hote: "www.axion-ia.com",
    });
  });

  it("accepte un chemin de Search Analytics", () => {
    expect(normaliserAdresse("/fr/a-propos")?.adresse).toBe("https://axion-ia.com/fr/a-propos");
  });

  it("garde une adresse mal codée telle quelle et la marque", () => {
    const n = normaliserAdresse("https://axion-ia.com/fr/blog/%E9t%E9");
    expect(n?.adresse).toBe("https://axion-ia.com/fr/blog/%E9t%E9");
    expect(n?.malCodee).toBe(true);
    expect(normaliserAdresse("https://axion-ia.com/fr/blog/%C3%28")?.malCodee).toBe(true);
    expect(normaliserAdresse("https://axion-ia.com/fr/blog/%C3%A9t%C3%A9")?.malCodee).toBe(false);
  });

  it("refuse une adresse de plus de 1000 caractères", () => {
    expect(normaliserAdresse(`https://axion-ia.com/fr/${"a".repeat(1000)}`)).toBeNull();
  });
});
