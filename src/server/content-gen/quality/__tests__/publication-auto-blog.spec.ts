/**
 * C44 lot 2 : l'interrupteur du blog échoue FERMÉ. Seuls « ligne absente », « clé absente » et le
 * booléen `true` l'allument ; tout le reste (erreur de lecture, "false", null, 0…) l'éteint.
 */
import { describe, expect, it } from "vitest";
import { blogSansRelectureHumaine, publicationAutoBlogActive } from "../publication-auto-blog";

const ok = (valeur: unknown, ligneAbsente = false) =>
  ({ lecture: "ok", valeur, ligneAbsente }) as const;

describe("interrupteur publicationAutoBlog", () => {
  it("allumé : ligne absente, clé absente, true", () => {
    expect(publicationAutoBlogActive(ok({}, true))).toBe(true);
    expect(publicationAutoBlogActive(ok({}))).toBe(true);
    expect(publicationAutoBlogActive(ok({ autre: 1 }))).toBe(true);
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
    expect(blogSansRelectureHumaine("blog_from_title", ok({}, true))).toBe(true);
    expect(blogSansRelectureHumaine("comparison", ok({}, true))).toBe(false);
    expect(blogSansRelectureHumaine("blog_from_title", { lecture: "impossible" })).toBe(false);
  });
});
