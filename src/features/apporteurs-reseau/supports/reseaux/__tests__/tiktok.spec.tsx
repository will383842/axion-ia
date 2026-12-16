// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("../rendu/photo", () => ({
  photoPng: async (j: string | null) =>
    j ? (await import("./__fixtures__/controles-v41")).photoFictive() : null,
}));

import { kitDe } from "../catalogue-reseaux";
import { garderVocabulaire } from "../textes/vocabulaire";
import { TIKTOK } from "../tiktok";
import { specVisuel } from "../zones";
import { PERSONNES } from "./__fixtures__/personnes";
import { delaiRendu, testsVisuelsV41 } from "./__fixtures__/controles-v41";

delaiRendu();

describe("TikTok : fiche", () => {
  it("bio ≤ 80, lien dans « Site web », repli par l'adresse courte", () => {
    const bio = TIKTOK.champs.find((c) => c.champ === "Bio")!;
    expect(bio.max).toBe(80);
    expect(TIKTOK.champLien).toBe("Site web");
    for (const p of PERSONNES) {
      const kit = kitDe(p);
      expect(kit.descriptif.court.length).toBeLessThanOrEqual(80);
      const tt = kit.reseaux.find((r) => r.cle === "tiktok")!;
      const etapeLien = tt.etapesAdaptees.find((e) => e.titre.includes("lien"))!;
      expect(etapeLien.texte).toContain(p.url);
      expect(etapeLien.texte).toContain(p.urlCourte);
      expect(tt.avertissements.join(" ")).toContain("1 000 abonnés");
    }
  });

  it("parcours : visuels cités connus, étapes courtes, vocabulaire publié", () => {
    const ids = new Set(TIKTOK.visuels.map((v) => v.id));
    for (const e of TIKTOK.etapes) {
      expect(e.texte.length).toBeLessThanOrEqual(220);
      expect(e.titre.length).toBeLessThanOrEqual(60);
      expect(garderVocabulaire(`${e.titre} ${e.texte}`)).toEqual([]);
      if (e.action?.type === "telecharger")
        for (const v of e.action.visuels) expect(ids.has(v)).toBe(true);
    }
    expect(specVisuel("tiktok", "publication-epinglee")).toMatchObject({
      largeur: 1080,
      hauteur: 1920,
    });
  });
});

describe("TikTok : rendu", () => {
  testsVisuelsV41("tiktok", ["photo-profil", "publication-epinglee"]);
});
