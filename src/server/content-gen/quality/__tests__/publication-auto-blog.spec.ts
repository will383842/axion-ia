/**
 * C44 lot 2 + P0-21 : l'interrupteur du blog est ÉTEINT par défaut. Seul le booléen `true` l'allume.
 */
import { describe, expect, it } from "vitest";
import { blogSansRelectureHumaine, publicationAutoBlogActive } from "../publication-auto-blog";

const ok = (valeur: unknown, ligneAbsente = false) =>
  ({ lecture: "ok", valeur, ligneAbsente }) as const;

describe("interrupteur publicationAutoBlog", () => {
  it("allumé : la valeur explicite true seulement", () => {
    expect(publicationAutoBlogActive(ok({ publicationAutoBlog: true }))).toBe(true);
    expect(publicationAutoBlogActive(ok({ autre: 1, publicationAutoBlog: true }))).toBe(true);
  });
  it("éteint : réglage absent (ligne absente ou clé absente)", () => {
    expect(publicationAutoBlogActive(ok({}, true))).toBe(false);
    expect(publicationAutoBlogActive(ok({}))).toBe(false);
    expect(publicationAutoBlogActive(ok({ autre: 1 }))).toBe(false);
  });
  it("éteint : lecture impossible", () => {
    expect(publicationAutoBlogActive({ lecture: "impossible" })).toBe(false);
  });
  it('éteint : false, "false", null, 0, "", "true", 1', () => {
    for (const v of [false, "false", null, 0, "", "true", "TRUE", "oui", 1, [], {}]) {
      expect(publicationAutoBlogActive(ok({ publicationAutoBlog: v })), String(v)).toBe(false);
    }
  });
  it("éteint : configuration qui n'est pas un objet", () => {
    for (const v of [null, "x", 3, []]) {
      expect(publicationAutoBlogActive(ok(v)), String(v)).toBe(false);
    }
  });
  it("blogSansRelectureHumaine : type du blog seulement", () => {
    const allume = ok({ publicationAutoBlog: true });
    expect(blogSansRelectureHumaine("blog_from_title", allume)).toBe(true);
    expect(blogSansRelectureHumaine("comparison", allume)).toBe(false);
    expect(blogSansRelectureHumaine("blog_from_title", { lecture: "impossible" })).toBe(false);
  });
});
