/**
 * Mesure d'un texte dans une police TTF : avances lues dans `cmap` (format 4) et `hmtx`. Sert à AJUSTER le prénom
 * et l'étiquette à la largeur permise (SPEC § 3.2 : `T = floor(T × largeurMax / largeurMesurée)`). Pur, sans
 * dépendance : un TTF de 35 Ko, quelques lectures d'entiers.
 */
export interface Mesureur {
  /** Largeur en px, CRÉNAGE (kerning) compris comme dans Chromium, lettrage ajouté après chaque lettre. */
  (texte: string, taille: number, lettrageEm?: number): number;
  /** Total du crénage de `texte`, en em (négatif en général) : ce que satori, qui ne crène pas, doit rattraper. */
  crenage: (texte: string) => number;
}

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

  const paire = lirePaires(ttf, glyphe, unites);
  const crenage = (texte: string): number => {
    let total = 0;
    let prec = -1;
    for (const c of texte) {
      const g = glyphe(c.codePointAt(0)!);
      if (prec >= 0) total += paire(prec, g);
      prec = g;
    }
    return total;
  };
  const mesure = (texte: string, taille: number, lettrageEm = 0): number => {
    let somme = 0;
    let n = 0;
    for (const c of texte) {
      somme += avance(glyphe(c.codePointAt(0)!));
      n++;
    }
    return (somme + crenage(texte) + n * lettrageEm) * taille;
  };
  return Object.assign(mesure, { crenage });
}

/**
 * Crénage GPOS (fonctionnalité `kern`, sous-tables PairPos formats 1 et 2, extensions comprises) : `paire(g1, g2)`
 * rend l'ajustement d'avance en em. Chromium l'applique, satori non : sans lui « collaboratrice Axion-IA.com à
 * Lyon » mesure 776 px au lieu de 770 à 48 px, et chaque pilule déborde de la maquette.
 */
function lirePaires(
  ttf: Buffer,
  _glyphe: (c: number) => number,
  unites: number,
): (a: number, b: number) => number {
  const gpos = table(ttf, "GPOS");
  if (!gpos) return () => 0;
  const o = gpos.offset;
  const u16 = (p: number) => ttf.readUInt16BE(p);
  const i16 = (p: number) => ttf.readInt16BE(p);
  const listeFeatures = o + u16(o + 6);
  const listeLookups = o + u16(o + 8);
  const lookups = new Set<number>();
  const nbF = u16(listeFeatures);
  for (let i = 0; i < nbF; i++) {
    const r = listeFeatures + 2 + i * 6;
    if (ttf.toString("latin1", r, r + 4) !== "kern") continue;
    const f = listeFeatures + u16(r + 4);
    const nb = u16(f + 2);
    for (let k = 0; k < nb; k++) lookups.add(u16(f + 4 + k * 2));
  }
  const couverture = (p: number, g: number): number => {
    if (u16(p) === 1) {
      const n = u16(p + 2);
      for (let i = 0; i < n; i++) if (u16(p + 4 + i * 2) === g) return i;
      return -1;
    }
    const n = u16(p + 2);
    for (let i = 0; i < n; i++) {
      const r = p + 4 + i * 6;
      if (g >= u16(r) && g <= u16(r + 2)) return u16(r + 4) + (g - u16(r));
    }
    return -1;
  };
  const classe = (p: number, g: number): number => {
    if (u16(p) === 1) {
      const debut = u16(p + 2);
      return g >= debut && g < debut + u16(p + 4) ? u16(p + 6 + (g - debut) * 2) : 0;
    }
    const n = u16(p + 2);
    for (let i = 0; i < n; i++) {
      const r = p + 4 + i * 6;
      if (g >= u16(r) && g <= u16(r + 2)) return u16(r + 4);
    }
    return 0;
  };
  const taille = (vf: number) => {
    let n = 0;
    for (let b = 0; b < 8; b++) if (vf & (1 << b)) n += 2;
    return n;
  };
  const xAvance = (p: number, vf: number): number =>
    vf & 4 ? i16(p + ((vf & 1 ? 2 : 0) + (vf & 2 ? 2 : 0))) : 0;

  const sousTables: number[] = [];
  for (const idx of lookups) {
    const l = listeLookups + u16(listeLookups + 2 + idx * 2);
    const type = u16(l);
    const nb = u16(l + 4);
    for (let k = 0; k < nb; k++) {
      let st = l + u16(l + 6 + k * 2);
      if (type === 9) {
        if (u16(st + 2) !== 2) continue;
        st += ttf.readUInt32BE(st + 4);
      } else if (type !== 2) continue;
      sousTables.push(st);
    }
  }
  const cache = new Map<number, number>();
  return (a, b) => {
    const cle = a * 65536 + b;
    const memo = cache.get(cle);
    if (memo !== undefined) return memo;
    let v = 0;
    for (const st of sousTables) {
      const cov = couverture(st + u16(st + 2), a);
      if (cov < 0) continue;
      const vf1 = u16(st + 4);
      const vf2 = u16(st + 6);
      if (u16(st) === 1) {
        const ps = st + u16(st + 10 + cov * 2);
        const n = u16(ps);
        const pas = 2 + taille(vf1) + taille(vf2);
        let trouve = false;
        for (let i = 0; i < n; i++) {
          const r = ps + 2 + i * pas;
          if (u16(r) === b) {
            v = xAvance(r + 2, vf1);
            trouve = true;
            break;
          }
        }
        if (!trouve) continue;
      } else {
        const c1 = classe(st + u16(st + 8), a);
        const c2 = classe(st + u16(st + 10), b);
        const n2 = u16(st + 14);
        const pas = taille(vf1) + taille(vf2);
        v = xAvance(st + 16 + (c1 * n2 + c2) * pas, vf1);
        if (v === 0) continue;
      }
      break;
    }
    const em = v / unites;
    cache.set(cle, em);
    return em;
  };
}
