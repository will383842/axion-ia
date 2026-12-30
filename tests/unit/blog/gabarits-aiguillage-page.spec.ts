/**
 * PR S1 — la page /blog/[slug] n'a gagné qu'UNE insertion, derrière l'interrupteur.
 * Vérifié sur le code source (la page complète n'est pas montable en test unitaire,
 * cf. fin-article-journee-ia.spec.ts). Pas de comparaison à origin/main : la CI clone
 * en profondeur 1 et, après fusion, origin/main contient déjà l'insertion.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const PAGE = "src/app/[locale]/blog/[slug]/page.tsx";
const src = readFileSync(PAGE, "utf8");

describe("aiguillage dans page.tsx", () => {
  it("l'insertion est gardée par gabaritsV2Actifs() et avant le return principal du JSX V1", () => {
    const garde = src.indexOf("if (gabaritsV2Actifs())");
    const retourV1 = src.indexOf("return (\n    <>\n      {/* Refonte templates 2026-06-22");
    expect(garde).toBeGreaterThan(0);
    expect(retourV1).toBeGreaterThan(garde);
  });

  it("chargerJobGabarit n'est appelé qu'à l'intérieur de la garde", () => {
    const appels = [...src.matchAll(/chargerJobGabarit\(/g)].map((m) => m.index!);
    // Un appel : le rendu 2027 (C30), sous sa garde. L'ancien bloc des gabarits est retiré.
    expect(appels).toHaveLength(1);
    const gardes = [...src.matchAll(/if \(gabaritsV2Actifs\(\)\)/g)].map((m) => m.index!);
    const retourV1 = src.indexOf("return (\n    <>\n      {/* Refonte templates 2026-06-22");
    expect(gardes).toHaveLength(1);
    appels.forEach((a, i) => {
      expect(a).toBeGreaterThan(gardes[i]!);
      expect(a).toBeLessThan(retourV1);
    });
  });

  it("le rendu 2027 reçoit le gabarit et ses données (ville, relevé), pas seulement son JSON-LD", () => {
    expect(src).toMatch(
      /propsGabarit2027 = \{ gabarit, \.\.\.\(await donneesGabarit2027\(gabarit, view\)\) \};/,
    );
    expect(src).toMatch(/<CorpsArticle2027\s+\{\.\.\.propsGabarit2027\}/);
  });

  it("le JSX V1 garde ses marqueurs : max-w-[52rem], « Mis à jour », aucun data-gabarit", () => {
    const debut = src.indexOf("return (\n    <>\n      {/* Refonte templates 2026-06-22");
    const v1 = src.slice(debut);
    expect(v1).toContain("max-w-[52rem]");
    expect(v1).toContain("Mis à jour le ");
    expect(v1).not.toContain("data-gabarit");
    expect(v1).not.toContain("ArticleGabarit");
  });

  it("generateMetadata ne dépend pas de l'interrupteur (métadonnées identiques allumé/éteint)", () => {
    const debut = src.indexOf("export async function generateMetadata");
    const fin = src.indexOf("export default async function BlogArticle");
    expect(debut).toBeGreaterThan(0);
    expect(fin).toBeGreaterThan(debut);
    const meta = src.slice(debut, fin);
    expect(meta).not.toMatch(/gabaritsV2Actifs|chargerJobGabarit|ArticleGabarit/);
    expect([...src.matchAll(/gabaritsV2Actifs\(\)/g)]).toHaveLength(1);
  });

  it("le JSON-LD passé au gabarit est celui de la V1 (articleJsonLd + FAQPage du corps éventuel : l\u2019auteur est émis en ligne depuis le 02/12/2026), sans nouveau nœud", () => {
    const garde = src.indexOf("if (gabaritsV2Actifs())");
    const retourV1 = src.indexOf("return (\n    <>\n      {/* Refonte templates 2026-06-22");
    const bloc = src.slice(garde, retourV1);
    expect(bloc).toContain("jsonLd={[articleJsonLd, ...(faqCorpsJsonLd ? [faqCorpsJsonLd] : [])]}");
    expect(bloc).not.toMatch(/build\w*JsonLd\(/);
  });

  it("aucun use client dans le socle", () => {
    for (const f of [
      "src/app/[locale]/blog/_v2027/CorpsArticle.tsx",
      "src/app/[locale]/blog/_v2027/corps-gabarit.tsx",
      "src/lib/blog/gabarits-v2.ts",
      "src/server/content-gen/blog/gabarits.ts",
    ]) {
      expect(readFileSync(f, "utf8")).not.toMatch(/["']use client["']/);
    }
  });
});
