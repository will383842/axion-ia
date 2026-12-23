import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { ajouterXmpAvif, lireXmpAvif } from "../xmp-avif";
import { copyrightNoticeBanque, xmpBanque } from "../xmp-banque";

const XMP = xmpBanque({
  creditText: "Axion-IA.com",
  createur: "Axion IA SAS",
  titulaire: "Axion IA SAS",
  copyrightNotice: copyrightNoticeBanque("Axion IA SAS", 2026),
  licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
  ficheUrl: "https://axion-ia.com/fr/galerie/axion-ia-exemple-carre",
});

async function avifDeTest(alpha: boolean): Promise<Buffer> {
  const [w, h, canaux] = [96, 64, alpha ? 4 : 3] as const;
  const brut = Buffer.alloc(w * h * canaux, 0);
  for (let i = 0; i < brut.length; i++) brut[i] = (i * 7) % 256;
  return sharp(brut, { raw: { width: w, height: h, channels: canaux } })
    .avif({ quality: 60, effort: 0 })
    .toBuffer();
}
const pixels = (b: Buffer) => sharp(b).ensureAlpha().raw().toBuffer();

describe("ajouterXmpAvif", () => {
  // Avec transparence, le fichier porte plusieurs items et déjà une boîte « iref ».
  it.each([
    ["sans transparence", false],
    ["avec transparence", true],
  ])("Sharp relit le crédit, pixels et dimensions identiques (%s)", async (_n, alpha) => {
    const source = await avifDeTest(alpha);
    const sortie = ajouterXmpAvif(source, XMP);
    const [avant, apres] = await Promise.all([sharp(source).metadata(), sharp(sortie).metadata()]);
    expect(avant.xmp).toBeUndefined();
    expect(apres.xmp?.toString("utf8")).toBe(XMP); // relu par libheif, pas par notre lecteur
    expect([apres.width, apres.height, apres.hasAlpha]).toEqual([96, 64, avant.hasAlpha]);
    expect((await pixels(sortie)).equals(await pixels(source))).toBe(true);
    expect(lireXmpAvif(source)).toBeNull();
    expect(lireXmpAvif(sortie)).toBe(XMP);
  });

  it("refuse un second paquet, un fichier tronqué et un fichier qui n'est pas un AVIF", async () => {
    const source = await avifDeTest(false);
    expect(() => ajouterXmpAvif(ajouterXmpAvif(source, XMP), XMP)).toThrow(/déjà/);
    expect(() => ajouterXmpAvif(source.subarray(0, source.length - 5), XMP)).toThrow(/AVIF/);
    expect(() => ajouterXmpAvif(Buffer.from("pas une image du tout"), XMP)).toThrow(/AVIF/);
  });
});

describe("xmpBanque : titulaire et conditions", () => {
  it("nomme le titulaire à part du crédit", () => {
    expect(XMP).toContain("<photoshop:Credit>Axion-IA.com</photoshop:Credit>");
    expect(XMP).toContain("<plus:CopyrightOwnerName>Axion IA SAS</plus:CopyrightOwnerName>");
  });
});
