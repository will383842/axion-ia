/**
 * Contrôle visuel V2 (21/12/2026) : le layout du site porte déjà un `<main id="main">`, donc le gabarit des pages
 * de données ne doit pas en ajouter un second ; le questionnaire client n'a pas ce layout, sa coquille 2027 doit
 * en porter un (et un seul).
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const lire = (p: string) => readFileSync(p, "utf8");

describe("contrôle V2 : un seul <main> par page", () => {
  it("le gabarit des pages de données n'ouvre pas de <main>", () => {
    expect(lire("src/components/pages-2027/donnees/GabaritDonnees.tsx")).not.toContain("<main");
  });
  it("la coquille 2027 du questionnaire client porte exactement un <main>", () => {
    const src = lire("src/app/questionnaire/[id]/[jeton]/_v2027/Coquille2027.tsx");
    expect(src.match(/<main[\s>]/g)).toHaveLength(1);
  });
});
