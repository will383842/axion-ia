import { readdirSync, readFileSync } from "node:fs";
import { extname, join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Règle de fer : aucune image de `public/` ne porte de marque de provenance IA
 * (manifeste C2PA, `digitalSourceType`, `trainedAlgorithmicMedia`).
 *
 * Le test lit la STRUCTURE des fichiers (blocs de métadonnées), pas leurs octets
 * de pixels : une suite « c2pa » peut apparaître par hasard dans des données
 * compressées sans être une métadonnée.
 */
const MARQUES = [/digitalsourcetype/i, /trainedalgorithmicmedia/i, /c2pa/i];
const EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".webp", ".avif"]);

function fichiers(dossier: string): string[] {
  return readdirSync(dossier, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? fichiers(join(dossier, e.name)) : [join(dossier, e.name)],
  );
}

const contientMarque = (b: Buffer) => MARQUES.some((re) => re.test(b.toString("latin1")));

/** Retourne les motifs de provenance trouvés dans les métadonnées du fichier. */
function provenanceIA(chemin: string): string[] {
  const b = readFileSync(chemin);
  const ext = extname(chemin).toLowerCase();
  const trouves: string[] = [];
  if (ext === ".png") {
    let p = 8;
    while (p + 12 <= b.length) {
      const len = b.readUInt32BE(p);
      const type = b.toString("latin1", p + 4, p + 8);
      const data = b.subarray(p + 8, p + 8 + len);
      if (type === "caBX") trouves.push("bloc caBX (C2PA)");
      else if (type !== "IDAT" && contientMarque(data)) trouves.push(`bloc ${type}`);
      p += 12 + len;
    }
  } else if (ext === ".webp") {
    let p = 12;
    while (p + 8 <= b.length) {
      const type = b.toString("latin1", p, p + 4);
      const len = b.readUInt32LE(p + 4);
      if (/^c2pa$/i.test(type)) trouves.push("bloc C2PA");
      else if (!/^VP8[ LX]?$/.test(type) && contientMarque(b.subarray(p + 8, p + 8 + len)))
        trouves.push(`bloc ${type}`);
      p += 8 + len + (len & 1);
    }
  } else if (ext === ".jpg" || ext === ".jpeg") {
    let p = 2;
    while (p + 4 <= b.length && b[p] === 0xff && b[p + 1] !== 0xda) {
      const len = b.readUInt16BE(p + 2);
      if (contientMarque(b.subarray(p + 4, p + 2 + len))) trouves.push("segment APP");
      p += 2 + len;
    }
  } else if (ext === ".avif") {
    let p = 0;
    while (p + 8 <= b.length) {
      let len = b.readUInt32BE(p);
      const type = b.toString("latin1", p + 4, p + 8);
      if (len === 1) len = Number(b.readBigUInt64BE(p + 8));
      if (len === 0) len = b.length - p;
      if (type !== "mdat" && contientMarque(b.subarray(p + 8, p + len)))
        trouves.push(`boîte ${type}`);
      p += Math.max(len, 8);
    }
  }
  return trouves;
}

describe("aucune provenance IA dans public/", () => {
  const images = fichiers("public").filter((f) => EXTENSIONS.has(extname(f).toLowerCase()));

  it("inspecte bien des images", () => {
    expect(images.length).toBeGreaterThan(500);
  });

  it("aucune image ne porte C2PA, digitalSourceType ou trainedAlgorithmicMedia", () => {
    const fautives = images
      .map((f) => ({ f, m: provenanceIA(f) }))
      .filter((x) => x.m.length > 0)
      .map((x) => `${x.f} : ${x.m.join(", ")}`);
    expect(fautives).toEqual([]);
  });
});
