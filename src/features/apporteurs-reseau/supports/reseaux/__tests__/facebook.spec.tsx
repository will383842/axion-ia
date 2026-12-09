// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("../rendu/photo", () => ({
  photoPng: async (j: string | null) =>
    j
      ? `data:image/png;base64,${readFileSync(join(__dirname, "__fixtures__", "photo-fictive.png")).toString("base64")}`
      : null,
}));

import { FACEBOOK } from "../facebook";
import { kitDe } from "../catalogue-reseaux";
import { rendreVisuel, viderCacheRendu } from "../rendu/rendu";
import { garderVocabulaire } from "../textes/vocabulaire";
import { specVisuel } from "../zones";
import { CAMILLE, JULIEN, PERSONNES } from "./__fixtures__/personnes";

const ordi = specVisuel("facebook", "banniere-ordinateur")!;
const tel = specVisuel("facebook", "banniere-telephone")!;

describe("Facebook : fiche", () => {
  it("dimensions officielles : 1640 × 624 (ordinateur) et 1640 × 924 (téléphone)", () => {
    expect([ordi.largeur, ordi.hauteur]).toEqual([1640, 624]);
    expect([tel.largeur, tel.hauteur]).toEqual([1640, 924]);
    expect(ordi.zoneUtile).toEqual({ x: 430, y: 72, l: 900, h: 480 });
    expect(tel.zoneUtile).toEqual({ x: 430, y: 190, l: 910, h: 360 });
  });

  it("zones de sécurité : texte hors photo de profil, visible sur les deux appareils", () => {
    // ordinateur : visible aussi sur téléphone (x 265 → 1374) ; à droite de la photo (x ≥ 420)
    expect(ordi.zoneUtile.x).toBeGreaterThanOrEqual(420);
    expect(ordi.zoneUtile.x + ordi.zoneUtile.l).toBeLessThanOrEqual(1374);
    // téléphone : visible aussi dans la bande ordinateur (y 150 → 774, photo jusqu'à y 560)
    expect(tel.zoneUtile.y).toBeGreaterThanOrEqual(150);
    expect(tel.zoneUtile.y + tel.zoneUtile.h).toBeLessThanOrEqual(560);
    expect(ordi.repere).toBe("aucun");
    expect(tel.repere).toBe("aucun");
  });

  it("visuels : photo de profil commune + 2 bannières, ordre du parcours", () => {
    expect(FACEBOOK.visuels.map((v) => v.id)).toEqual([
      "photo-profil-logo",
      "photo-profil-texte",
      "banniere-ordinateur",
      "banniere-telephone",
    ]);
    expect(FACEBOOK.etapes).toHaveLength(5);
    expect(FACEBOOK.champs[0]).toMatchObject({ longueur: "court", max: 101, lienPermis: false });
    expect(FACEBOOK.champLien).toBe("Liens");
  });

  it("parcours : chaque visuel téléchargé existe, les étapes sont courtes et sans obligation", () => {
    const ids = new Set(FACEBOOK.visuels.map((v) => v.id));
    for (const e of FACEBOOK.etapes) {
      expect(e.titre.length).toBeLessThanOrEqual(60);
      expect(e.texte.length).toBeLessThanOrEqual(220);
      if (e.action?.type === "telecharger")
        for (const v of e.action.visuels) expect(ids.has(v)).toBe(true);
    }
    expect(FACEBOOK.etapes.map((e) => e.numero)).toEqual([1, 2, 3, 4, 5]);
  });

  it("vocabulaire : « Axion-IA.com » complet, aucun mot interdit, aucun « ! »", () => {
    const textes = [
      FACEBOOK.pourquoi,
      FACEBOOK.dureeEstimee,
      ...FACEBOOK.avertissements,
      ...FACEBOOK.etapes.flatMap((e) => [e.titre, e.texte, e.repereEcran ?? ""]),
    ];
    for (const t of textes) expect(garderVocabulaire(t), t).toEqual([]);
  });

  it("le lien de SA page figure dans le parcours et le descriptif de chaque personne", () => {
    for (const p of PERSONNES) {
      const k = kitDe(p);
      const fb = k.reseaux.find((r) => r.cle === "facebook")!;
      expect(fb.etapesAdaptees.some((e) => e.texte.includes(p.url))).toBe(true);
      expect(k.descriptif.long).toContain(p.url);
      expect(k.descriptif.court.length).toBeLessThanOrEqual(101);
      expect(k.descriptif.court).not.toMatch(/https?:|www\./);
    }
  });
});

