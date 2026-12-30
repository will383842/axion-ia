// La liste DESSINÉE (verso du flyer Formations, intérieur du dépliant), relue dans les fichiers livrés par
// `scripts/apporteurs/fonds-flyers-2027.mjs`, suit le catalogue : une formation ajoutée, retirée, renommée ou
// de durée changée fait rougir cet essai. Il faut alors refaire les DEUX documents, puis relancer le script.
import { describe, expect, it } from "vitest";

import { FORMATIONS_V2 } from "@/content/formations/catalog-v2";

import dessinees from "../formations-dessinees.json";

/** « — » du catalogue et « , » du dessin, apostrophes droites et courbes : la même chose. */
const net = (t: string): string => t.replace(/’/g, "'").replace(/ — /g, ", ");
const GROUPES = {
  generale: "Pour tous les services",
  metier: "Par métier",
  secteur: "Par secteur",
} as const;
const DUREES: Record<string, readonly [string, string]> = {
  "4h": ["4 heures", "4 h"],
  "1j": ["1 jour", "1 j"],
  "2j": ["2 jours", "2 j"],
};

const attendu = (documentDessine: 0 | 1) =>
  FORMATIONS_V2.filter((f) => f.categorie)
    .map((f) => [GROUPES[f.categorie!], net(f.titreFr), DUREES[f.duree]?.[documentDessine]])
    .sort();

describe.each([
  ["le verso du flyer Formations", dessinees.flyerFormations, 0],
  ["le dépliant", dessinees.depliant, 1],
] as const)("la liste dessinée sur %s", (_nom, lignes, rang) => {
  const formations = lignes.filter((l) => l.groupe !== "Séminaire");

  it("reprend exactement le catalogue : titres, groupes et durées", () => {
    expect(formations.map((l) => [l.groupe, net(l.titre), l.duree]).sort()).toEqual(attendu(rang));
  });

  it("finit par le seul séminaire du catalogue, sans aucun prix", () => {
    const seminaires = FORMATIONS_V2.filter((f) => !f.categorie);
    const dessines = lignes.filter((l) => l.groupe === "Séminaire");
    expect(seminaires).toHaveLength(1);
    expect(dessines).toHaveLength(1);
    // Le titre catalogue est « Séminaire IA — … » ; le dépliant n'imprime que sa suite.
    const suite = seminaires[0]!.titreFr.split(" — ")[1]!;
    expect(net(dessines[0]!.titre)).toContain(net(suite));
    expect(dessines[0]!.duree).toBe(DUREES[seminaires[0]!.duree]?.[rang]);
    expect(JSON.stringify(lignes)).not.toMatch(/€|\bHT\b/);
  });
});
