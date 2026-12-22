/**
 * Écrit un paquet XMP dans un fichier AVIF SANS le ré-encoder. Pendant de `xmp-webp.ts`.
 *
 * Un AVIF est une suite de boîtes ISOBMFF. On ajoute un item « mime » (application/rdf+xml) dans
 * `iinf`, son emplacement dans `iloc`, son lien vers l'image dans `iref`, et le paquet lui-même
 * dans un `mdat` en fin de fichier. Les octets de l'image sont recopiés tels quels ; seuls leurs
 * emplacements déclarés avancent de la taille ajoutée à `meta`.
 *
 * Fonctions PURES (Buffer → Buffer). Toute structure non prévue lève une erreur : on ne devine
 * jamais (animation, `iloc` d'une autre version, XMP déjà présent…).
 */

interface Boite {
  readonly type: string;
  readonly debut: number;
  readonly fin: number;
}

function lireBoites(buf: Buffer, debut: number, fin: number): Boite[] {
  const boites: Boite[] = [];
  let pos = debut;
  while (pos < fin) {
    if (pos + 8 > fin) throw new Error("AVIF tronqué.");
    const taille = buf.readUInt32BE(pos);
    const type = buf.toString("latin1", pos + 4, pos + 8);
    if (taille < 8 || pos + taille > fin) throw new Error(`AVIF non géré (boîte « ${type} »).`);
    boites.push({ type, debut: pos, fin: pos + taille });
    pos += taille;
  }
  return boites;
}

const u16 = (n: number): Buffer => {
  const b = Buffer.alloc(2);
  b.writeUInt16BE(n);
  return b;
};
const u32 = (n: number): Buffer => {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
};
const boite = (type: string, ...corps: Buffer[]): Buffer => {
  const contenu = Buffer.concat(corps);
  return Buffer.concat([u32(8 + contenu.length), Buffer.from(type, "latin1"), contenu]);
};

interface Emplacement {
  readonly id: number;
  readonly reference: number;
  readonly base: number;
  readonly etendues: ReadonlyArray<{ readonly offset: number; readonly longueur: number }>;
}

/** `iloc` version 0, tailles 4/4 et base 0 ou 4 : la forme écrite par libheif (Sharp). */
function lireIloc(buf: Buffer, b: Boite): { tailleBase: 0 | 4; items: Emplacement[] } {
  let p = b.debut + 8;
  const tailleBase = (buf[p + 5] ?? 0) >> 4;
  if (buf.readUInt32BE(p) !== 0 || buf[p + 4] !== 0x44 || (tailleBase !== 0 && tailleBase !== 4)) {
    throw new Error("AVIF non géré (forme de « iloc »).");
  }
  const nombre = buf.readUInt16BE(p + 6);
  p += 8;
  const items: Emplacement[] = [];
  for (let i = 0; i < nombre; i++) {
    const id = buf.readUInt16BE(p);
    const reference = buf.readUInt16BE(p + 2);
    p += 4;
    const base = tailleBase === 4 ? buf.readUInt32BE(p) : 0;
    p += tailleBase;
    const n = buf.readUInt16BE(p);
    p += 2;
    const etendues = Array.from({ length: n }, (_, k) => ({
      offset: buf.readUInt32BE(p + 8 * k),
      longueur: buf.readUInt32BE(p + 8 * k + 4),
    }));
    p += 8 * n;
    items.push({ id, reference, base, etendues });
  }
  if (p !== b.fin) throw new Error("AVIF non géré (« iloc » incohérent).");
  return { tailleBase, items };
}

function ecrireIloc(tailleBase: 0 | 4, items: readonly Emplacement[]): Buffer {
  return boite(
    "iloc",
    u32(0),
    Buffer.from([0x44, tailleBase << 4]),
    u16(items.length),
    ...items.flatMap((i) => [
      u16(i.id),
      u16(i.reference),
      tailleBase === 4 ? u32(i.base) : Buffer.alloc(0),
      u16(i.etendues.length),
      ...i.etendues.flatMap((e) => [u32(e.offset), u32(e.longueur)]),
    ]),
  );
}

const TYPE_XMP = "application/rdf+xml";

