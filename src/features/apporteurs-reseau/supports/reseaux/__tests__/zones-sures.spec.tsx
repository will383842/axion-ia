// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("../rendu/photo", () => ({
  photoPng: async (j: string | null) =>
    j ? (await import("./__fixtures__/controles-v41")).photoFictive() : null,
}));

import { construireArbre } from "../rendu/rendu";
import type { SpecVisuel } from "../types";
import { specVisuel } from "../zones";
import { boitesDe, type Boite } from "./__fixtures__/boites";
import { delaiRendu } from "./__fixtures__/controles-v41";
import { PERSONNES_REF } from "./__fixtures__/personnes";

delaiRendu();

const dans = (
  b: Boite | undefined,
  z: { x0: number; x1: number; y0: number; y1: number },
  nom: string,
) => {
  expect(b, `${nom} : présent`).toBeDefined();
  expect(b!.x, `${nom} : bord gauche`).toBeGreaterThanOrEqual(z.x0);
  expect(b!.x + b!.l, `${nom} : bord droit`).toBeLessThanOrEqual(z.x1);
  expect(b!.y, `${nom} : haut`).toBeGreaterThanOrEqual(z.y0);
  expect(b!.y + b!.h, `${nom} : bas`).toBeLessThanOrEqual(z.y1);
};

describe.each(PERSONNES_REF.map((p) => [p.nom, p] as const))("zones sûres · %s", (_n, p) => {
  it("LinkedIn : prénom, étiquette, logo, cachet dans x 244–1340", async () => {
    const spec = specVisuel("linkedin", "banniere-ordinateur") as SpecVisuel;
    const b = await boitesDe((await construireArbre(p, spec))!);
    const z = { x0: 244, x1: 1340, y0: 14, y1: 300 };
    for (const k of ["prenom", "etiquette", "logo", "cachet"] as const) dans(b[k], z, k);
  });
  it("Facebook : prénom, étiquette, logo, cachet dans x 500–1620, y 170–620", async () => {
    const spec = specVisuel("facebook", "banniere-ordinateur") as SpecVisuel;
    const b = await boitesDe((await construireArbre(p, spec))!);
    const z = { x0: 500, x1: 1620, y0: 170, y1: 620 };
    for (const k of ["prenom", "etiquette", "logo", "cachet"] as const) dans(b[k], z, k);
  });
});
