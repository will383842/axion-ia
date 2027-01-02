// @vitest-environment node
// L'assemblage des flyers à remplir, sur des fonds fabriqués : positions, boîtes, corps réduit, QR relu.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import fontkit from "@pdf-lib/fontkit";
import jsQR from "jsqr";
import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
import { getDocumentProxy } from "unpdf";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { choisirPoliceNom } from "../../police-nom/choisir";
import { assemblerFlyerA5 } from "../assemblage";
import {
  CLES_OFFRES,
  CLES_SITUATIONS,
  flyerA5,
  FLYERS_A5,
  type FlyerA5,
  type SortieFlyerA5,
} from "../modele";
import { fabriquerFondA5 } from "./fond-essai";

const MM = 72 / 25.4;
const SORTIES: SortieFlyerA5[] = ["bureau", "imprimeur"];
const modele = {
  nom: "Camille Martin",
  telephone: "06 00 00 00 00",
  urlQr: "https://exemple.test/c/abcdefghjk",
};
const a5 = flyerA5("tresorerie")!;
const depliant = flyerA5("depliant-offres")!;

// Cotes attendues, recopiées de la demande (mm depuis le coin de la page avec fond perdu).
const ATTENDU = {
  a5: [
    { nom: [11, 199.06, 10.5], tel: [11, 193.89, 21], qr: [120.5, 179.9, 19.87] },
    { nom: [11, 194.59, 9.5], tel: [11, 190.11, 17], qr: [121.56, 179.77, 18.81] },
  ],
  depliant: [{ nom: [109, 158.96, 11.5], tel: [109, 153.7, 18.4], qr: [162.57, 140.08, 25.96] }],
} as const;

/** Les textes d'une page : place en mm depuis le coin haut gauche de la page AVEC fond perdu. */
async function textes(pdf: Uint8Array, n: number, flyer: FlyerA5) {
  const page = await (await getDocumentProxy(new Uint8Array(pdf))).getPage(n);
  const contenu = await page.getTextContent();
  return contenu.items.flatMap((i) =>
    "str" in i && i.str.trim()
      ? [
          {
            texte: i.str,
            x: i.transform[4]! / MM,
            base: flyer.page.hauteur - i.transform[5]! / MM,
            corps: i.transform[0]! as number,
            l: i.width / MM,
          },
        ]
      : [],
  );
}

/** La page à 300 ppp ; poppler est installé en intégration continue. */
const poppler = spawnSync("pdftoppm", ["-v"]).error === undefined;
const PX = 300 / 25.4;

