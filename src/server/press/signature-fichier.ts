// Type réel d'un fichier déposé au kit média : ses premiers octets, jamais le type annoncé par le navigateur.

const debutePar = (b: Buffer, octets: number[], depuis = 0): boolean =>
  b.length >= depuis + octets.length && octets.every((o, i) => b[depuis + i] === o);

const ascii = (texte: string): number[] => [...Buffer.from(texte, "ascii")];

const estJpeg = (b: Buffer): boolean => debutePar(b, [0xff, 0xd8, 0xff]);

const SIGNATURES: Record<string, (b: Buffer) => boolean> = {
  ".pdf": (b) => debutePar(b, ascii("%PDF-")),
  ".png": (b) => debutePar(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  ".jpg": estJpeg,
  ".jpeg": estJpeg,
  ".webp": (b) => debutePar(b, ascii("RIFF")) && debutePar(b, ascii("WEBP"), 8),
};

/** `true` si le contenu correspond à l'extension ; les extensions sans signature (SVG) sont laissées telles quelles. */
export function contenuConforme(contenu: Buffer, extension: string): boolean {
  return SIGNATURES[extension]?.(contenu) ?? true;
}
