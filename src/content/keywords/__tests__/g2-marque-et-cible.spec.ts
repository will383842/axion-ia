/**
 * Interventions (G2) : la marque s'écrit « Axion-IA.com » et « ETI » n'apparaît ni dans les
 * titres ni dans les descriptions (le public visé est TPE, PME, associations, collectivités).
 * Les mots-clés cibles et les adresses ne sont pas concernés.
 */
import { describe, expect, it } from "vitest";

import { KW_INTERVENTIONS_G2 } from "../g2-interventions";

const textes = KW_INTERVENTIONS_G2.flatMap((s) => {
  const i = s.injection;
  return i ? [i.h1, i.metaTitle, i.metaDescription, ...(i.h2Variants ?? [])] : [];
}).filter((t): t is string => typeof t === "string");

describe("G2 : titres et descriptions", () => {
  it("parcourt bien les textes", () => expect(textes.length).toBeGreaterThan(100));

  it("la marque s'écrit « Axion-IA.com »", () => {
    expect(textes.filter((t) => /Axion[- ]IA(?!\.com)/u.test(t))).toEqual([]);
  });

  it("ne nomme plus les ETI", () => {
    expect(textes.filter((t) => /\bETI\b/u.test(t))).toEqual([]);
  });

  it("tient les longueurs : titre ≤ 60, description ≤ 155", () => {
    const longs = KW_INTERVENTIONS_G2.flatMap((s) => [
      ...((s.injection?.metaTitle?.length ?? 0) > 60 ? [s.injection!.metaTitle!] : []),
      ...((s.injection?.metaDescription?.length ?? 0) > 155 ? [s.injection!.metaDescription!] : []),
    ]);
    expect(longs).toEqual([]);
  });
});