async function rendre(pdf: Uint8Array, n: number) {
  const dir = mkdtempSync(join(tmpdir(), "flyer-a5-"));
  try {
    writeFileSync(join(dir, "f.pdf"), pdf);
    const args = `-png -r 300 -f ${n} -l ${n} -singlefile`.split(" ");
    execFileSync("pdftoppm", [...args, join(dir, "f.pdf"), join(dir, "p")]);
    return await sharp(readFileSync(join(dir, "p.png")))
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Le QR de la page : son contenu, et le bord des modules (mm, page avec fond perdu). */
async function qrDeLaPage(pdf: Uint8Array, n: number, qr: readonly number[], rogne: number) {
  const { data, info } = await rendre(pdf, n);
  const [x, haut, cote] = qr as [number, number, number];
  // La carte blanche entière, comme un téléphone la voit.
  const debut = (v: number) => Math.round((v - 2.4 - rogne) * PX);
  const taille = Math.floor((cote + 4.8) * PX);
  const carte = new Uint8ClampedArray(taille * taille * 4);
  let [g, h, d, b] = [Infinity, Infinity, -1, -1];
  for (let j = 0; j < taille; j++) {
    for (let i = 0; i < taille; i++) {
      const s = ((debut(haut) + j) * info.width + debut(x) + i) * 4;
      carte.set(data.subarray(s, s + 4), (j * taille + i) * 4);
      if (data[s]! < 150) {
        g = Math.min(g, debut(x) + i);
        d = Math.max(d, debut(x) + i + 1);
        h = Math.min(h, debut(haut) + j);
        b = Math.max(b, debut(haut) + j + 1);
      }
    }
  }
  return {
    contenu: jsQR(carte, taille, taille)?.data,
    gauche: g / PX + rogne,
    haut: h / PX + rogne,
    droite: d / PX + rogne,
    bas: b / PX + rogne,
  };
}

describe("flyers à remplir : la liste", () => {
  it("18 clés : 10 offres, 8 situations ; un seul dépliant", () => {
    expect(CLES_OFFRES).toHaveLength(10);
    expect(CLES_SITUATIONS).toHaveLength(8);
    expect(new Set(FLYERS_A5.map((f) => f.cle)).size).toBe(18);
    expect(FLYERS_A5.filter((f) => f.format === "depliant").map((f) => f.cle)).toEqual([
      "depliant-offres",
    ]);
    expect(a5.page).toEqual({ largeur: 154, hauteur: 216 });
    expect(depliant.page).toEqual({ largeur: 303, hauteur: 216 });
    expect(flyerA5("inconnu")).toBeNull();
  });
});

describe.each([
  ["A5", a5],
  ["dépliant", depliant],
] as const)("flyers à remplir : %s", (_n, flyer) => {
  it.each(SORTIES)("%s : boîtes, nom et téléphone à 0,1 mm sur chaque face", async (sortie) => {
    const pdf = await assemblerFlyerA5(flyer, await fabriquerFondA5(flyer), modele, sortie);
    const pages = (await PDFDocument.load(pdf)).getPages();
    expect(pages).toHaveLength(2);
    const { largeur, hauteur } = flyer.page;
    for (const p of pages) {
      const media = p.getMediaBox();
      const coupe = p.getTrimBox();
      expect(coupe.x / MM).toBeCloseTo(3, 2);
      expect(coupe.width / MM).toBeCloseTo(largeur - 6, 2);
      expect(coupe.height / MM).toBeCloseTo(hauteur - 6, 2);
      expect(p.getCropBox()).toEqual(media);
      expect(p.getBleedBox()).toEqual(media);
      if (sortie === "bureau") expect(media).toEqual(coupe);
      else {
        expect(media.x).toBe(0);
        expect(media.width / MM).toBeCloseTo(largeur, 2);
        expect(media.height / MM).toBeCloseTo(hauteur, 2);
      }
    }
    for (const [i, face] of ATTENDU[flyer.format].entries()) {
      const t = await textes(pdf, i + 1, flyer);
      for (const [contenu, [x, base, corps]] of [
        [modele.nom, face.nom],
        [modele.telephone, face.tel],
      ] as const) {
        const item = t.find((v) => v.texte === contenu)!;
        expect(Math.abs(item.x - x), `${contenu} x`).toBeLessThan(0.1);
        expect(Math.abs(item.base - base), `${contenu} base`).toBeLessThan(0.1);
        expect(item.corps).toBeCloseTo(corps, 2);
      }
    }
    if (flyer.format === "depliant") {
      expect((await textes(pdf, 2, flyer)).map((v) => v.texte)).toEqual(["fond 2"]);
    }
  });

  it.skipIf(!poppler).each(SORTIES)(
    "%s : QR relu à 300 ppp, côté des modules, à 0,1 mm",
    async (sortie) => {
      const pdf = await assemblerFlyerA5(flyer, await fabriquerFondA5(flyer), modele, sortie);
      const rogne = sortie === "bureau" ? 3 : 0;
      for (const [i, face] of ATTENDU[flyer.format].entries()) {
        const vu = await qrDeLaPage(pdf, i + 1, face.qr, rogne);
        const [x, haut, cote] = face.qr;
        expect(vu.contenu).toBe(modele.urlQr);
        for (const [mesure, attendu] of [
          [vu.gauche, x],
          [vu.haut, haut],
          [vu.droite, x + cote],
          [vu.bas, haut + cote],
        ] as const) {
          expect(Math.abs(mesure - attendu)).toBeLessThan(0.1);
        }
      }
    },
    60_000,
  );
});

describe("flyers à remplir : noms et fonds difficiles", () => {
  const faire = async (nom: string, flyer: FlyerA5 = a5) =>
    assemblerFlyerA5(flyer, await fabriquerFondA5(flyer), { ...modele, nom }, "imprimeur");

  it("nom très long : une seule ligne, corps réduit à la largeur maximale", async () => {
    const long = "Marie-Alexandrine de la Rochemartin-Duprétoile Vandenberghe-Castellane";
    for (const [flyer, largeurs] of [
      [a5, [105.01, 106.07]],
      [depliant, [49.08]],
    ] as const) {
      const pdf = await faire(long, flyer);
      for (const [i, largeur] of largeurs.entries()) {
        const nom = (await textes(pdf, i + 1, flyer)).find((v) => v.texte === long)!;
        expect(nom.corps).toBeLessThan(ATTENDU[flyer.format][i]!.nom[2]);
        expect(nom.l).toBeLessThanOrEqual(largeur + 0.1);
        expect(Math.abs(nom.base - ATTENDU[flyer.format][i]!.nom[1])).toBeLessThan(0.1);
      }
    }
  });

  it("nom étranger : écrit avec ses signes ; écriture non couverte : aucun nom faux", async () => {
    const t = await textes(await faire("Łukasz Şahin-Nguyễn"), 1, a5);
    expect(t.map((v) => v.texte)).toContain("Łukasz Şahin-Nguyễn");
    const muet = vi.spyOn(console, "warn").mockImplementation(() => {});
    const autre = await textes(await faire("王小明"), 1, a5);
    muet.mockRestore();
    expect(autre.map((v) => v.texte).sort()).toEqual([modele.telephone, "fond 1"].sort());
  });

  it.each([
    ["1 page", { pages: 1 }],
    ["3 pages", { pages: 3 }],
    ["hors format", { largeur: 148 }],
  ])("fond à %s : refusé", async (_n, options) => {
    const fond = await fabriquerFondA5(a5, options);
    await expect(assemblerFlyerA5(a5, fond, modele, "bureau")).rejects.toThrow(/flyer/);
  });
});

// Dossier SANS téléphone : le nom prend sa place (zone, ligne de base, largeur, 800) ; rien dans la zone du nom.
describe.each([
  ["A5", a5],
  ["dépliant", depliant],
] as const)("flyers à remplir sans téléphone : %s", (_n, flyer) => {
  const sans = async (nom: string, sortie: SortieFlyerA5 = "imprimeur") =>
    assemblerFlyerA5(
      flyer,
      await fabriquerFondA5(flyer),
      { ...modele, telephone: "", nom },
      sortie,
    );

  /** Largeur en mm d'un texte en Manrope 800 : ce qui distingue sa graisse de celle du nom (700). */
  const largeur800 = async (texte: string, corps: number) => {
    // La police 800 retenue pour ce texte : celle du dépôt, ou la complète (nom étranger).
    const police = fontkit.create((await choisirPoliceNom(texte, 800)).police) as unknown as {
      unitsPerEm: number;
      layout: (t: string) => { glyphs: { advanceWidth: number }[] };
    };
    // Sans crénage : le PDF avance d'un signe à l'autre.
    const avance = police.layout(texte).glyphs.reduce((s, g) => s + g.advanceWidth, 0);
    return (avance * corps) / police.unitsPerEm / MM;
  };

  /** Chaque face écrite porte le nom, seul, à la place du téléphone. */
  async function verifier(pdf: Uint8Array, nom: string) {
    for (const [i, face] of ATTENDU[flyer.format].entries()) {
      const t = await textes(pdf, i + 1, flyer);
      expect(t.map((v) => v.texte).sort()).toEqual([`fond ${i + 1}`, nom].sort());
      const item = t.find((v) => v.texte === nom)!;
      const [x, base, corps] = face.tel;
      expect(Math.abs(item.x - x)).toBeLessThan(0.1);
      expect(Math.abs(item.base - base)).toBeLessThan(0.1);
      const zone = flyer.faces[i]!.telephone.largeur;
      expect(item.l).toBeLessThanOrEqual(zone + 0.1);
      expect(item.corps).toBeLessThanOrEqual(corps + 0.01);
      expect(item.l).toBeCloseTo(await largeur800(nom, item.corps), 1);
    }
    if (flyer.format === "depliant") {
      expect((await textes(pdf, 2, flyer)).map((v) => v.texte)).toEqual(["fond 2"]);
    }
  }

  it.each(SORTIES)("%s : le nom dans la zone du téléphone, au même corps", async (sortie) => {
    const pdf = await sans("Léa Roy", sortie);
    await verifier(pdf, "Léa Roy");
    const t = await textes(pdf, 1, flyer);
    expect(t.find((v) => v.texte === "Léa Roy")!.corps).toBeCloseTo(
      ATTENDU[flyer.format][0]!.tel[2],
      2,
    );
  });

  it("nom très long : une seule ligne, corps réduit à la largeur du téléphone", async () => {
    const long = "Marie-Alexandrine de la Rochemartin-Duprétoile Vandenberghe-Castellane";
    const pdf = await sans(long);
    await verifier(pdf, long);
    for (const [i, face] of ATTENDU[flyer.format].entries()) {
      const item = (await textes(pdf, i + 1, flyer)).find((v) => v.texte === long)!;
      expect(item.corps).toBeLessThan(face.tel[2]);
    }
  });

  it("nom étranger : écrit avec ses signes", async () => {
    await verifier(await sans("Łukasz Şahin-Nguyễn"), "Łukasz Şahin-Nguyễn");
  });

  it.each([["王小明"], [""]])("ni téléphone ni nom écrivable (« %s ») : refusé", async (nom) => {
    const muet = vi.spyOn(console, "warn").mockImplementation(() => {});
    await expect(sans(nom)).rejects.toThrow(/flyer/);
    muet.mockRestore();
  });

  it.skipIf(!poppler).each(SORTIES)(
    "%s : le QR ne change pas",
    async (sortie) => {
      const pdf = await sans("Camille Martin", sortie);
      const rogne = sortie === "bureau" ? 3 : 0;
      for (const [i, face] of ATTENDU[flyer.format].entries()) {
        const vu = await qrDeLaPage(pdf, i + 1, face.qr, rogne);
        const [x, haut, cote] = face.qr;
        expect(vu.contenu).toBe(modele.urlQr);
        expect(Math.abs(vu.gauche - x)).toBeLessThan(0.1);
        expect(Math.abs(vu.haut - haut)).toBeLessThan(0.1);
        expect(Math.abs(vu.droite - x - cote)).toBeLessThan(0.1);
        expect(Math.abs(vu.bas - haut - cote)).toBeLessThan(0.1);
      }
    },
    60_000,
  );
});
