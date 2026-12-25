/**
 * L'interrupteur du blog échoue FERMÉ. Seul le booléen `true` l'allume ; réglage absent, vide, mal
 * écrit ou illisible l'éteint (AUD-L6, P0-21).
 */
import { describe, expect, it } from "vitest";
import { blogSansRelectureHumaine, publicationAutoBlogActive } from "../publication-auto-blog";

const ok = (valeur: unknown, ligneAbsente = false) =>
  ({ lecture: "ok", valeur, ligneAbsente }) as const;

describe("interrupteur publicationAutoBlog", () => {
  it("éteint : réglage absent (ligne ou clé) ou vide", () => {
    expect(publicationAutoBlogActive(ok({}, true))).toBe(false);
    expect(publicationAutoBlogActive(ok({}))).toBe(false);
    expect(publicationAutoBlogActive(ok({ autre: 1 }))).toBe(false);
    expect(publicationAutoBlogActive(ok({ publicationAutoblog: true }))).toBe(false);
  });
  it("allumé : le booléen true seulement", () => {
    expect(publicationAutoBlogActive(ok({ publicationAutoBlog: true }))).toBe(true);
  });
  it("éteint : lecture impossible", () => {
    expect(publicationAutoBlogActive({ lecture: "impossible" })).toBe(false);
  });
  it('éteint : false, "false", null, 0, "", "true", 1', () => {
    for (const v of [false, "false", null, 0, "", "true", 1, [], {}]) {
      expect(publicationAutoBlogActive(ok({ publicationAutoBlog: v })), String(v)).toBe(false);
    }
  });
  it("éteint : configuration qui n'est pas un objet", () => {
    for (const v of [null, "x", 3, []]) {
      expect(publicationAutoBlogActive(ok(v)), String(v)).toBe(false);
    }
  });
  it("blogSansRelectureHumaine : type du blog seulement", () => {
    expect(blogSansRelectureHumaine("blog_from_title", ok({ publicationAutoBlog: true }))).toBe(
      true,
    );
    expect(blogSansRelectureHumaine("comparison", ok({ publicationAutoBlog: true }))).toBe(false);
    expect(blogSansRelectureHumaine("blog_from_title", { lecture: "impossible" })).toBe(false);
  });
});
