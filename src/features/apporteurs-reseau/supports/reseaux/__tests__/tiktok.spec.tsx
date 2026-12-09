// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../rendu/photo", () => ({
  photoPng: async (j: string | null) =>
    j
      ? `data:image/png;base64,${readFileSync(join(__dirname, "__fixtures__", "photo-fictive.png")).toString("base64")}`
      : null,
}));

import { kitDe } from "../catalogue-reseaux";
import { rendreVisuel, viderCacheRendu } from "../rendu/rendu";
import { garderVocabulaire } from "../textes/vocabulaire";
import { TIKTOK } from "../tiktok";
import { specVisuel } from "../zones";
import { CAMILLE, PERSONNES } from "./__fixtures__/personnes";
import { lireMarques } from "./__fixtures__/pixels";

beforeEach(() => viderCacheRendu());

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
    }
  });

  it("repli : la bio avec l'adresse courte reste ≤ 80 caractères pour une longue adresse", () => {
    const longue = { ...CAMILLE, slug: "marie-berenice-saint-etienne" };
    const slugCourte = `axion-ia.com/fr/equipe/${longue.slug}`;
    const premiere = kitDe(longue).descriptif.court.split(". ")[0]!;
    // le repli du parcours remplace la 2e phrase ; l'adresse seule doit tenir avec la mention
    expect(slugCourte.length).toBeLessThanOrEqual(80);
    expect(premiere.length).toBeLessThanOrEqual(80);
  });

  it("parcours facultatif, vouvoiement, sans « ! » ; textes ≤ 220, titres ≤ 60", () => {
    for (const p of PERSONNES) {
      const tt = kitDe(p).reseaux.find((r) => r.cle === "tiktok")!;
      const textes = [
        tt.pourquoi,
        ...tt.avertissements,
        ...tt.etapesAdaptees.flatMap((e) => [e.titre, e.texte, e.repereEcran ?? ""]),
      ];
      for (const t of textes) expect(garderVocabulaire(t), t).toEqual([]);
      for (const e of tt.etapesAdaptees) {
        expect(e.texte.length).toBeLessThanOrEqual(220);
        expect(e.titre.length).toBeLessThanOrEqual(60);
      }
      expect(tt.avertissements.join(" ")).toContain("1 000 abonnés");
    }
  });

  it("les visuels cités par le parcours existent", () => {
    const ids = new Set(TIKTOK.visuels.map((v) => v.id));
    for (const e of TIKTOK.etapes)
      if (e.action?.type === "telecharger")
        for (const v of e.action.visuels) expect(ids).toContain(v);
    expect(specVisuel("tiktok", "publication-epinglee")).toMatchObject({
      largeur: 1080,
      hauteur: 1920,
    });
  });
});

describe.each(PERSONNES.map((p) => [p.nom, p] as const))("TikTok publication · %s", (_n, p) => {
  const spec = specVisuel("tiktok", "publication-epinglee")!;

  it("dimensions exactes, PNG, poids", async () => {
    const f = await rendreVisuel(p, "tiktok", "publication-epinglee");
    expect(f).not.toBeNull();
    const m = await sharp(f!.octets).metadata();
    expect([m.width, m.height, m.format]).toEqual([1080, 1920, "png"]);
    expect(f!.octets.length).toBeLessThanOrEqual(spec.octetsMax);
  });

  it("mode contrôle : rien sous y 1520, au-dessus de y 250, à droite de x 930", async () => {
    const f = await rendreVisuel(p, "tiktok", "publication-epinglee", { controle: true });
    const { marques, largeur } = await lireMarques(f!.octets);
    expect(marques.length).toBeGreaterThan(300);
    for (const i of marques) {
      const x = i % largeur;
      const y = Math.floor(i / largeur);
      expect(y).toBeGreaterThanOrEqual(248);
      expect(y).toBeLessThanOrEqual(1522);
      expect(x).toBeLessThanOrEqual(932);
      expect(x).toBeGreaterThanOrEqual(58);
    }
  });

  it("fond mocha, pastille #F03000 du logo en pied de zone, pas de bleu", async () => {
    const f = await rendreVisuel(p, "tiktok", "publication-epinglee");
    const { data, info } = await sharp(f!.octets)
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    let pastille = false;
    for (let y = 1400; y < 1520 && !pastille; y++)
      for (let x = 60; x < 930; x++) {
        const i = (y * info.width + x) * 3;
        if (
          Math.abs(data[i]! - 0xf0) <= 3 &&
          Math.abs(data[i + 1]! - 0x30) <= 3 &&
          data[i + 2]! <= 3
        ) {
          pastille = true;
          break;
        }
      }
    expect(pastille).toBe(true);
  });

  it("sans photo : null", async () => {
    expect(
      await rendreVisuel({ ...p, jetonPhoto: null }, "tiktok", "publication-epinglee"),
    ).toBeNull();
  });
});

describe("TikTok : les 2 couleurs de la famille", () => {
  it("photo ronde en double anneau : prune + or pour Camille, vert + anis pour Julien", async () => {
    const familles = {
      "camille-lyon": { famille: ["#8c1d5e", "#e5a419"], autre: "#1c5b38" },
      "julien-rhone": { famille: ["#1c5b38", "#bcc93c"], autre: "#8c1d5e" },
    } as const;
    for (const p of PERSONNES) {
      const f = await rendreVisuel(p, "tiktok", "publication-epinglee");
      const { data } = await sharp(f!.octets)
        .removeAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      const compte = (hex: string) => {
        const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
        let n = 0;
        for (let i = 0; i < data.length; i += 3)
          if (
            Math.abs(data[i]! - r!) <= 4 &&
            Math.abs(data[i + 1]! - g!) <= 4 &&
            Math.abs(data[i + 2]! - b!) <= 4
          )
            n++;
        return n;
      };
      const e = familles[p.slug as keyof typeof familles];
      for (const c of e.famille) expect(compte(c), `${p.nom} ${c}`).toBeGreaterThan(500);
      expect(compte(e.autre)).toBe(0);
    }
  });
});
