/**
 * Audit pages SEO/GEO 2026-12-16 (P2) — un titre d'une ou deux mots est rendu entièrement dans
 * `titleEm` (`lead` vide) : le héros doit quand même porter son H1.
 */
// @vitest-environment jsdom

import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import { Section } from "../Section";

describe("Section — titre porté par l'accent seul", () => {
  it("rend un H1 quand seul `titleEm` est fourni", () => {
    const { container } = render(
      <Section titleAs="h1" title="" titleEm="Tarifs">
        x
      </Section>,
    );
    const h1 = container.querySelectorAll("h1");
    expect(h1).toHaveLength(1);
    expect(h1[0]!.textContent?.trim()).toBe("Tarifs");
  });

  it("ne rend aucun titre sans `title` ni `titleEm`", () => {
    const { container } = render(<Section titleAs="h1">x</Section>);
    expect(container.querySelectorAll("h1")).toHaveLength(0);
  });
});
