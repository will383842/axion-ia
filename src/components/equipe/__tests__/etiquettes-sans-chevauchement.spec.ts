import { describe, expect, it } from "vitest";
import {
  etiquettesSeChevauchent,
  largeurEtiquettePx,
  villesDuDepartement,
} from "../CarteDepartement";

describe("anti-chevauchement des étiquettes de villes", () => {
  it("Loire-Atlantique : Nantes garde son étiquette, Saint-Nazaire n'a que son point", () => {
    const v = villesDuDepartement("44", "Nantes");
    expect(v.find((x) => x.nom === "Nantes")?.etiquette).toBe(true);
    expect(v.find((x) => x.nom === "Saint-Nazaire")?.etiquette).toBe(false);
  });

  it("pour tout département et toute ville principale : la principale est lisible et aucune paire étiquetée ne se chevauche", async () => {
    const { CONTOURS_DEPARTEMENTS } = await import("@/lib/carte-france/zoom-departement");
    for (const code of Object.keys(CONTOURS_DEPARTEMENTS)) {
      const w = CONTOURS_DEPARTEMENTS[code]!.w + 16;
      const { getVillesCoreByDepartement } = await import("@/content/villes/core");
      for (const ville of getVillesCoreByDepartement(code).slice(0, 8)) {
        const l = villesDuDepartement(code, ville.nameFr).filter((x) => x.etiquette);
        if (l.length === 0) continue;
        const ici = villesDuDepartement(code, ville.nameFr).find((x) => x.ici);
        if (ici) expect(ici.etiquette).toBe(true);
        for (let i = 0; i < l.length; i++)
          for (let j = i + 1; j < l.length; j++)
            expect(etiquettesSeChevauchent(l[i]!, l[j]!, w)).toBe(false);
      }
    }
  });

  it("largeur estimée croissante avec le nom", () => {
    expect(largeurEtiquettePx("Saint-Nazaire")).toBeGreaterThan(largeurEtiquettePx("Nantes"));
  });
});
