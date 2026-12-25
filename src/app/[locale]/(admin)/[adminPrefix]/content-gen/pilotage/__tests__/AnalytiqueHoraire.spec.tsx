import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { VueHoraire } from "@/server/seo-pilotage/lecture-unique/analytique-horaire";
import { AnalytiqueHoraire } from "../_v2/AnalytiqueHoraire";
import { lireAnalytiqueHoraire } from "@/server/seo-pilotage/lecture-unique/analytique-horaire";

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

describe("AnalytiqueHoraire : dates illisibles", () => {
  const lire = (doc: object) =>
    lireAnalytiqueHoraire({
      contentGenConfig: { findUnique: async () => ({ value: doc }) },
    } as never);
  const DOC = {
    version: 1,
    premierEssaiLe: "2026-03-10T14:17:00Z",
    dernierEssaiLe: "2026-03-10T14:17:00Z",
    dernierSuccesLe: "2026-03-10T14:17:00Z",
    heures: { [actuel.heure]: [actuel] },
  };

  it.each(["", "pas une date"])(
    "dernière lecture datée « %s » en base : le tableau s'affiche",
    async (dernierSuccesLe) => {
      const vue = await lire({ ...DOC, dernierSuccesLe });
      const h = renderToStaticMarkup(<AnalytiqueHoraire vue={vue} />);
      expect(h).toContain(
        `Dernière lecture réussie : ${dernierSuccesLe ? "date inconnue" : "indisponible"}`,
      );
      expect(h).toContain("10/03 14:00");
    },
  );

  it("heure illisible en base : relevé « indisponible », l'écran tient", async () => {
    const vue = await lire({ ...DOC, heures: { "pas une date": [actuel] } });
    expect(vue).toBeNull();
    expect(renderToStaticMarkup(<AnalytiqueHoraire vue={vue} />)).toContain("Relevé indisponible");
  });
});
