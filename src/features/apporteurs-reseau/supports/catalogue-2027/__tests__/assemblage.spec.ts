// @vitest-environment node
// L'assemblage du catalogue : seule la page 16 change, les champs sont à leur place, le QR se relit.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import jsQR from "jsqr";
import fontkit from "@pdf-lib/fontkit";
import {
  decodePDFRawStream,
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFRawStream,
  type PDFPage,
} from "pdf-lib";
import QRCode from "qrcode";
import sharp from "sharp";
import { extractText, getDocumentProxy } from "unpdf";
import { beforeAll, describe, expect, it } from "vitest";

import { assemblerCatalogue } from "../assemblage";
import { PAGES_CATALOGUE } from "../modele";
import { fabriquerFond } from "./fond-essai";

const MM = 72 / 25.4;
const URL_QR = "https://exemple.test/c/abcdefghjk";
const modele = { nom: "Camille Martin", telephone: "06 00 00 00 00", urlQr: URL_QR };
/** 69 signes inventés : plus larges que les 108,01 mm à 14 points. */
const NOM_LONG = "Marie-Alexandrine Wilhelmine de la Rochemartin-Duprembert-Montchanoir";

let fond: Buffer;
let sortie: Uint8Array;
beforeAll(async () => {
  fond = await fabriquerFond();
  sortie = await assemblerCatalogue(fond, modele, "bureau");
}, 60_000);

/** Les octets des flux d'une page (contenu et images), tels qu'ils sont dans le fichier. */
function flux(page: PDFPage): string[] {
  const ctx = page.doc.context;
  const brut = (o: unknown): string => {
    const v = ctx.lookup(o as never);
    return v instanceof PDFRawStream ? Buffer.from(v.contents).toString("base64") : String(v);
  };
  const contenus = page.node.Contents();
  const liste = contenus instanceof PDFArray ? contenus.asArray() : [contenus];
  const images = page.node.Resources()?.lookupMaybe(PDFName.of("XObject"), PDFDict);
  return [...liste.map(brut), ...(images?.values() ?? []).map(brut)];
}

/** Les textes d'une page et leur place (points, origine en bas à gauche). */
async function textes(pdf: Uint8Array, n: number) {
  const doc = await getDocumentProxy(new Uint8Array(pdf));
  const contenu = await (await doc.getPage(n)).getTextContent();
  return contenu.items.flatMap((i) =>
    "str" in i && i.str.trim()
      ? [
          {
            texte: i.str,
            x: i.transform[4]!,
            y: i.transform[5]!,
            corps: i.transform[0]!,
            l: i.width,
          },
        ]
      : [],
  );
}

