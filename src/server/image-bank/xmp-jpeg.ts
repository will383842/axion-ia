/**
 * Écrit un paquet XMP dans un fichier JPEG SANS le ré-encoder. Pendant de `xmp-webp.ts`.
 *
 * Un JPEG est une suite de segments. Le paquet est un segment APP1, placé après les segments APP0 et
 * APP1 déjà présents (JFIF, EXIF) ; tout le reste est recopié tel quel, donc les pixels sont
 * identiques. Fonctions PURES, idempotentes : un XMP existant est remplacé, jamais doublé.
 */
const SIGNATURE = Buffer.from("http://ns.adobe.com/xap/1.0/\0", "latin1");
const TAILLE_MAX = 0xffff - 2;

interface Segment {
  readonly marqueur: number;
  readonly octets: Buffer; // marqueur et longueur compris
}

/** Segments d'en-tête (avant l'image), puis le reste du fichier. */
function lire(jpeg: Buffer): { entete: Segment[]; reste: Buffer } {
  if (jpeg.length < 4 || jpeg.readUInt16BE(0) !== 0xffd8) {
    throw new Error("Ce fichier n'est pas un JPEG.");
  }
  const entete: Segment[] = [];
  let pos = 2;
  // APP0 à APP15 et commentaires ; le premier autre segment ouvre l'image.
  while (pos + 4 <= jpeg.length && jpeg[pos] === 0xff) {
    const marqueur = jpeg[pos + 1] ?? 0;
    if (!((marqueur >= 0xe0 && marqueur <= 0xef) || marqueur === 0xfe)) break;
    const fin = pos + 2 + jpeg.readUInt16BE(pos + 2);
    if (fin > jpeg.length) throw new Error("JPEG tronqué.");
    entete.push({ marqueur, octets: jpeg.subarray(pos, fin) });
    pos = fin;
  }
  return { entete, reste: jpeg.subarray(pos) };
}

const estXmp = (s: Segment): boolean =>
  s.marqueur === 0xe1 && s.octets.subarray(4, 4 + SIGNATURE.length).equals(SIGNATURE);

export function ajouterXmpJpeg(jpeg: Buffer, xmp: string): Buffer {
  const { entete, reste } = lire(jpeg);
  const donnees = Buffer.concat([SIGNATURE, Buffer.from(xmp, "utf8")]);
  if (donnees.length > TAILLE_MAX) throw new Error("XMP trop long pour un segment JPEG.");
  const debut = Buffer.from([0xff, 0xe1, 0, 0]);
  debut.writeUInt16BE(donnees.length + 2, 2);
  const gardes = entete.filter((s) => !estXmp(s));
  const premierAutre = gardes.findIndex((s) => s.marqueur !== 0xe0 && s.marqueur !== 0xe1);
  const place = premierAutre === -1 ? gardes.length : premierAutre;
  return Buffer.concat([
    jpeg.subarray(0, 2),
    ...gardes.slice(0, place).map((s) => s.octets),
    debut,
    donnees,
    ...gardes.slice(place).map((s) => s.octets),
    reste,
  ]);
}

/** Le paquet XMP d'un JPEG, ou `null`. */
export function lireXmpJpeg(jpeg: Buffer): string | null {
  const s = lire(jpeg).entete.find(estXmp);
  return s ? s.octets.subarray(4 + SIGNATURE.length).toString("utf8") : null;
}
