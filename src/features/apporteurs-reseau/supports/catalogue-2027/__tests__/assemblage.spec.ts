// @vitest-environment node
// L'assemblage du catalogue : seule la page 48 change, les champs sont à leur place, le QR se relit.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import jsQR from "jsqr";
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFRawStream, type PDFPage } from "pdf-lib";
import sharp from "sharp";
import { extractText, getDocumentProxy } from "unpdf";
import { beforeAll, describe, expect, it } from "vitest";

import { assemblerCatalogue } from "../assemblage";
import { fabriquerFond } from "./fond-essai";

const MM = 72 / 25.4;
const URL_QR = "https://exemple.test/c/abcdefghjk";
const modele = { nom: "Camille Martin", telephone: "06 00 00 00 00", urlQr: URL_QR };
/** 40 signes inventés. */
const NOM_LONG = "Marie-Alexandrine de la Rochemartin-Dupr";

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

const poppler = spawnSync("pdftoppm", ["-v"]).error === undefined;

async function qrRelu(pdf: Uint8Array): Promise<string | undefined> {
  const dir = mkdtempSync(join(tmpdir(), "catalogue-"));
  try {
    writeFileSync(join(dir, "f.pdf"), pdf);
    execFileSync("pdftoppm", [
      ..."-png -r 150 -f 48 -l 48 -singlefile".split(" "),
      join(dir, "f.pdf"),
      join(dir, "p"),
    ]);
    const { data, info } = await sharp(readFileSync(join(dir, "p.png")))
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    return jsQR(new Uint8ClampedArray(data), info.width, info.height)?.data;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe("catalogue 2027 : assemblage", () => {
  it("rend 48 pages ; les pages 1 à 47 sont inchangées", async () => {
    const avant = (await PDFDocument.load(fond)).getPages();
    const apres = (await PDFDocument.load(sortie)).getPages();
    expect(apres).toHaveLength(48);
    for (let i = 0; i < 47; i++) {
      expect(flux(apres[i]!), `page ${i + 1}`).toEqual(flux(avant[i]!));
      expect(apres[i]!.getMediaBox()).toEqual(avant[i]!.getMediaBox());
    }
    expect(flux(apres[47]!).length).toBeGreaterThan(flux(avant[47]!).length);
  });

  it("nom et téléphone à leur place, en page 48 seulement, avec la police intégrée", async () => {
    const t = await textes(sortie, 48);
    const nom = t.find((i) => i.texte === "Camille Martin")!;
    const tel = t.find((i) => i.texte === "06 00 00 00 00")!;
    for (const [i, haut, hauteur, corps] of [
      [nom, 138.9, 8.5, 20],
      [tel, 149.4, 13, 24],
    ] as const) {
      expect(i.corps).toBeCloseTo(corps, 1);
      expect(i.x).toBeCloseTo(16 * MM, 0);
      expect(i.y).toBeGreaterThan(841.89 - (haut + hauteur) * MM);
      expect(i.y + corps * 0.72).toBeLessThan(841.89 - haut * MM);
    }
    const { text } = await extractText(await getDocumentProxy(new Uint8Array(sortie)), {
      mergePages: false,
    });
    expect(text.slice(0, 47).join(" ")).not.toContain("Camille");
    expect(Buffer.from(sortie).toString("latin1")).toContain("%PDF-");
  });

  it("nom de 40 signes : une seule ligne, corps réduit, jamais coupé", async () => {
    expect(NOM_LONG).toHaveLength(40);
    const pdf = await assemblerCatalogue(fond, { ...modele, nom: NOM_LONG }, "bureau");
    const t = await textes(pdf, 48);
    const nom = t.find((i) => i.texte === NOM_LONG)!;
    expect(nom).toBeDefined();
    expect(nom.corps).toBeLessThan(20);
    expect(nom.l).toBeLessThanOrEqual(128 * MM + 0.5);
  });

  it.each([
    // Saisi avec un accent décomposé (« e » puis U+0301) : il sort composé.
    ["Łukasz Żółć-Şahin Jose\u0301", "Łukasz Żółć-Şahin José"],
    ["Ștefan Đặng Ũrĩ", "Ștefan Đặng Ũrĩ"],
    ["Анна Ελένη Martin", "Анна Ελένη Martin"],
    ["Camille Martin \u{1F600}", "Camille Martin"],
  ])("« %s » : toutes les lettres sont dessinées", async (saisi, attendu) => {
    const pdf = await assemblerCatalogue(fond, { ...modele, nom: saisi }, "bureau");
    const lus = (await textes(pdf, 48)).map((i) => i.texte);
    expect(lus).toEqual([attendu, modele.telephone]);
  });

  it("écriture que la police ne sait pas dessiner : aucun carré, le nom n'est pas écrit", async () => {
    const pdf = await assemblerCatalogue(fond, { ...modele, nom: "王小明" }, "bureau");
    expect((await textes(pdf, 48)).map((i) => i.texte)).toEqual([modele.telephone]);
  });

  it("sans téléphone : le nom seul, rien à la place du numéro", async () => {
    const pdf = await assemblerCatalogue(fond, { ...modele, telephone: null }, "bureau");
    expect((await textes(pdf, 48)).map((i) => i.texte)).toEqual(["Camille Martin"]);
  });

  it("imprimeur : 3 mm de plus à gauche et en haut sur une page de 216 × 303 mm", async () => {
    const grand = await fabriquerFond({ imprimeur: true });
    const pdf = await assemblerCatalogue(grand, modele, "imprimeur");
    const nom = (await textes(pdf, 48)).find((i) => i.texte === "Camille Martin")!;
    expect(nom.x).toBeCloseTo(19 * MM, 0);
    expect(nom.y).toBeGreaterThan(303 * MM - (141.9 + 8.5) * MM);
    expect(nom.y).toBeLessThan(303 * MM - 141.9 * MM);
    if (poppler) expect(await qrRelu(pdf)).toBe(URL_QR);
  }, 60_000);

  it.skipIf(!poppler)(
    "le QR se relit sur la page 48",
    async () => {
      expect(await qrRelu(sortie)).toBe(URL_QR);
    },
    60_000,
  );

  it("refuse un fond qui n'a pas 48 pages", async () => {
    await expect(
      assemblerCatalogue(await fabriquerFond({ pages: 47 }), modele, "bureau"),
    ).rejects.toThrow();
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