describe("Facebook : rendu", () => {
  beforeEach(() => viderCacheRendu());

  it.each(PERSONNES.flatMap((p) => [ordi, tel].map((s) => [p.nom, s.id, s, p] as const)))(
    "%s · %s : PNG aux dimensions officielles",
    async (_n, id, s, p) => {
      const f = await rendreVisuel(p, "facebook", id);
      expect(f).not.toBeNull();
      const meta = await sharp(f!.octets).metadata();
      expect([meta.width, meta.height, meta.format]).toEqual([s.largeur, s.hauteur, "png"]);
      expect(f!.octets.length).toBeLessThanOrEqual(s.octetsMax);
      expect(f!.nomFichier).toBe(`axion-ia-com-facebook-${id}-${p.nom.toLowerCase()}.png`);
    },
  );

  // Mode contrôle : aucun pixel non blanc hors de la zone utile (donc hors photo de profil, visible partout).
  it.each([ordi, tel].map((s) => [s.id, s] as const))(
    "mode contrôle %s : tout le texte est dans la zone utile",
    async (_n, s) => {
      for (const p of PERSONNES) {
        const f = await rendreVisuel(p, "facebook", s.id, { controle: true });
        const { data, info } = await sharp(f!.octets)
          .removeAlpha()
          .raw()
          .toBuffer({ resolveWithObject: true });
        const z = s.zoneUtile;
        let marques = 0;
        for (let y = 0; y < info.height; y++)
          for (let x = 0; x < info.width; x++) {
            const i = (y * info.width + x) * 3;
            if (data[i]! < 250 || data[i + 1]! < 250 || data[i + 2]! < 250) {
              marques++;
              expect(
                x >= z.x - 2 && x <= z.x + z.l + 2 && y >= z.y - 2 && y <= z.y + z.h + 2,
                `pixel ${x},${y}`,
              ).toBe(true);
            }
          }
        expect(marques).toBeGreaterThan(500);
      }
    },
  );

  it("palette : les 2 couleurs de la famille (prune + or / vert + anis), fond teinté, aucun bleu", async () => {
    const familles = {
      [CAMILLE.slug]: { famille: ["#8c1d5e", "#e5a419"], fond: "#fff3e6", autre: "#1c5b38" },
      [JULIEN.slug]: { famille: ["#1c5b38", "#bcc93c"], fond: "#f7f9ee", autre: "#8c1d5e" },
    } as const;
    for (const p of [CAMILLE, JULIEN]) {
      for (const id of ["banniere-ordinateur", "banniere-telephone"]) {
        const f = await rendreVisuel(p, "facebook", id);
        const { data, info } = await sharp(f!.octets)
          .removeAlpha()
          .raw()
          .toBuffer({ resolveWithObject: true });
        const px = (x: number, y: number) =>
          [0, 1, 2].map((k) => data[(y * info.width + x) * 3 + k]!);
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
        const e = familles[p.slug]!;
        for (const c of e.famille) expect(compte(c), `${p.nom} ${id} ${c}`).toBeGreaterThan(500);
        expect(compte(e.autre)).toBe(0);
        // fond teinté de la famille (crème abricot pour elle, crème de lin pour lui) dans le coin haut gauche
        const fond = [1, 3, 5].map((i) => parseInt(e.fond.slice(i, i + 2), 16));
        const [r, g, b] = px(8, 8);
        expect(Math.max(...[r!, g!, b!].map((v, k) => Math.abs(v - fond[k]!)))).toBeLessThanOrEqual(
          3,
        );
      }
    }
    for (const p of [CAMILLE, JULIEN]) {
      const f = await rendreVisuel(p, "facebook", "banniere-ordinateur");
      const { data, info } = await sharp(f!.octets)
        .removeAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      const px = (x: number, y: number) =>
        [0, 1, 2].map((k) => data[(y * info.width + x) * 3 + k]!);
      // aucun pixel bleu (teinte 170° à 260°) sur un échantillon
      for (let y = 0; y < info.height; y += 7)
        for (let x = 0; x < info.width; x += 7) {
          const [R, G, B] = px(x, y);
          const max = Math.max(R!, G!, B!),
            min = Math.min(R!, G!, B!);
          if (max - min < 40) continue;
          let h = 0;
          if (max === R) h = (60 * ((G! - B!) / (max - min)) + 360) % 360;
          else if (max === G) h = 60 * ((B! - R!) / (max - min)) + 120;
          else h = 60 * ((R! - G!) / (max - min)) + 240;
          expect(h >= 170 && h <= 260, `bleu en ${x},${y}`).toBe(false);
        }
    }
  });
});
