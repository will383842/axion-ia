// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("../rendu/photo", () => ({
  photoPng: async (j: string | null) =>
    j ? (await import("./__fixtures__/controles-v41")).photoFictive() : null,
}));

import { kitDe } from "../catalogue-reseaux";
import { FACEBOOK } from "../facebook";
import { garderVocabulaire } from "../textes/vocabulaire";
import { specVisuel } from "../zones";
import { PERSONNES } from "./__fixtures__/personnes";
import { delaiRendu, testsVisuelsV41 } from "./__fixtures__/controles-v41";

delaiRendu();

describe("Facebook : fiche", () => {
  it("une seule couverture 1640 × 924 pour les deux appareils, zone sûre commune", () => {
    const s = specVisuel("facebook", "couverture")!;
    expect([s.largeur, s.hauteur]).toEqual([1640, 924]);
    expect(s.libelle).toBe("Couverture (ordinateur et téléphone)");
    expect(s.zoneUtile).toEqual({ x: 640, y: 170, l: 750, h: 580 });
    expect(s.gabarit).toBe("facebook-couverture");
    expect(s.repere).toBe("logo");
    // Un seul fichier : les deux recadrages (ordinateur ET téléphone) sont portés par la même spec.
    expect(s.recadrages.map((r) => r.appareil).sort()).toEqual(["ordinateur", "telephone"]);
    expect(specVisuel("facebook", "banniere-ordinateur")).toBe(
      specVisuel("facebook", "couverture"),
    );
    expect(specVisuel("facebook", "banniere-telephone")).toBe(specVisuel("facebook", "couverture"));
  });

  it("visuels : photo de profil (logo, logo + cachet) puis la couverture unique", () => {
    expect(FACEBOOK.visuels.map((v) => v.id)).toEqual([
      "photo-profil",
      "photo-profil-cachet",
      "couverture",
    ]);
    expect(FACEBOOK.champs[0]).toMatchObject({ longueur: "court", max: 101, lienPermis: false });
    expect(FACEBOOK.champLien).toBe("Liens");
  });

  it("parcours : visuels téléchargés connus, étapes courtes, vocabulaire publié", () => {
    const ids = new Set(FACEBOOK.visuels.map((v) => v.id));
    for (const e of FACEBOOK.etapes) {
      expect(e.titre.length).toBeLessThanOrEqual(60);
      expect(e.texte.length).toBeLessThanOrEqual(220);
      expect(garderVocabulaire(`${e.titre} ${e.texte}`)).toEqual([]);
      if (e.action?.type === "telecharger")
        for (const v of e.action.visuels) expect(ids.has(v)).toBe(true);
    }
    for (const t of [FACEBOOK.pourquoi, ...FACEBOOK.avertissements])
      expect(garderVocabulaire(t), t).toEqual([]);
  });

  it("le lien de SA page figure dans le parcours et le descriptif", () => {
    for (const p of PERSONNES) {
      const k = kitDe(p);
      const fb = k.reseaux.find((r) => r.cle === "facebook")!;
      expect(fb.etapesAdaptees.some((e) => e.texte.includes(p.url))).toBe(true);
      expect(k.descriptif.court.length).toBeLessThanOrEqual(101);
    }
  });
});

describe("Facebook : rendu", () => {
  testsVisuelsV41("facebook", ["photo-profil", "photo-profil-cachet", "couverture"]);
});
