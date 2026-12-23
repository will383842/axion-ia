// @vitest-environment node
/** Rubriques de la galerie dans `llms.txt` : mêmes rubriques et même visibilité que le hub. */
import { afterEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ groupBy: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { imageAsset: { groupBy: h.groupBy } } }));

import {
  rubriquesAnnoncees,
  rubriquesGaleriePourLlms,
  sectionRubriquesGalerieLlms,
} from "./rubriques-galerie";
import { cheminsVuesIndexables } from "@/lib/galerie/vues-indexables";
import { MODULE_LABELS_FR } from "@/server/image-bank/taxonomy";

const SITE = "https://axion-ia.com";
const URL_INITIALE = process.env.DATABASE_URL;

afterEach(() => {
  h.groupBy.mockReset();
  if (URL_INITIALE === undefined) delete process.env.DATABASE_URL;
  else process.env.DATABASE_URL = URL_INITIALE;
});

describe("rubriques de la galerie pour llms.txt", () => {
  it("les rubriques sont celles du plan du site des images, libellés de la taxonomie", () => {
    const attendues = cheminsVuesIndexables()
      .filter((c) => /^\?module=[^&]+$/.test(c))
      .map((c) => c.slice("?module=".length));
    expect(rubriquesAnnoncees().map((r) => r.module)).toEqual(attendues);
    for (const r of rubriquesAnnoncees())
      expect(r.libelle).toBe(MODULE_LABELS_FR[r.module].replace("Axion-IA", "Axion-IA.com"));
  });

  it("une ligne par rubrique ayant au moins une image visible, URL absolue", async () => {
    h.groupBy.mockResolvedValue([
      { module: "audits", _count: { _all: 3 } },
      { module: "ville", _count: { _all: 2 } },
      { module: "logo", _count: { _all: 0 } },
    ]);
    const rubriques = await rubriquesGaleriePourLlms();
    expect(rubriques.map((r) => r.module)).toEqual(["audits", "ville"]);
    const section = sectionRubriquesGalerieLlms(rubriques, SITE);
    expect(section.startsWith("## Rubriques de la galerie\n\n")).toBe(true);
    expect(section).toContain(`- [Audits IA](${SITE}/fr/galerie?module=audits): `);
    expect(section).toContain(`${SITE}/fr/galerie?module=ville)`);
    expect(section).not.toContain("module=logo");
    expect(section).not.toMatch(/grenobl|présence locale|€|prix|frais/i);
  });

  it("stub de build, base muette ou aucune image : aucune section, jamais d'erreur", async () => {
    process.env.DATABASE_URL = "postgresql://stub:stub@stub.invalid:5432/stub";
    expect(await rubriquesGaleriePourLlms()).toEqual([]);
    expect(h.groupBy).not.toHaveBeenCalled();
    process.env.DATABASE_URL = "postgresql://x@db/x";
    h.groupBy.mockRejectedValue(new Error("down"));
    expect(await rubriquesGaleriePourLlms()).toEqual([]);
    expect(sectionRubriquesGalerieLlms([], SITE)).toBe("");
  });
});
