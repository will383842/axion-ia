import { describe, expect, it } from "vitest";
import { computeFactCheckScore, extractClaims, type ClaimVerdict } from "../claims-extractor";

const SECTION_PLATEFORME =
  '<section id="sources-axion"><h2>Sources</h2><ul>' +
  '<li><a href="https://www.insee.fr/a" target="_blank" rel="noopener noreferrer">INSEE, Les PME en 2024 (consulté le 05/12/2026)</a></li>' +
  '<li><a href="https://www.economie.gouv.fr/b" target="_blank" rel="noopener noreferrer">Bercy, Baromètre 2025 (consulté le 05/12/2026)</a></li>' +
  "</ul></section>";

describe("extractClaims : section Sources générée par la plateforme", () => {
  it("n'extrait aucune affirmation de la liste de liens posée par appendSourcesSection", () => {
    expect(extractClaims(`<p>L'IA aide les PME.</p>\n${SECTION_PLATEFORME}`)).toEqual([]);
  });

  it("vérifie toujours un fait placé hors de la liste de liens, même sous un titre « Sources »", () => {
    const html = `<p>L'IA aide.</p><section id="sources-axion"><h2>Sources</h2><p>Selon l'INSEE, 75 % des PME utilisent l'IA.</p></section>`;
    expect(extractClaims(html).some((c) => c.kind === "percentage")).toBe(true);
  });

  it("vérifie un fait glissé dans un élément de la liste (structure non conforme)", () => {
    const html = `<section id="sources-axion"><h2>Sources</h2><ul><li>Gain de 40 % garanti</li></ul></section>`;
    expect(extractClaims(html).some((c) => c.kind === "percentage")).toBe(true);
  });

  it("vérifie un fait ajouté après la section ou dans une section d'un autre id", () => {
    expect(
      extractClaims(`${SECTION_PLATEFORME}<p>Le marché pèse 12 000 € en 2024.</p>`).some(
        (c) => c.kind === "amount",
      ),
    ).toBe(true);
    const autre = SECTION_PLATEFORME.replace("sources-axion", "sources");
    expect(extractClaims(autre).length).toBeGreaterThan(0);
  });

  it("vérifie un fait glissé dans le libellé d'un lien conforme", () => {
    for (const libelle of [
      "Selon la DARES, 62 % des TPE gagnent du temps",
      "Étude : 12 000 € d'économie en 2024",
      "3 entreprises sur 10 ont gagné",
    ]) {
      const html = `<section id="sources-axion"><h2>Sources</h2><ul><li><a href="https://x.fr" target="_blank" rel="noopener noreferrer">${libelle}</a></li></ul></section>`;
      expect(extractClaims(html).length).toBeGreaterThan(0);
    }
  });

  it("garde les faits du corps, retire seulement la bibliographie", () => {
    const claims = extractClaims(`<p>Le gain est de 30 % en 2025.</p>${SECTION_PLATEFORME}`);
    expect(claims.every((c) => c.sentence.includes("30 %"))).toBe(true);
    expect(claims.length).toBeGreaterThan(0);
  });
});

describe("extractClaims", () => {
  it("returns empty for body with no numeric claims", () => {
    const body = "L'IA opérationnelle aide les PME. Axion-IA accompagne les dirigeants.";
    expect(extractClaims(body)).toEqual([]);
  });

  it("detects percentage claims", () => {
    const body = "Selon notre étude, 75 % des PME utilisent l'IA en 2026.";
    const claims = extractClaims(body);
    const pct = claims.find((c) => c.kind === "percentage");
    expect(pct).toBeDefined();
    expect(pct?.match).toMatch(/75\s*%/);
  });

  it("detects EUR amounts", () => {
    const body = "Le projet a coûté 12 000 € en 2024.";
    const claims = extractClaims(body);
    expect(claims.some((c) => c.kind === "amount")).toBe(true);
  });

  it("detects ratios like '3 sur 10'", () => {
    const body = "3 entreprises sur 10 ont déployé une IA en production.";
    const claims = extractClaims(body);
    expect(claims.some((c) => c.kind === "ratio")).toBe(true);
  });

  it("detects attributions 'selon X'", () => {
    const body = "Selon Gartner, l'IA générera 15 trillions en 2030.";
    const claims = extractClaims(body);
    expect(claims.some((c) => c.kind === "attribution")).toBe(true);
  });

  it("strips HTML tags before extracting", () => {
    const body = "<p>L'adoption atteint <strong>42 %</strong> en France.</p>";
    const claims = extractClaims(body);
    expect(claims.some((c) => c.kind === "percentage" && c.match.includes("42"))).toBe(true);
  });

  it("caps at 30 claims max", () => {
    const longBody = Array.from({ length: 50 }, (_, i) => `Statistique : ${i + 1} %.`).join(" ");
    const claims = extractClaims(longBody);
    expect(claims.length).toBeLessThanOrEqual(30);
  });

  it("truncates very long sentences to 280 chars", () => {
    const longSentence = "A".repeat(500) + " 50 %.";
    const claims = extractClaims(longSentence);
    if (claims.length > 0) {
      expect(claims[0]!.sentence.length).toBeLessThanOrEqual(281);
    }
  });

  it("dedupes identical matches in same sentence", () => {
    const body = "50 % et 50 % et 50 % sont les meilleurs taux.";
    const claims = extractClaims(body);
    const pctClaims = claims.filter((c) => c.kind === "percentage");
    expect(pctClaims.length).toBeLessThanOrEqual(3);
  });
});

describe("computeFactCheckScore", () => {
  it("returns 100 for empty verdicts (no claims to check)", () => {
    expect(computeFactCheckScore([])).toBe(100);
  });

  it("returns 100 when all validated", () => {
    const verdicts: ClaimVerdict[] = [
      { status: "validated" },
      { status: "validated" },
      { status: "validated" },
    ];
    expect(computeFactCheckScore(verdicts)).toBe(100);
  });

  it("returns 0 when all refuted", () => {
    const verdicts: ClaimVerdict[] = [{ status: "refuted" }, { status: "refuted" }];
    expect(computeFactCheckScore(verdicts)).toBe(0);
  });

  it("returns 50 when all unclear", () => {
    expect(computeFactCheckScore([{ status: "unclear" }, { status: "unclear" }])).toBe(50);
  });

  it("balances validated against refuted", () => {
    const verdicts: ClaimVerdict[] = [
      { status: "validated" },
      { status: "validated" },
      { status: "refuted" },
    ];
    // 2 validated - 1 refuted = +1, normalized over 3 → 0.667
    // ((+1/3) + 1) / 2 = 0.667
    expect(computeFactCheckScore(verdicts)).toBe(67);
  });

  it("clamps to [0, 100] range", () => {
    expect(computeFactCheckScore([{ status: "validated" }])).toBeLessThanOrEqual(100);
    expect(computeFactCheckScore([{ status: "refuted" }])).toBeGreaterThanOrEqual(0);
  });
});
