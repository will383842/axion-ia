/**
 * Écrit un paquet XMP dans un fichier WebP SANS le ré-encoder (lot L7, plan hub-2027).
 *
 * Pourquoi pas Sharp : `withXmp` oblige à ré-encoder. Sur un WebP avec perte, cela change les
 * pixels de chaque image déjà en ligne. Ici, seul le conteneur RIFF change : les octets de
 * l'image (chunks `VP8 `, `VP8L`, `ALPH`, `ANIM`…) sont recopiés tels quels, donc le décodage
 * est strictement identique.
 *
 * Fonction PURE (Buffer → Buffer), idempotente : un `XMP ` existant est remplacé, jamais doublé.
 * Un fichier qui n'est pas un WebP lisible lève une erreur : on ne devine jamais.
 */

const ENTETE = 12; // « RIFF » + taille + « WEBP »
const DRAPEAU_ALPHA = 0x10;
const DRAPEAU_XMP = 0x04;

interface Chunk {
  readonly id: string;
  readonly donnees: Buffer; // sans l'octet de remplissage
}

function lireChunks(buf: Buffer): Chunk[] {
  if (
    buf.length < ENTETE ||
    buf.toString("latin1", 0, 4) !== "RIFF" ||
    buf.toString("latin1", 8, 12) !== "WEBP"
  ) {
    throw new Error("Ce fichier n'est pas un WebP (RIFF/WEBP absent).");
  }
  const fin = Math.min(buf.length, 8 + buf.readUInt32LE(4));
  const chunks: Chunk[] = [];
  let pos = ENTETE;
  while (pos + 8 <= fin) {
    const id = buf.toString("latin1", pos, pos + 4);
    const taille = buf.readUInt32LE(pos + 4);
    const debut = pos + 8;
    if (debut + taille > fin) throw new Error(`WebP tronqué (chunk « ${id} »).`);
    chunks.push({ id, donnees: buf.subarray(debut, debut + taille) });
    pos = debut + taille + (taille % 2);
  }
  return chunks;
}

function ecrireChunk(id: string, donnees: Buffer): Buffer {
  const entete = Buffer.alloc(8);
  entete.write(id, 0, "latin1");
  entete.writeUInt32LE(donnees.length, 4);
  return Buffer.concat([entete, donnees, donnees.length % 2 ? Buffer.alloc(1) : Buffer.alloc(0)]);
}

/** Dimensions du canevas et présence d'alpha d'un WebP « simple » (VP8 ou VP8L). */
function dimensionsSimples(image: Chunk): { largeur: number; hauteur: number; alpha: boolean } {
  const d = image.donnees;
  if (image.id === "VP8L") {
    if (d.length < 5 || d[0] !== 0x2f) throw new Error("En-tête VP8L illisible.");
    const bits = d.readUInt32LE(1);
    return {
      largeur: (bits & 0x3fff) + 1,
      hauteur: ((bits >>> 14) & 0x3fff) + 1,
      alpha: ((bits >>> 28) & 1) === 1,
    };
  }
  if (image.id === "VP8 ") {
    if (d.length < 10 || d[3] !== 0x9d || d[4] !== 0x01 || d[5] !== 0x2a) {
      throw new Error("En-tête VP8 illisible.");
    }
    return {
      largeur: d.readUInt16LE(6) & 0x3fff,
      hauteur: d.readUInt16LE(8) & 0x3fff,
      alpha: false,
    };
  }
  throw new Error(`WebP non géré : premier chunk « ${image.id} ».`);
}

function entierLE24(n: number): Buffer {
  return Buffer.from([n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff]);
}

export function ajouterXmpWebp(webp: Buffer, xmp: string): Buffer {
  const chunks = lireChunks(webp).filter((c) => c.id !== "XMP ");
  const premier = chunks[0];
  if (!premier) throw new Error("WebP vide.");

  let corps: Chunk[];
  if (premier.id === "VP8X") {
    if (premier.donnees.length < 10) throw new Error("Chunk VP8X illisible.");
    const vp8x = Buffer.from(premier.donnees);
    vp8x[0] = (vp8x[0] ?? 0) | DRAPEAU_XMP;
    corps = [{ id: "VP8X", donnees: vp8x }, ...chunks.slice(1)];
  } else {
    const { largeur, hauteur, alpha } = dimensionsSimples(premier);
    const vp8x = Buffer.concat([
      Buffer.from([DRAPEAU_XMP | (alpha ? DRAPEAU_ALPHA : 0), 0, 0, 0]),
      entierLE24(largeur - 1),
      entierLE24(hauteur - 1),
    ]);
    corps = [{ id: "VP8X", donnees: vp8x }, ...chunks];
  }
  corps.push({ id: "XMP ", donnees: Buffer.from(xmp, "utf8") });

  const morceaux = corps.map((c) => ecrireChunk(c.id, c.donnees));
  const total = Buffer.concat(morceaux);
  const entete = Buffer.alloc(ENTETE);
  entete.write("RIFF", 0, "latin1");
  entete.writeUInt32LE(4 + total.length, 4);
  entete.write("WEBP", 8, "latin1");
  return Buffer.concat([entete, total]);
}

/** Le paquet XMP d'un WebP, ou `null`. */
export function lireXmpWebp(webp: Buffer): string | null {
  const c = lireChunks(webp).find((x) => x.id === "XMP ");
  return c ? c.donnees.toString("utf8") : null;
}

const DRAPEAU_EXIF = 0x08;

/** Retire le bloc `EXIF` d'un WebP, sans ré-encoder : les octets de l'image sont recopiés tels quels. */
export function retirerExifWebp(webp: Buffer): Buffer {
  const chunks = lireChunks(webp);
  if (!chunks.some((c) => c.id === "EXIF")) return webp;
  const corps = Buffer.concat(
    chunks
      .filter((c) => c.id !== "EXIF")
      .map((c) => {
        if (c.id !== "VP8X") return ecrireChunk(c.id, c.donnees);
        const d = Buffer.from(c.donnees);
        d[0] = (d[0] ?? 0) & ~DRAPEAU_EXIF;
        return ecrireChunk(c.id, d);
      }),
  );
  const entete = Buffer.alloc(ENTETE);
  entete.write("RIFF", 0, "latin1");
  entete.writeUInt32LE(corps.length + 4, 4);
  entete.write("WEBP", 8, "latin1");
  return Buffer.concat([entete, corps]);
}
