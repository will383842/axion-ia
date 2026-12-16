import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { intertitreCategorie, motCompteurCollaborateurs } from "../accords-hub";
import { cheminsPublicsFiche, CHEMIN_PAGE_REJOINDRE } from "../chemins-publics";
import { textesLibresContiennentFamille } from "../regles";
import { departementsLimitrophes } from "../departements-limitrophes";
import { cheminDepartement, cheminsZoneCollaborateur } from "../zone";
import { getRegionByDepartement } from "@/content/villes/core";

describe("E1 : la page Rejoindre est revalidée", () => {
  it("figure dans les chemins publics d'une fiche, en dernier (sous le plafond de purge)", () => {
    const chemins = cheminsPublicsFiche("alice");
    expect(CHEMIN_PAGE_REJOINDRE).toBe("/fr/devenir-commercial-ia");
    expect(chemins.at(-1)).toBe("/fr/devenir-commercial-ia");
  });
});

describe("E2 : un retrait atteint les départements voisins", () => {
  const zone = cheminsZoneCollaborateur({
    departmentCode: "35",
    citySlug: "rennes",
    afficherVille: true,
  });

  it("la zone contient la page de chaque département limitrophe", () => {
    const voisins = departementsLimitrophes("35");
    expect(voisins.length).toBeGreaterThan(0);
    for (const v of voisins) {
      const region = getRegionByDepartement(v)!;
      expect(zone).toContain(cheminDepartement(region.slug, v));
    }
  });

  it("les voisins passent après la région, le département et la ville, sans doublon", () => {
    expect(zone.indexOf("/fr/implantations/bretagne")).toBe(0);
    expect(zone.indexOf("/fr/implantations/bretagne/departement/35")).toBe(1);
    expect(new Set(zone).size).toBe(zone.length);
  });

  it("la liste complète d'une fiche reste sous le plafond de 30 purges, plans compris", () => {
    for (const code of ["35", "75", "69", "13", "2A", "01", "77"]) {
      const z = cheminsZoneCollaborateur({
        departmentCode: code,
        citySlug: null,
        afficherVille: false,
      });
      const tous = cheminsPublicsFiche("alice", z);
      expect(tous.length).toBeLessThanOrEqual(30);
      expect(tous).toContain("/sitemap-index.xml");
    }
  });
});

describe("E3 : le nom de famille du dossier est refusé dans les textes libres", () => {
  const nomComplet = "Camille Martin";
  it("refuse la présentation, la citation ou le texte alternatif qui portent le nom", () => {
    expect(
      textesLibresContiennentFamille(["Je suis Camille Martin, à Lyon."], "Camille", nomComplet),
    ).toBe(true);
    expect(
      textesLibresContiennentFamille(["Ma phrase : « Martin vous répond »"], "Camille", nomComplet),
    ).toBe(true);
    expect(textesLibresContiennentFamille(["Portrait de Martin"], "Camille", nomComplet)).toBe(
      true,
    );
    expect(textesLibresContiennentFamille(["camillemartin"], "Camille", nomComplet)).toBe(true);
  });
  it("accepte les textes sans le nom, et ne confond pas un mot qui le contient", () => {
    expect(
      textesLibresContiennentFamille(
        ["Je suis Camille, à Lyon.", "Portrait de Camille"],
        "Camille",
        nomComplet,
      ),
    ).toBe(false);
    expect(
      textesLibresContiennentFamille(["Saint-Martin-d'Hères est ma ville"], "Camille", nomComplet),
    ).toBe(true);
    expect(textesLibresContiennentFamille(["martinet"], "Camille", nomComplet)).toBe(false);
    expect(textesLibresContiennentFamille([undefined, null, ""], "Camille", nomComplet)).toBe(
      false,
    );
  });
  it("sans nom connu, ne refuse rien ; rend un booléen, jamais le fragment", () => {
    expect(textesLibresContiennentFamille(["Camille"], "Camille", "")).toBe(false);
    expect(typeof textesLibresContiennentFamille(["Martin"], "Camille", nomComplet)).toBe(
      "boolean",
    );
  });
});

describe("E4 : accords du compteur et des intertitres", () => {
  it("compteur : 1, plusieurs, féminin, mélange, neutre", () => {
    expect(motCompteurCollaborateurs(["m"])).toBe("collaborateur");
    expect(motCompteurCollaborateurs(["f"])).toBe("collaboratrice");
    expect(motCompteurCollaborateurs(["n"])).toBe("collaboratrice ou collaborateur");
    expect(motCompteurCollaborateurs(["f", "f"])).toBe("collaboratrices");
    expect(motCompteurCollaborateurs(["f", "m"])).toBe("collaborateurs");
    expect(motCompteurCollaborateurs(Array.from({ length: 200 }, () => "f" as const))).toBe(
      "collaboratrices",
    );
    expect(
      motCompteurCollaborateurs(
        Array.from({ length: 200 }, (_, i) => (i ? "m" : "f") as "f" | "m"),
      ),
    ).toBe("collaborateurs");
  });
  it("intertitres : singulier pour une personne, féminin si toutes", () => {
    const apporteur = { singulier: "Collaborateur", pluriel: "Collaborateurs" };
    expect(intertitreCategorie("apporteur", apporteur, ["f"])).toBe("Collaboratrice");
    expect(intertitreCategorie("apporteur", apporteur, ["m"])).toBe("Collaborateur");
    expect(intertitreCategorie("apporteur", apporteur, ["n"])).toBe(
      "Collaboratrice ou collaborateur",
    );
    expect(intertitreCategorie("apporteur", apporteur, ["f", "f", "f"])).toBe("Collaboratrices");
    expect(intertitreCategorie("apporteur", apporteur, ["f", "m"])).toBe("Collaborateurs");
    const dev = { singulier: "Développeur", pluriel: "Développeurs" };
    expect(intertitreCategorie("developpeur", dev, ["f"])).toBe("Développeuse");
    expect(intertitreCategorie("developpeur", dev, ["m"])).toBe("Développeur");
    const spe = { singulier: "Spécialiste IA", pluriel: "Spécialistes IA" };
    expect(intertitreCategorie("specialiste-ia", spe, ["f"])).toBe("Spécialiste IA");
  });
});

describe("E2/E3 : branchements (lecture du code)", () => {
  const lire = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
  it("le retrait par le worker passe par la zone, donc par les voisins", () => {
    expect(lire("src/features/apporteurs-reseau/page-equipe-retrait.ts")).toMatch(
      /revaliderFicheDepuisLeWorker\(slug, cheminsZoneCollaborateur\(zone\)\)/,
    );
  });
  it("le dépôt de la page et le texte alternatif de la photo appellent le contrôle du nom", () => {
    expect(lire("src/features/apporteurs-reseau/page-equipe.ts")).toMatch(
      /textesLibresContiennentFamille\(/,
    );
    expect(lire("src/server/equipe/photo-collaborateur.ts")).toMatch(
      /textesLibresContiennentFamille\(/,
    );
  });
});
