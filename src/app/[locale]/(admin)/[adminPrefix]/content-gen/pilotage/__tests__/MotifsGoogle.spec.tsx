import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { MotifsGoogle } from "../_v2/MotifsGoogle";
import type { VueMotifs } from "@/server/seo-pilotage/lecture-unique/motifs";

const vue: VueMotifs = {
  inspection: [],
  csv: [
    {
      code: "indexe",
      points: [
        { date: "2026-12-01", nombre: 400 },
        { date: "2026-12-08", nombre: 420 },
      ],
    },
    {
      code: "non_indexe",
      points: [
        { date: "2026-12-01", nombre: 90 },
        { date: "2026-12-08", nombre: 80 },
      ],
    },
  ],
  aujourdHui: [
    {
      code: "noindex",
      libelleFr: "Exclue par la balise « noindex »",
      nombre: 14,
      nombreGoogle: 20,
      variation: 4,
      nouveau: false,
    },
    {
      code: "soft_404",
      libelleFr: "Soft 404",
      nombre: 2,
      nombreGoogle: null,
      variation: null,
      nouveau: true,
    },
  ],
  majLe: "2026-12-10",
};

describe("MotifsGoogle", () => {
  it("tableau des raisons : libellé français, deux sources, badge « Nouveau » (forme + mot)", () => {
    const h = renderToStaticMarkup(<MotifsGoogle donnees={vue} />);
    expect(h).toContain("Exclue par la balise");
    expect(h).toContain("Soft 404");
    expect(h).toContain("▲ Nouveau");
    expect(h).toContain("Selon Google");
    expect(h).toContain("Vues par le robot");
    expect(h).toContain("10/12/2026");
    expect(h).toContain("<svg");
  });
  it("sans relevé : « indisponible », jamais 0", () => {
    const h = renderToStaticMarkup(<MotifsGoogle donnees={null} />);
    expect(h).toContain("Indisponible");
    expect(h).not.toMatch(/>0</);
  });
  it("valeur absente d'une source : « indisponible » dans la cellule", () => {
    const h = renderToStaticMarkup(<MotifsGoogle donnees={vue} />);
    expect(h).toContain("indisponible");
  });
});
