/**
 * Mesure d'un texte dans une police TTF : avances lues dans `cmap` (format 4) et `hmtx`. Sert à AJUSTER le prénom
 * et l'étiquette à la largeur permise (SPEC § 3.2 : `T = floor(T × largeurMax / largeurMesurée)`). Pur, sans
 * dépendance : un TTF de 35 Ko, quelques lectures d'entiers.
 */
export type Mesureur = (texte: string, taille: number, lettrageEm?: number) => number;

const table = (b: Buffer, nom: string): { offset: number; length: number } | null => {
  const n = b.readUInt16BE(4);
  for (let i = 0; i < n; i++) {
    const o = 12 + i * 16;
    if (b.toString("latin1", o, o + 4) === nom)
      return { offset: b.readUInt32BE(o + 8), length: b.readUInt32BE(o + 12) };
  }
  return null;
};

/** Le mesureur d'un TTF (le `.notdef` mesure les glyphes absents). */
export function mesureurTtf(ttf: Buffer): Mesureur {
  const head = table(ttf, "head")!;
  const hhea = table(ttf, "hhea")!;
  const hmtx = table(ttf, "hmtx")!;
  const cmap = table(ttf, "cmap")!;
  const unites = ttf.readUInt16BE(head.offset + 18);
  const nbMetriques = ttf.readUInt16BE(hhea.offset + 34);

  // Sous-table Unicode BMP (plateforme 3, encodage 1) en format 4.
  let sous = -1;
  const nbSous = ttf.readUInt16BE(cmap.offset + 2);
  for (let i = 0; i < nbSous; i++) {
    const o = cmap.offset + 4 + i * 8;
    const plateforme = ttf.readUInt16BE(o);
    const encodage = ttf.readUInt16BE(o + 2);
    const debut = cmap.offset + ttf.readUInt32BE(o + 4);
    if (ttf.readUInt16BE(debut) === 4 && (plateforme === 3 || plateforme === 0)) {
      sous = debut;
      if (plateforme === 3 && encodage === 1) break;
    }
  }
  const glyphe = (code: number): number => {
    if (sous < 0) return 0;
    const segs = ttf.readUInt16BE(sous + 6) / 2;
    const fins = sous + 14;
    const debuts = fins + segs * 2 + 2;
    const deltas = debuts + segs * 2;
    const decalages = deltas + segs * 2;
    for (let s = 0; s < segs; s++) {
      if (code > ttf.readUInt16BE(fins + s * 2)) continue;
      const d = ttf.readUInt16BE(debuts + s * 2);
      if (code < d) return 0;
      const delta = ttf.readInt16BE(deltas + s * 2);
      const decalage = ttf.readUInt16BE(decalages + s * 2);
      if (decalage === 0) return (code + delta) & 0xffff;
      const g = ttf.readUInt16BE(decalages + s * 2 + decalage + (code - d) * 2);
      return g === 0 ? 0 : (g + delta) & 0xffff;
    }
    return 0;
  };
  const avance = (g: number): number =>
    ttf.readUInt16BE(hmtx.offset + Math.min(g, nbMetriques - 1) * 4) / unites;

  return (texte, taille, lettrageEm = 0) => {
    let somme = 0;
    let n = 0;
    for (const c of texte) {
      somme += avance(glyphe(c.codePointAt(0)!));
      n++;
    }
    return (somme + n * lettrageEm) * taille;
  };
}
