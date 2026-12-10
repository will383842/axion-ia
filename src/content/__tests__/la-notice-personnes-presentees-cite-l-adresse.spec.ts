/**
 * Information art. 14 des personnes présentées par un apporteur : depuis le 2026-12-10 le formulaire
 * recueille l'adresse de l'établissement (donnée personnelle pour une entreprise individuelle). La
 * notice doit la citer parmi les données collectées.
 */
import { describe, expect, it } from "vitest";

import { LEGAL_PAGES } from "../legal";

describe("notice « Personnes présentées par un apporteur d'affaires »", () => {
  it("cite l'adresse de l'établissement parmi les données collectées", () => {
    const s = LEGAL_PAGES.find((p) => p.slug === "politique-confidentialite")?.fr.sections.find(
      (x) => x.anchor === "personnes-presentees-par-un-apporteur",
    );
    expect(s?.body).toContain("l'adresse de votre établissement");
  });
});
