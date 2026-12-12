// Petit DÉCODEUR de QR code pour les tests : lit le SVG produit par `qrcode` (`toString({ type: "svg" })`) ou une
// matrice de modules, et rend le texte encodé (mode octets, symbole propre : aucune correction d'erreur appliquée).
// Indépendant de l'encodeur : format, masque, ordre de lecture et désentrelacement sont refaits ici, d'après la
// norme ISO/IEC 18004. Seuls les comptes de blocs (table de la norme) viennent de `qrcode`.

import { createRequire } from "node:module";

type NiveauQr = { bit: number };
const exiger = createRequire(import.meta.url);
const ecc = exiger("qrcode/lib/core/error-correction-code") as {
  getBlocksCount: (version: number, niveau: NiveauQr) => number;
  getTotalCodewordsCount: (version: number, niveau: NiveauQr) => number;
};
// `qrcode` compare les niveaux par IDENTITÉ : il faut ses propres objets.
const NIVEAUX_QR = exiger("qrcode/lib/core/error-correction-level") as Record<
  "L" | "M" | "Q" | "H",
  NiveauQr
>;

type Matrice = boolean[][]; // [ligne][colonne], true = module sombre

/** SVG `qrcode` → matrice, marge de silence retirée. */
export function matriceDepuisSvg(svg: string): Matrice {
  const vb = /viewBox="0 0 (\d+) (\d+)"/.exec(svg);
  const d = /<path[^>]*stroke="[^"]+"[^>]*d="([^"]+)"/.exec(svg)?.[1];
  if (!vb || !d) throw new Error("SVG de QR illisible");
  const taille = Number(vb[1]);
  const grille: Matrice = Array.from({ length: taille }, () => Array<boolean>(taille).fill(false));
  let x = 0;
  let y = 0;
  for (const [, cmd, a, b] of d.matchAll(/([MmhHv])(-?[\d.]+)(?:[ ,](-?[\d.]+))?/g)) {
    const n = Number(a);
    if (cmd === "M") [x, y] = [n, Number(b)];
    else if (cmd === "m") [x, y] = [x + n, y + Number(b)];
    else if (cmd === "h") {
      for (let i = 0; i < n; i++) grille[Math.floor(y)]![x + i] = true;
      x += n;
    }
  }
  // Retire la marge : première ligne / colonne qui porte un module sombre (le motif de repérage en haut à gauche).
  const haut = grille.findIndex((l) => l.some(Boolean));
  const gauche = Math.min(...grille.map((l) => l.indexOf(true)).filter((i) => i >= 0));
  const cote = (grille[haut]!.lastIndexOf(true) ?? 0) - gauche + 1;
  return grille.slice(haut, haut + cote).map((l) => l.slice(gauche, gauche + cote));
}

const NIVEAUX = ["M", "L", "H", "Q"] as const; // ordre des 2 bits de niveau dans l'information de format

function lireFormat(m: Matrice): { niveau: (typeof NIVEAUX)[number]; masque: number } {
  // 15 bits autour du repère en haut à gauche, bit 14 en premier.
  const pos: [number, number][] = [];
  for (let c = 0; c <= 5; c++) pos.push([8, c]);
  pos.push([8, 7], [8, 8], [7, 8]);
  for (let r = 5; r >= 0; r--) pos.push([r, 8]);
  let brut = 0;
  for (const [r, c] of pos) brut = (brut << 1) | (m[r]![c] ? 1 : 0);
  const v = brut ^ 0b101010000010010;
  return { niveau: NIVEAUX[(v >> 13) & 3]!, masque: (v >> 10) & 7 };
}

function positionsAlignement(version: number): number[] {
  if (version === 1) return [];
  const n = Math.floor(version / 7) + 2;
  const pas = version === 32 ? 26 : Math.ceil((version * 4 + 4) / (n * 2 - 2)) * 2;
  const p = [6];
  for (let pos = version * 4 + 10; p.length < n; pos -= pas) p.splice(1, 0, pos);
  return p;
}

function estFonction(r: number, c: number, version: number): boolean {
  const t = version * 4 + 17;
  if ((r < 9 && c < 9) || (r < 9 && c >= t - 8) || (r >= t - 8 && c < 9)) return true; // repères + format
  if (r === 6 || c === 6) return true; // synchronisation
  if (version >= 7 && ((r < 6 && c >= t - 11) || (c < 6 && r >= t - 11))) return true; // version
  const al = positionsAlignement(version);
  for (const ar of al)
    for (const ac of al) {
      if ((ar === 6 && ac === 6) || (ar === 6 && ac === t - 7) || (ar === t - 7 && ac === 6))
        continue;
      if (Math.abs(r - ar) <= 2 && Math.abs(c - ac) <= 2) return true;
    }
  return false;
}

const MASQUES: ((r: number, c: number) => boolean)[] = [
  (r, c) => (r + c) % 2 === 0,
  (r) => r % 2 === 0,
  (_r, c) => c % 3 === 0,
  (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
  (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
];

/** Matrice → texte encodé (mode octets, UTF-8). */
export function decoderMatrice(m: Matrice): string {
  const t = m.length;
  const version = (t - 17) / 4;
  if (!Number.isInteger(version) || version < 1 || version > 40)
    throw new Error(`taille ${t} invalide`);
  const { niveau, masque } = lireFormat(m);
  const bits: number[] = [];
  let montant = true;
  for (let c = t - 1; c > 0; c -= 2) {
    if (c === 6) c--; // la colonne de synchronisation est sautée
    for (let i = 0; i < t; i++) {
      const r = montant ? t - 1 - i : i;
      for (const cc of [c, c - 1]) {
        if (estFonction(r, cc, version)) continue;
        bits.push((m[r]![cc] ? 1 : 0) ^ (MASQUES[masque]!(r, cc) ? 1 : 0));
      }
    }
    montant = !montant;
  }
  const octets: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8)
    octets.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));
  // Désentrelacement : seuls les mots de DONNÉES servent (le symbole est propre).
  const nivLib = NIVEAUX_QR[niveau];
  const blocs = ecc.getBlocksCount(version, nivLib);
  const totalEc = ecc.getTotalCodewordsCount(version, nivLib);
  const totalMots = octets.length;
  const donneesTotal = totalMots - totalEc;
  const petits = blocs - (donneesTotal % blocs);
  const tPetit = Math.floor(donneesTotal / blocs);
  const tailles = Array.from({ length: blocs }, (_, b) => (b < petits ? tPetit : tPetit + 1));
  const parBloc: number[][] = tailles.map(() => []);
  let k = 0;
  for (let i = 0; i <= tPetit; i++)
    for (let b = 0; b < blocs; b++) if (i < tailles[b]!) parBloc[b]!.push(octets[k++]!);
  const donnees = parBloc.flat();
  // Lecture du flux : mode (4 bits) + longueur (8 bits jusqu'à la version 9, 16 au-delà) + octets.
  const flux = donnees.flatMap((o) => [7, 6, 5, 4, 3, 2, 1, 0].map((s) => (o >> s) & 1));
  let p = 0;
  const lire = (n: number) => {
    let v = 0;
    for (let i = 0; i < n; i++) v = (v << 1) | flux[p++]!;
    return v;
  };
  const sortie: number[] = [];
  const ALNUM = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:";
  const palier = version <= 9 ? 0 : version <= 26 ? 1 : 2;
  const texte = (t: string) => sortie.push(...Buffer.from(t, "latin1"));
  for (;;) {
    if (p + 4 > flux.length) break;
    const mode = lire(4);
    if (mode === 0) break;
    if (mode === 0b0001) {
      // Numérique : groupes de 3 chiffres sur 10 bits, reste sur 7 ou 4 bits.
      let n = lire([10, 12, 14][palier]!);
      for (; n >= 3; n -= 3) texte(String(lire(10)).padStart(3, "0"));
      if (n === 2) texte(String(lire(7)).padStart(2, "0"));
      if (n === 1) texte(String(lire(4)));
    } else if (mode === 0b0010) {
      // Alphanumérique : paires sur 11 bits, reste sur 6 bits.
      let n = lire([9, 11, 13][palier]!);
      for (; n >= 2; n -= 2) {
        const v = lire(11);
        texte(ALNUM[Math.floor(v / 45)]! + ALNUM[v % 45]!);
      }
      if (n === 1) texte(ALNUM[lire(6)]!);
    } else if (mode === 0b0100) {
      const n = lire(version <= 9 ? 8 : 16);
      for (let i = 0; i < n; i++) sortie.push(lire(8));
    } else throw new Error(`mode ${mode} non pris en charge`);
  }
  return Buffer.from(sortie).toString("utf8");
}

export const decoderSvg = (svg: string): string => decoderMatrice(matriceDepuisSvg(svg));
