// Familles de couleurs d'une personne (charte § 5.1, v4) : UNE seule table pour les rendus hors Tailwind
// (image de partage, et tout rendu qui a besoin des valeurs brutes). Le choix suit l'accord de la fiche
// (`accordDe`), jamais le prénom : « elle » prune/or, « lui » vert/anis, accord non précisé = brique/safran.
import type { Accord } from "./types";

export interface FamilleCouleurs {
  /** Couleur principale (halo bas gauche). */
  g1: string;
  /** Couleur secondaire (halo haut droit). */
  g2: string;
  /** Aplat dégradé de la moitié droite (valeur CSS `background`). */
  fond: string;
  /** Couleur « or » : pastille, cachet. */
  or: string;
  /** Soleil (dégradé radial). */
  sol: string;
  /** Les trois arches de couleur. */
  ar: readonly [string, string, string];
  /** Souligné à la main du prénom. */
  sou: string;
}

// hex-ok: rendu hors Tailwind ; valeurs de la charte (§ 5.1 et § 5.2), maquette v4-mixte validée le 14/12/2026.
const ELLE: FamilleCouleurs = {
  g1: "#8c1d5e", // hex-ok: prune
  g2: "#ff5a1f", // hex-ok: braise
  fond: "linear-gradient(135deg,#2a0d22,#8c1d5e 62%,#a3306f)", // hex-ok: nuit prune → prune
  or: "#e5a419", // hex-ok: or
  sol: "radial-gradient(#f2c867,#e5a419 72%)", // hex-ok: or clair → or
  ar: ["#ffcfb0", "#fbeccb", "#d97bb0"], // hex-ok: pêche vive, or pâle, prune claire
  sou: "#ff8f6b", // hex-ok: braise douce
};

const LUI: FamilleCouleurs = {
  g1: "#1c5b38", // hex-ok: vert profond
  g2: "#bcc93c", // hex-ok: anis
  fond: "linear-gradient(135deg,#0e2217,#1c5b38 62%,#256e46)", // hex-ok: nuit forêt → vert
  or: "#bcc93c", // hex-ok: anis
  sol: "radial-gradient(#d6df7a,#bcc93c 72%)", // hex-ok: anis clair → anis
  ar: ["#d4efb4", "#eef2c4", "#6fbf8c"], // hex-ok: lime, anis pâle, vert clair
  sou: "#d6df7a", // hex-ok: anis clair
};

const NEUTRE: FamilleCouleurs = {
  g1: "#b23f16", // hex-ok: brique
  g2: "#ffb000", // hex-ok: safran
  fond: "linear-gradient(135deg,#8c3010,#b23f16 60%,#c24a1b)", // hex-ok: brique foncée → brique
  or: "#ffb000", // hex-ok: safran
  sol: "radial-gradient(#ffd27a,#ffb000 72%)", // hex-ok: jaune clair → safran
  ar: ["#ffcfb0", "#d4efb4", "#b0174a"], // hex-ok: pêche vive, lime, framboise
  sou: "#ff5a1f", // hex-ok: braise
};

/** Famille de couleurs d'après l'accord de la fiche (« n » : accord non précisé). */
export function familleDePersonne(accord: Accord): FamilleCouleurs {
  return accord === "f" ? ELLE : accord === "m" ? LUI : NEUTRE;
}
