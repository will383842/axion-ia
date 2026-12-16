// Génération déterministe d'un avatar de marque (SVG) pour les avis sans photo.
// Motif « orbital » duotone dans la palette Axion-IA.com — jamais d'initiales.
// Déterministe : même seed (nom d'entreprise/auteur) → même avatar, stable.
//
// Fichier PUR — importable client ET serveur, testable.

export type MotifAvatar = "orbite" | "vagues" | "facettes";

export interface AvatarStyle {
  from: string;
  to: string;
  accent: string;
  /** Rotation du motif en degrés. */
  rotation: number;
  /** Forme dessinée par-dessus le dégradé. */
  motif: MotifAvatar;
}

/**
 * Palettes chaudes aux couleurs d'Axion-IA.com : terracotta, braise, sable, brique.
 * Toutes en « rouge ≥ vert ≥ bleu » (testé) : jamais de bleu ni de vert dans un avatar.
 */
const PALETTES: ReadonlyArray<{ from: string; to: string; accent: string }> = [
  { from: "#c24a1b", to: "#8c3010", accent: "#f5e3d8" }, // terracotta
  { from: "#d9692f", to: "#a8431c", accent: "#fbeadf" }, // terracotta clair
  { from: "#a8431c", to: "#6f2a10", accent: "#f0d9c8" }, // braise
  { from: "#b8683f", to: "#8a4526", accent: "#f3e4d3" }, // argile
  { from: "#c98b4f", to: "#9a5f2c", accent: "#f7ead6" }, // sable chaud
];

const MOTIFS: readonly MotifAvatar[] = ["orbite", "vagues", "facettes"];

/** Hash FNV-1a 32 bits, stable et déterministe. */
export function hashSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Style d'avatar déterministe à partir d'un seed (nom). */
export function avatarStyle(seed: string): AvatarStyle {
  const h = hashSeed(seed || "axion");
  const p = PALETTES[h % PALETTES.length]!;
  return {
    ...p,
    rotation: (h >>> 3) % 360,
    motif: MOTIFS[(h >>> 7) % MOTIFS.length]!,
  };
}
