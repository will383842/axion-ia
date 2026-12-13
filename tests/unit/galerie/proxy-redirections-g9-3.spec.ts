import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { mapEnToFr } from "@/lib/i18n/en-to-fr-redirect";
import { REDIRECTIONS_DOUBLONS, cheminRedirectionGalerie } from "@/lib/galerie/redirections-g9-3";

const source = readFileSync("src/proxy.ts", "utf8");

describe("branchement des redirections G9-3 dans src/proxy.ts", () => {
  it("importe et appelle cheminRedirectionGalerie", () => {
    expect(source).toMatch(/from "\.\/lib\/galerie\/redirections-g9-3"/);
    expect(source).toMatch(/cheminRedirectionGalerie\(frPathBrut\)/);
    expect(source).toMatch(/cheminRedirectionGalerie\(req\.nextUrl\.pathname\)/);
  });

  it("ordre : règle 0 (EN) en tête, puis bloc galerie, puis 0a-bis et 0bis", () => {
    const iRegle0 = source.indexOf("isEnLocaleDisabled()) {");
    const iGalerie = source.indexOf("// 0-galerie");
    const iLegacy = source.indexOf("resolveLegacyRedirect(path)");
    const iBis = source.indexOf("// 0bis.");
    expect(iRegle0).toBeGreaterThan(-1);
    expect(iGalerie).toBeGreaterThan(iRegle0);
    expect(iLegacy).toBeGreaterThan(iGalerie);
    expect(iBis).toBeGreaterThan(iGalerie);
  });

  it("un doublon en /en/gallery est redirigé en un seul saut vers la fiche juste", () => {
    const [src, cible] = Object.entries(REDIRECTIONS_DOUBLONS)[0] as [string, string];
    const frBrut = mapEnToFr(`/en/gallery/${src}`);
    const dest = cheminRedirectionGalerie(frBrut) ?? frBrut;
    expect(dest).toBe(`/fr/galerie/${cible}`);
  });
});
