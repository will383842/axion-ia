// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("../rendu/photo", () => ({
  photoPng: async (j: string | null) =>
    j ? (await import("./__fixtures__/controles-v41")).photoFictive() : null,
}));

import { kitDe } from "../catalogue-reseaux";
import { INSTAGRAM } from "../instagram";
import { garderVocabulaire } from "../textes/vocabulaire";
import { COUVERTURES_A_LA_UNE, specVisuel } from "../zones";
import { PERSONNES } from "./__fixtures__/personnes";
import { delaiRendu, testsVisuelsV41 } from "./__fixtures__/controles-v41";

delaiRendu();

const UNES = COUVERTURES_A_LA_UNE.map(([cle]) => `a-la-une-${cle}`);

describe("Instagram : fiche", () => {
  it("bio ≤ 150, lien dans « Liens », jamais dans la bio", () => {
    const bio = INSTAGRAM.champs.find((c) => c.champ === "Bio")!;
    expect(bio.max).toBe(150);
    expect(bio.lienPermis).toBe(false);
    expect(INSTAGRAM.champLien).toBe("Liens");
    for (const p of PERSONNES) {
      const kit = kitDe(p);
      expect(kit.descriptif.moyen.length).toBeLessThanOrEqual(bio.max);
      expect(kit.descriptif.moyen).not.toMatch(/https?:|www\.|\.com\//);
    }
  });

  it("5 couvertures « À la une » 1080 × 1920 et la publication 1080 × 1440", () => {
    expect(UNES).toEqual([
      "a-la-une-moi",
      "a-la-une-secteurs",
      "a-la-une-journee",
      "a-la-une-avis",
      "a-la-une-contact",
    ]);
    for (const id of UNES)
      expect(specVisuel("instagram", id)).toMatchObject({ largeur: 1080, hauteur: 1920 });
    expect(specVisuel("instagram", "publication-epinglee")).toMatchObject({
      largeur: 1080,
      hauteur: 1440,
    });
    expect(specVisuel("instagram", "a-la-une")).toBeNull();
  });

  it("parcours : visuels cités connus, étapes courtes, vocabulaire publié", () => {
    const ids = new Set(INSTAGRAM.visuels.map((v) => v.id));
    for (const e of INSTAGRAM.etapes) {
      expect(e.texte.length).toBeLessThanOrEqual(220);
      expect(e.titre.length).toBeLessThanOrEqual(60);
      expect(garderVocabulaire(`${e.titre} ${e.texte}`)).toEqual([]);
      if (e.action?.type === "telecharger")
        for (const v of e.action.visuels) expect(ids.has(v)).toBe(true);
    }
    for (const p of PERSONNES) {
      const insta = kitDe(p).reseaux.find((r) => r.cle === "instagram")!;
      expect(insta.etapesAdaptees.some((e) => e.texte.includes(p.url))).toBe(true);
    }
  });
});

describe("Instagram : rendu", () => {
  testsVisuelsV41("instagram", [
    "photo-profil",
    "photo-profil-cachet",
    "publication-epinglee",
    ...UNES,
  ]);
});
