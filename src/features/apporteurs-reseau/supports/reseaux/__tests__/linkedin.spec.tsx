// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("../rendu/photo", () => ({
  photoPng: async (j: string | null) =>
    j ? (await import("./__fixtures__/controles-v41")).photoFictive() : null,
}));

import { kitDe } from "../catalogue-reseaux";
import { LINKEDIN } from "../linkedin";
import { garderVocabulaire } from "../textes/vocabulaire";
import { specVisuel } from "../zones";
import { PERSONNES } from "./__fixtures__/personnes";
import { delaiRendu, testsVisuelsV41 } from "./__fixtures__/controles-v41";

delaiRendu();

describe("LinkedIn · fiche", () => {
  it("une composition 1584 × 396 pour les deux appareils, deux zones sûres", () => {
    for (const id of ["banniere-ordinateur", "banniere-telephone"]) {
      const s = specVisuel("linkedin", id)!;
      expect([s.largeur, s.hauteur]).toEqual([1584, 396]);
      expect(s.gabarit).toBe("linkedin-banniere");
      expect(s.zonesSures).toEqual([
        { x: 244, y: 14, l: 1096, h: 166 },
        { x: 560, y: 180, l: 780, h: 120 },
      ]);
    }
    expect(LINKEDIN.visuels.map((v) => v.id)).toEqual(
      expect.arrayContaining(["banniere-ordinateur", "banniere-telephone", "photo-profil"]),
    );
  });

  it("champs : Titre 220 sans lien, Infos 2 600 avec lien", () => {
    expect(LINKEDIN.champs).toEqual([
      { champ: "Titre", longueur: "titre", max: 220, lienPermis: false },
      { champ: "Infos", longueur: "long", max: 2600, lienPermis: true },
    ]);
    expect(LINKEDIN.champLien).toMatch(/Site web/);
  });

  it("parcours : 6 étapes, actions valides, lien de SA page, vocabulaire publié", () => {
    const ids = new Set(LINKEDIN.visuels.map((v) => v.id));
    expect(LINKEDIN.etapes.map((e) => e.numero)).toEqual([1, 2, 3, 4, 5, 6]);
    for (const e of LINKEDIN.etapes) {
      expect(e.titre.length).toBeLessThanOrEqual(60);
      expect(e.texte.length).toBeLessThanOrEqual(220);
      expect(garderVocabulaire(`${e.titre} ${e.texte}`)).toEqual([]);
      if (e.action?.type === "telecharger")
        for (const v of e.action.visuels) expect(ids.has(v)).toBe(true);
    }
    for (const p of PERSONNES) {
      const k = kitDe(p);
      const li = k.reseaux.find((r) => r.cle === "linkedin")!;
      expect(li.etapesAdaptees.some((e) => e.texte.includes(p.url))).toBe(true);
      expect(k.descriptif.titre.length).toBeLessThanOrEqual(220);
      expect(k.descriptif.long.endsWith(`Ma page web : ${p.url}`)).toBe(true);
    }
  });
});

describe("LinkedIn · rendu", () => {
  testsVisuelsV41("linkedin", ["banniere-ordinateur"]);

  it("les deux ids de bannière rendent la même image", async () => {
    const { rendreVisuel } = await import("../rendu/rendu");
    const [a, b] = await Promise.all(
      ["banniere-ordinateur", "banniere-telephone"].map((id) =>
        rendreVisuel(PERSONNES[0], "linkedin", id),
      ),
    );
    expect(a!.octets.equals(b!.octets)).toBe(true);
  });
});
