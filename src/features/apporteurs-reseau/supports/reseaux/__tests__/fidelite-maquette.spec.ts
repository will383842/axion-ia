// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { rotationExacte } from "../rendu/briques";
import { mesureursManrope } from "../rendu/rendu";

describe("fidélité aux maquettes : ce que Chromium fait et que satori ne fait pas", () => {
  it("la mesure crène comme Chromium (valeurs relevées dans les maquettes HTML)", async () => {
    const m = await mesureursManrope();
    // getBoundingClientRect() dans Chromium, Manrope variable, 48 px.
    expect(m[700]("collaboratrice Axion-IA.com à Lyon", 48, -0.02)).toBeCloseTo(770.4, 0);
    expect(m[800]("Camille,", 48, -0.045)).toBeCloseTo(176.5, 0);
    expect(m[800]("Journée IA", 24)).toBeCloseTo(125.27, 0);
    expect(m[800].crenage("Camille,")).toBeLessThan(0);
  });

  it("rotationExacte : le centre retombe sur lui-même malgré l'arrondi de satori", () => {
    const [, dx, dy] = /translate\(([-\d.]+)px, ([-\d.]+)px\) rotate\(3deg\)/
      .exec(rotationExacte(3, 1523, 366))!
      .map(Number) as [number, number, number];
    // Matrice de satori : coefficients à 2 décimales (cos 3° → 1, sin 3° → 0,05).
    const r = (3 * Math.PI) / 180;
    const e = 1523 - (1523 * Math.cos(r) - 366 * Math.sin(r));
    const f = 366 - (1523 * Math.sin(r) + 366 * Math.cos(r));
    const x = 1 * 1523 + -0.05 * 366 + e + dx;
    const y = 0.05 * 1523 + 1 * 366 + f + dy;
    expect(Math.abs(x - 1523)).toBeLessThan(0.05);
    expect(Math.abs(y - 366)).toBeLessThan(0.05);
  });
});