/** Une page rendue en image : les pixels, et leur taille en millimètres. */
async function rendre(pdf: Uint8Array, dpi: number) {
  const dir = mkdtempSync(join(tmpdir(), "catalogue-"));
  try {
    writeFileSync(join(dir, "f.pdf"), pdf);
    execFileSync("pdftoppm", [
      ...`-png -r ${dpi} -f 16 -l 16 -singlefile`.split(" "),
      join(dir, "f.pdf"),
      join(dir, "p"),
    ]);
    const { data, info } = await sharp(readFileSync(join(dir, "p.png")))
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    return { data, width: info.width, height: info.height, mm: 25.4 / dpi };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const poppler = spawnSync("pdftoppm", ["-v"]).error === undefined;

async function qrRelu(pdf: Uint8Array): Promise<string | undefined> {
  const { data, width, height } = await rendre(pdf, 150);
  return jsQR(new Uint8ClampedArray(data), width, height)?.data;
}

/** Les bords (mm) des pixels à l'encre du QR (#2a2520), et des pixels blancs. */
async function bords(pdf: Uint8Array) {
  const { data, width, height, mm } = await rendre(pdf, 600);
  const boite = () => ({ g: Infinity, h: Infinity, d: 0, b: 0 });
  const encre = boite();
  const blanc = boite();
  // Fenêtre autour de la carte : le bord de la page rendue peut laisser un liseré blanc.
  for (let y = Math.round(80 / mm); y < Math.min(height, 200 / mm); y++) {
    for (let x = Math.round(5 / mm); x < Math.min(width, 90 / mm); x++) {
      const i = (y * width + x) * 4;
      const [r, v, b] = [data[i]!, data[i + 1]!, data[i + 2]!];
      const cible =
        r === 0x2a && v === 0x25 && b === 0x20
          ? encre
          : r === 255 && v === 255 && b === 255
            ? blanc
            : null;
      if (!cible) continue;
      cible.g = Math.min(cible.g, x * mm);
      cible.h = Math.min(cible.h, y * mm);
      cible.d = Math.max(cible.d, (x + 1) * mm);
      cible.b = Math.max(cible.b, (y + 1) * mm);
    }
  }
  return { encre, blanc };
}

/**
 * La graisse de chaque police intégrée, lue dans son fichier : le nom interne du Manrope 800 du dépôt
 * (« ExtraLight ») ne la dit pas.
 */
async function graisses(pdf: Uint8Array): Promise<number[]> {
  const doc = await PDFDocument.load(pdf);
  return doc.context.enumerateIndirectObjects().flatMap(([, o]) => {
    const ref = o instanceof PDFDict ? o.get(PDFName.of("FontFile2")) : undefined;
    if (!ref) return [];
    const octets = decodePDFRawStream(doc.context.lookup(ref) as PDFRawStream).decode();
    const os2: unknown = fontkit.create(Buffer.from(octets))["OS/2"];
    return [(os2 as { usWeightClass: number }).usWeightClass];
  });
}

describe("catalogue 2027 : assemblage", () => {
  it("le nombre de pages attendu est 16", () => {
    expect(PAGES_CATALOGUE).toBe(16);
  });

  it("rend 16 pages ; les pages 1 à 15 sont inchangées", async () => {
    const avant = (await PDFDocument.load(fond)).getPages();
    const apres = (await PDFDocument.load(sortie)).getPages();
    expect(apres).toHaveLength(16);
    for (let i = 0; i < 15; i++) {
      expect(flux(apres[i]!), `page ${i + 1}`).toEqual(flux(avant[i]!));
      expect(apres[i]!.getMediaBox()).toEqual(avant[i]!.getMediaBox());
    }
    expect(flux(apres[15]!).length).toBeGreaterThan(flux(avant[15]!).length);
  });

  it.each([
    ["bureau", false, 210, 297, 0],
    ["imprimeur", true, 216, 303, 3],
  ] as const)(
    "%s : nom et téléphone posés sur leur ligne de base, à 0,1 mm près",
    async (cible, imprimeur, _l, hauteur, d) => {
      const pdf = await assemblerCatalogue(await fabriquerFond({ imprimeur }), modele, cible);
      const t = await textes(pdf, 16);
      expect(t.map((i) => i.texte)).toEqual([modele.nom, modele.telephone]);
      for (const [i, base, corps] of [
        [t[0]!, 155.41, 14],
        [t[1]!, 165.91, 27],
      ] as const) {
        expect(Math.abs(i.x / MM - (85.99 + d))).toBeLessThan(0.1);
        expect(Math.abs(hauteur - i.y / MM - (base + d))).toBeLessThan(0.1);
        expect(i.corps).toBeCloseTo(corps, 1);
      }
    },
    60_000,
  );

  it("nom en graisse 700, téléphone en 800, seulement en page 16", async () => {
    expect((await graisses(sortie)).sort()).toEqual([700, 800]);
    const { text } = await extractText(await getDocumentProxy(new Uint8Array(sortie)), {
      mergePages: false,
    });
    expect(text.slice(0, 15).join(" ")).not.toContain("Camille");
  });

  it("nom très long : une seule ligne, corps réduit, jamais coupé", async () => {
    const pdf = await assemblerCatalogue(fond, { ...modele, nom: NOM_LONG }, "bureau");
    const t = await textes(pdf, 16);
    const nom = t.find((i) => i.texte === NOM_LONG)!;
    expect(nom).toBeDefined();
    expect(nom.corps).toBeLessThan(14);
    expect(nom.l).toBeLessThanOrEqual(108.01 * MM + 0.5);
    expect(Math.abs(297 - nom.y / MM - 155.41)).toBeLessThan(0.1);
  });

  it.each([
    // Saisi avec un accent décomposé (« e » puis U+0301) : il sort composé.
    ["Łukasz Żółć-Şahin Jose\u0301", "Łukasz Żółć-Şahin José"],
    ["Ștefan Đặng Ũrĩ", "Ștefan Đặng Ũrĩ"],
    ["Анна Ελένη Martin", "Анна Ελένη Martin"],
    ["Camille Martin \u{1F600}", "Camille Martin"],
  ])("« %s » : toutes les lettres sont dessinées", async (saisi, attendu) => {
    const pdf = await assemblerCatalogue(fond, { ...modele, nom: saisi }, "bureau");
    expect((await textes(pdf, 16)).map((i) => i.texte)).toEqual([attendu, modele.telephone]);
  });

  it("écriture que la police ne sait pas dessiner : aucun carré, le nom n'est pas écrit", async () => {
    const pdf = await assemblerCatalogue(fond, { ...modele, nom: "王小明" }, "bureau");
    expect((await textes(pdf, 16)).map((i) => i.texte)).toEqual([modele.telephone]);
  });

  it("sans téléphone : le nom seul, aucune trace du numéro ni de sa police", async () => {
    const pdf = await assemblerCatalogue(fond, { ...modele, telephone: null }, "bureau");
    expect((await textes(pdf, 16)).map((i) => i.texte)).toEqual(["Camille Martin"]);
    expect(await graisses(pdf)).toEqual([700]);
  });

  it("aucun lien ajouté", async () => {
    const doc = await PDFDocument.load(sortie);
    for (const page of doc.getPages()) expect(page.node.Annots()?.size() ?? 0).toBe(0);
    const objets = doc.context.enumerateIndirectObjects().map(([, o]) => String(o));
    expect(objets.join(" ")).not.toMatch(/\/(URI|Link)\b/);
  });

  it.skipIf(!poppler).each([
    ["bureau", false, 0],
    ["imprimeur", true, 3],
  ] as const)(
    "%s : QR de 52 mm à sa place (0,1 mm), relu, sans blanc hors de la carte",
    async (cible, imprimeur, d) => {
      const pdf = await assemblerCatalogue(await fabriquerFond({ imprimeur }), modele, cible);
      // Un module de marge dans le carré de 52 mm, comme sur les flyers.
      const u = 52 / (QRCode.create(URL_QR, { errorCorrectionLevel: "M" }).modules.size + 2);
      const { encre, blanc } = await bords(pdf);
      expect(Math.abs(encre.g - (19 + d + u))).toBeLessThan(0.1);
      expect(Math.abs(encre.h - (112.41 + d + u))).toBeLessThan(0.1);
      expect(Math.abs(encre.d - (71 + d - u))).toBeLessThan(0.1);
      // Les lignes du bas débordent d'un cheveu (2 % d'un module).
      expect(Math.abs(encre.b - (164.41 + d - u))).toBeLessThan(0.15);
      // La carte blanche du fond : 58 mm, rien de blanc au-delà.
      expect(Math.abs(blanc.g - (16 + d))).toBeLessThan(0.1);
      expect(Math.abs(blanc.h - (109.41 + d))).toBeLessThan(0.1);
      expect(Math.abs(blanc.d - (74 + d))).toBeLessThan(0.1);
      expect(Math.abs(blanc.b - (167.41 + d))).toBeLessThan(0.1);
      expect(await qrRelu(pdf)).toBe(URL_QR);
    },
    60_000,
  );

  it.each([15, 48])("refuse un fond de %i pages", async (pages) => {
    await expect(
      assemblerCatalogue(await fabriquerFond({ pages }), modele, "bureau"),
    ).rejects.toThrow(`${pages} pages au lieu de 16`);
  });

  it("mesure : un fond d'environ 7 Mo (temps et mémoire affichés)", async () => {
    const lourd = await fabriquerFond({ poidsOctets: 7 * 1_048_576 });
    const avant = process.memoryUsage().rss;
    let pic = avant;
    const releve = setInterval(() => (pic = Math.max(pic, process.memoryUsage().rss)), 5);
    const debut = performance.now();
    const pdf = await assemblerCatalogue(lourd, modele, "bureau");
    const ms = performance.now() - debut;
    pic = Math.max(pic, process.memoryUsage().rss);
    clearInterval(releve);
    const mo = (n: number) => (n / 1_048_576).toFixed(1);
    console.warn(
      `[mesure catalogue] fond ${mo(lourd.length)} Mo, sortie ${mo(pdf.length)} Mo, ` +
        `${Math.round(ms)} ms, mémoire +${mo(pic - avant)} Mo`,
    );
    expect(lourd.length).toBeGreaterThan(6 * 1_048_576);
    expect(pdf.length).toBeLessThan(lourd.length + 300 * 1024);
    expect(ms).toBeLessThan(15_000);
  }, 120_000);
});
