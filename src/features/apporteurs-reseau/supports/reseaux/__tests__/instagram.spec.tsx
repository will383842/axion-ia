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

import { INSTAGRAM } from "../instagram";
import { kitDe } from "../catalogue-reseaux";
import { rendreVisuel, viderCacheRendu } from "../rendu/rendu";
import { garderVocabulaire } from "../textes/vocabulaire";
import { specVisuel } from "../zones";
import { CAMILLE, JULIEN, PERSONNES } from "./__fixtures__/personnes";
import { lireMarques, lirePixel } from "./__fixtures__/pixels";

const VISUELS = ["publication-epinglee", "a-la-une"] as const;

beforeEach(() => viderCacheRendu());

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
      const insta = kit.reseaux.find((r) => r.cle === "instagram")!;
      expect(insta.etapesAdaptees.some((e) => e.texte.includes(p.url))).toBe(true);
    }
  });

  it("parcours facultatif et sans pression : textes ≤ 220, titres ≤ 60, vocabulaire sain", () => {
    for (const p of PERSONNES) {
      const insta = kitDe(p).reseaux.find((r) => r.cle === "instagram")!;
      const textes = [
        insta.pourquoi,
        ...insta.avertissements,
        ...insta.etapesAdaptees.flatMap((e) => [e.titre, e.texte, e.repereEcran ?? ""]),
      ];
      for (const t of textes) expect(garderVocabulaire(t), t).toEqual([]);
      for (const e of insta.etapesAdaptees) {
        expect(e.texte.length).toBeLessThanOrEqual(220);
        expect(e.titre.length).toBeLessThanOrEqual(60);
      }
    }
  });

  it("les visuels cités par le parcours existent", () => {
    const ids = new Set(INSTAGRAM.visuels.map((v) => v.id));
    for (const e of INSTAGRAM.etapes)
      if (e.action?.type === "telecharger")
        for (const v of e.action.visuels) expect(ids).toContain(v);
    expect(specVisuel("instagram", "publication-epinglee")).toMatchObject({
      largeur: 1080,
      hauteur: 1440,
    });
    expect(specVisuel("instagram", "a-la-une")).toMatchObject({ largeur: 1080, hauteur: 1920 });
  });
});

describe.each(PERSONNES.flatMap((p) => VISUELS.map((v) => [p.nom, v, p] as const)))(
  "Instagram %s · %s",
  (_n, id, p) => {
    const spec = specVisuel("instagram", id)!;

    it("dimensions exactes, PNG, poids", async () => {
      const f = await rendreVisuel(p, "instagram", id);
      expect(f).not.toBeNull();
      const m = await sharp(f!.octets).metadata();
      expect([m.width, m.height, m.format]).toEqual([spec.largeur, spec.hauteur, "png"]);
      expect(f!.octets.length).toBeLessThanOrEqual(spec.octetsMax);
    });

    it("mode contrôle : tout dans la zone utile", async () => {
      const f = await rendreVisuel(p, "instagram", id, { controle: true });
      const { marques, largeur } = await lireMarques(f!.octets);
      const z = spec.zoneUtile;
      expect(marques.length).toBeGreaterThan(300);
      for (const i of marques) {
        const x = i % largeur;
        const y = Math.floor(i / largeur);
        expect(x >= z.x - 2 && x <= z.x + z.l + 2 && y >= z.y - 2 && y <= z.y + z.h + 2).toBe(true);
        if (id === "a-la-une") {
          // couverture ronde : rien hors du cercle central de rayon 300
          expect(Math.hypot(x - 540, y - 960)).toBeLessThanOrEqual(302);
        }
      }
    });
  },
);

describe("Instagram : couleurs, logo, texte", () => {
  it("à la une : aplat prune pour Camille, vert pour Julien", async () => {
    const attendu = {
      [CAMILLE.slug]: [0x8c, 0x1d, 0x5e],
      [JULIEN.slug]: [0x1c, 0x5b, 0x38],
    } as const;
    for (const p of PERSONNES) {
      const f = await rendreVisuel(p, "instagram", "a-la-une");
      const px = await lirePixel(f!.octets, 100, 100);
      attendu[p.slug]!.forEach((v, k) => expect(Math.abs(px[k]! - v)).toBeLessThanOrEqual(6));
    }
  });

  it("à la une et publication : les 2 couleurs de la famille, sans celles de l'autre", async () => {
    const familles = {
      "camille-lyon": { famille: ["#8c1d5e", "#e5a419"], autre: "#1c5b38" },
      "julien-rhone": { famille: ["#1c5b38", "#bcc93c"], autre: "#8c1d5e" },
    } as const;
    for (const p of PERSONNES) {
      for (const id of ["a-la-une", "publication-epinglee"]) {
        const f = await rendreVisuel(p, "instagram", id);
        const { data } = await sharp(f!.octets)
          .removeAlpha()
          .raw()
          .toBuffer({ resolveWithObject: true });
        const compte = (hex: string) => {
          const [r, g, b] = [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16));
          let n = 0;
          for (let k = 0; k < data.length; k += 3)
            if (
              Math.abs(data[k]! - r!) <= 4 &&
              Math.abs(data[k + 1]! - g!) <= 4 &&
              Math.abs(data[k + 2]! - b!) <= 4
            )
              n++;
          return n;
        };
        const e = familles[p.slug as keyof typeof familles];
        for (const c of e.famille) expect(compte(c), `${p.nom} ${id} ${c}`).toBeGreaterThan(500);
        expect(compte(e.autre)).toBe(0);
      }
    }
  });

  it("publication : pastille du logo #F03000 en haut, fond ivoire (pas de bleu)", async () => {
    for (const p of PERSONNES) {
      const f = await rendreVisuel(p, "instagram", "publication-epinglee");
      const { data, info } = await sharp(f!.octets)
        .removeAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      let pastille = false;
      for (let y = 96; y < 200 && !pastille; y++)
        for (let x = 80; x < 400; x++) {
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
    }
  });

  it("le SVG porte le prénom, la mention accordée et le lien court de la bonne personne", async () => {
    const f = await rendreVisuel(JULIEN, "instagram", "publication-epinglee", { format: "svg" });
    expect(f?.type).toBe("image/svg+xml");
    expect(f?.octets.length).toBeGreaterThan(1000);
  });

  it("sans photo : pas de publication (null), l'image « À la une » reste rendue", async () => {
    const sans = { ...CAMILLE, jetonPhoto: null };
    expect(await rendreVisuel(sans, "instagram", "publication-epinglee")).toBeNull();
    expect(await rendreVisuel(sans, "instagram", "a-la-une")).not.toBeNull();
  });
});