function analyser(buf: Buffer) {
  const racine = lireBoites(buf, 0, buf.length);
  const ftyp = racine[0];
  if (ftyp?.type !== "ftyp" || !buf.toString("latin1", ftyp.debut + 8, ftyp.fin).includes("avif")) {
    throw new Error("Ce fichier n'est pas un AVIF.");
  }
  if (racine.some((b) => b.type === "moov")) throw new Error("AVIF non géré (animation).");
  const metas = racine.filter((b) => b.type === "meta");
  const meta = metas[0];
  if (!meta || metas.length !== 1) throw new Error("AVIF non géré (« meta »).");
  const enfants = lireBoites(buf, meta.debut + 12, meta.fin);
  const enfant = (type: string): Boite => {
    const trouves = enfants.filter((b) => b.type === type);
    if (!trouves[0] || trouves.length !== 1) throw new Error(`AVIF non géré (« ${type} »).`);
    return trouves[0];
  };
  const [iloc, iinf, pitm] = [enfant("iloc"), enfant("iinf"), enfant("pitm")];
  if (buf.readUInt32BE(iinf.debut + 8) !== 0 || buf.readUInt32BE(pitm.debut + 8) !== 0) {
    throw new Error("AVIF non géré (version de « iinf » ou « pitm »).");
  }
  const infes = lireBoites(buf, iinf.debut + 14, iinf.fin).map((b) => {
    if (b.type !== "infe" || buf[b.debut + 8] !== 2) throw new Error("AVIF non géré (« infe »).");
    return { ...b, id: buf.readUInt16BE(b.debut + 12) };
  });
  const xmp = infes.find((b) => buf.toString("latin1", b.debut, b.fin).includes(TYPE_XMP));
  return {
    meta,
    enfants,
    iloc: lireIloc(buf, iloc),
    iinf,
    infes,
    principal: buf.readUInt16BE(pitm.debut + 12),
    xmp,
  };
}

export function ajouterXmpAvif(avif: Buffer, xmp: string): Buffer {
  const a = analyser(avif);
  if (a.xmp) throw new Error("Cet AVIF porte déjà un XMP.");
  const id = Math.max(...a.infes.map((i) => i.id), ...a.iloc.items.map((i) => i.id)) + 1;
  if (id > 0xffff) throw new Error("AVIF non géré (trop d'items).");
  const paquet = Buffer.from(xmp, "utf8");

  const iinf = boite(
    "iinf",
    u32(0),
    u16(a.infes.length + 1),
    avif.subarray(a.iinf.debut + 14, a.iinf.fin),
    boite(
      "infe",
      Buffer.from([2, 0, 0, 0]),
      u16(id),
      u16(0),
      Buffer.from(`mime\0${TYPE_XMP}\0`, "latin1"),
    ),
  );
  const lien = boite("cdsc", u16(id), u16(1), u16(a.principal));

  // `decalage` : octets ajoutés à `meta`, donc à tout ce qui le suit.
  const ecrireMeta = (decalage: number, offsetXmp: number): Buffer => {
    const deplacer = (o: number) => {
      if (o >= a.meta.fin) return o + decalage;
      if (o > a.meta.debut) throw new Error("AVIF non géré (données dans « meta »).");
      return o;
    };
    const iloc = ecrireIloc(a.iloc.tailleBase, [
      ...a.iloc.items.map((i) =>
        i.base > 0
          ? { ...i, base: deplacer(i.base) }
          : {
              ...i,
              etendues: i.etendues.map((e) => ({ ...e, offset: deplacer(e.offset) })),
            },
      ),
      { id, reference: 0, base: 0, etendues: [{ offset: offsetXmp, longueur: paquet.length }] },
    ]);
    const aIref = a.enfants.some((b) => b.type === "iref");
    return boite(
      "meta",
      avif.subarray(a.meta.debut + 8, a.meta.debut + 12),
      ...a.enfants.map((b) => {
        if (b.type === "iloc") return iloc;
        if (b.type === "iinf") return iinf;
        if (b.type === "iref") {
          if (avif.readUInt32BE(b.debut + 8) !== 0) throw new Error("AVIF non géré (« iref »).");
          return boite("iref", avif.subarray(b.debut + 8, b.fin), lien);
        }
        return avif.subarray(b.debut, b.fin);
      }),
      aIref ? Buffer.alloc(0) : boite("iref", u32(0), lien),
    );
  };

  // Tailles fixes : une première écriture à blanc donne le décalage exact.
  const decalage = ecrireMeta(0, 0).length - (a.meta.fin - a.meta.debut);
  return Buffer.concat([
    avif.subarray(0, a.meta.debut),
    ecrireMeta(decalage, avif.length + decalage + 8),
    avif.subarray(a.meta.fin),
    boite("mdat", paquet),
  ]);
}

/** Le paquet XMP d'un AVIF, ou `null`. */
export function lireXmpAvif(avif: Buffer): string | null {
  const a = analyser(avif);
  if (!a.xmp) return null;
  const { id } = a.xmp;
  const place = a.iloc.items.find((i) => i.id === id);
  if (!place) throw new Error("XMP déclaré mais introuvable.");
  return Buffer.concat(
    place.etendues.map((e) =>
      avif.subarray(place.base + e.offset, place.base + e.offset + e.longueur),
    ),
  ).toString("utf8");
}
