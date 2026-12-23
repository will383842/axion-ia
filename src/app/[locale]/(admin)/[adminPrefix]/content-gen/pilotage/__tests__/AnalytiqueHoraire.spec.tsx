import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { VueHoraire } from "@/server/seo-pilotage/lecture-unique/analytique-horaire";
import { AnalytiqueHoraire } from "../_v2/AnalytiqueHoraire";

const actuel = {
  heure: "2026-03-10T13:00:00Z",
  hote: "axion-ia.com",
  requetes: 0,
  erreurs5xx: 4,
  erreurs404: 0,
  tauxHit: null,
  robots: { googlebot: 2 },
};
const VUE: VueHoraire = {
  dernierSuccesLe: "2026-03-10T14:17:00Z",
  raison: null,
  lignes: [{ heure: actuel.heure, hote: actuel.hote, actuel, reference: null }],
};

describe("AnalytiqueHoraire (rendu)", () => {
  it("référence et taux absents : « indisponible », jamais 0", () => {
    const h = renderToStaticMarkup(<AnalytiqueHoraire vue={VUE} />);
    expect(h).toContain("7 j avant : indisponible");
    expect(h).toContain("axion-ia.com");
    expect(h).not.toContain("0 %");
  });

  it("relevé illisible : phrase claire ; non chargé : rien", () => {
    expect(renderToStaticMarkup(<AnalytiqueHoraire vue={null} />)).toContain("indisponible");
    expect(renderToStaticMarkup(<AnalytiqueHoraire vue={undefined} />)).toBe("");
  });
});
