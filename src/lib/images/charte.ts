/**
 * Les couleurs, le nom et les familles de la charte pour les IMAGES publiques.
 *
 * Source : docs/charte/CHARTE-AXION-IA-COM.md (§ 0, 4, 5.1, 5.2, 5.5). C'est le SEUL fichier du
 * module qui porte des codes hexadécimaux : tout le reste importe d'ici (verrouillé par
 * `__tests__/aucun-tiers.spec.ts`).
 *
 * ⚠️ AUCUN import de `@/env`, `@/lib/brand`, `@/lib/site-url` dans ce module : l'audit GSC du
 * 2026-05-18 a coûté un 502 en production pour un import de ce genre (cf. `src/lib/og-format.ts`).
 * Le nom de la marque est donc écrit EN DUR ici, jamais lu dans `BRAND.name` (qui vaut encore
 * « Axion-IA.com », sans « .com », tant que la bascule du § 0 n'est pas faite).
 */
import { COULEURS_MARQUE, type JetonCouleurMarque } from "../brand/couleurs-marque";

/** Règle d'or (§ 0) : toujours « Axion-IA.com ». Écrit en dur, jamais lu ailleurs. */
export const NOM_MARQUE = "Axion-IA.com";

/** Socle de la charte, miroir de `globals.css`, SANS le bleu `primary*` (« jamais une couleur de marque »). */
export type JetonSocle = Exclude<JetonCouleurMarque, `primary${string}`>;
export const COULEURS_SOCLE = Object.fromEntries(
  Object.entries(COULEURS_MARQUE).filter(([cle]) => !cle.startsWith("primary")),
) as Record<JetonSocle, string>;

// hex-ok: l'image est rendue hors Tailwind ; valeurs de la charte (§ 4, § 5), seul endroit du module.
export const IVOIRE = "#faf8f3"; // hex-ok: ivoire, fond de page
export const IVOIRE_CHAUD = "#f7f3ea"; // hex-ok: texte clair sur sombre
export const SABLE = "#f0e9da"; // hex-ok: sable
export const SABLE_PROFOND = "#e6dcc4"; // hex-ok: sable profond
export const PECHE = "#f5e3d8"; // hex-ok: pêche
export const MOCHA = "#2a2520"; // hex-ok: mocha, fond sombre
export const MOCHA_DOUX = "#3d362f"; // hex-ok: mocha doux
export const ENCRE = "#14100e"; // hex-ok: encre, fond le plus sombre
export const TEXTE = "#1a1815"; // hex-ok: texte principal
export const TEXTE_DOUX = "#524b41"; // hex-ok: texte secondaire sur clair
export const GRIS_SUR_MOCHA = "#b5aa9c"; // hex-ok: texte secondaire sur mocha
export const BRIQUE = "#b23f16"; // hex-ok: LA couleur de marque
export const BRIQUE_FONCE = "#8c3010"; // hex-ok: brique foncé
export const CORAIL = "#eb8560"; // hex-ok: brique sur fond sombre
export const BRAISE = "#ff5a1f"; // hex-ok: décor seulement
export const SAFRAN = "#ffb000"; // hex-ok: cachets, pastilles
export const JAUNE_CLAIR = "#ffd27a"; // hex-ok: cœur du soleil
export const PECHE_VIVE = "#ffcfb0"; // hex-ok: cartes douces « elle »
export const LIME = "#d4efb4"; // hex-ok: cartes douces « lui »
export const BLANC = "#ffffff"; // hex-ok: pilule du logo, papier
export const FRAMBOISE = "#b0174a"; // hex-ok: framboise
export const ORANGE_DEGRADE = "#ff8a1f"; // hex-ok: milieu du dégradé braise → safran (image du fondateur)

export type NomFamille = "elle" | "lui" | "neutre";

/** § 5.1 : une personne porte UNE famille. `neutre` = brique + safran (§ 5.2). */
export interface Famille {
  /** Couleur de base (foncée) : fond d'aplat, texte sur clair. */
  base: string;
  /** Version claire : texte d'accent sur fond sombre. */
  claire: string;
  /** Pâle : fond de carte. */
  pale: string;
  /** Deuxième couleur de la famille (or, anis ou safran), en fond. */
  second: string;
  /** Deuxième couleur, version claire : texte sur fond sombre. */
  secondClaire: string;
  /** Sombre de famille, pour dégradés. */
  nuit: string;
}

export const FAMILLES: Record<NomFamille, Famille> = {
  elle: {
    base: "#8c1d5e", // hex-ok: prune
    claire: "#d97bb0", // hex-ok: prune claire
    pale: "#f6dcea", // hex-ok: prune pâle
    second: "#e5a419", // hex-ok: or
    secondClaire: "#f2c867", // hex-ok: or clair
    nuit: "#2a0d22", // hex-ok: nuit prune
  },
  lui: {
    base: "#1c5b38", // hex-ok: vert profond
    claire: "#6fbf8c", // hex-ok: vert clair
    pale: "#d9ecdf", // hex-ok: vert pâle
    second: "#bcc93c", // hex-ok: anis
    secondClaire: "#d6df7a", // hex-ok: anis clair
    nuit: "#0e2217", // hex-ok: nuit forêt
  },
  neutre: {
    base: BRIQUE,
    claire: CORAIL,
    pale: PECHE,
    second: SAFRAN,
    secondClaire: JAUNE_CLAIR,
    nuit: ENCRE,
  },
};

/** § 5.5 : palette du fondateur, une seule page et son image de partage. */
export const FONDATEUR = {
  terracotta: "#9a3412", // hex-ok: terracotta du fondateur
  or: "#c9a227", // hex-ok: doré, sur nuit seulement
  nuit: "#1c1917", // hex-ok: nuit du fondateur
} as const;

/** § 5.2 : une touche vive ou douce, choisie selon la rubrique. */
export interface Touche {
  /** Aplat vif (décor, pastille avec texte encre dessus). */
  aplat: string;
  /** Couleur de texte lisible (≥ 4,5:1) sur ivoire. */
  surIvoire: string;
  /** Couleur de texte lisible (≥ 4,5:1) sur mocha et encre. */
  surSombre: string;
  /** Fond doux du panneau visuel. */
  doux: string;
  /** Deux couleurs d'accompagnement pour les formes. */
  formes: readonly [string, string];
}

export const TOUCHES = {
  brique: {
    aplat: BRIQUE,
    surIvoire: BRIQUE,
    surSombre: CORAIL,
    doux: PECHE,
    formes: [SAFRAN, PECHE_VIVE],
  },
  safran: {
    aplat: SAFRAN,
    surIvoire: BRIQUE_FONCE,
    surSombre: SAFRAN,
    doux: "#fbeccb", // hex-ok: or doux
    formes: [BRIQUE, JAUNE_CLAIR],
  }, // hex-ok: or doux
  framboise: {
    aplat: "#ff4f7b", // hex-ok: framboise vif
    surIvoire: "#b0174a", // hex-ok: framboise
    surSombre: "#ff4f7b", // hex-ok: framboise vif
    doux: "#ffe3ea", // hex-ok: framboise doux
    formes: ["#b0174a", SAFRAN], // hex-ok: framboise
  },
  mandarine: {
    aplat: "#ff7a1a", // hex-ok: mandarine vif
    surIvoire: "#b34200", // hex-ok: mandarine
    surSombre: "#ff8a4c", // hex-ok: mandarine vive
    doux: "#ffe9d2", // hex-ok: mandarine douce
    formes: [BRIQUE, JAUNE_CLAIR],
  },
  ocre: {
    aplat: "#e5a419", // hex-ok: or (l'ocre #b06a12 ne passe 4,5:1 nulle part, § 5.4)
    surIvoire: "#7d4a0a", // hex-ok: ocre foncé
    surSombre: "#f2c867", // hex-ok: or clair
    doux: "#f6e7cf", // hex-ok: ocre doux
    formes: [BRIQUE, JAUNE_CLAIR],
  },
  vert: {
    aplat: "#1c5b38", // hex-ok: vert profond (§ 5.1)
    surIvoire: "#1c5b38", // hex-ok: vert profond, 7,60:1 sur ivoire
    surSombre: "#6fbf8c", // hex-ok: vert clair, 6,87:1 sur mocha
    doux: "#d9ecdf", // hex-ok: vert pâle
    formes: ["#bcc93c", "#6fbf8c"], // hex-ok: anis, vert clair
  },
  braise: {
    aplat: BRAISE,
    surIvoire: BRIQUE,
    surSombre: BRAISE,
    doux: PECHE_VIVE,
    formes: [SAFRAN, ENCRE],
  },
} as const satisfies Record<string, Touche>;

export type NomTouche = keyof typeof TOUCHES;

/** Rubriques éditoriales → touche (§ 5.2). Une rubrique inconnue retombe sur « generale ». */
export const RUBRIQUES = [
  "generale",
  "formation",
  "audit",
  "automatisation",
  "conseil",
  "metiers",
  "actualite",
  "ressources",
  "evenements",
] as const;
export type Rubrique = (typeof RUBRIQUES)[number];

export const TOUCHE_PAR_RUBRIQUE: Record<Rubrique, NomTouche> = {
  generale: "brique",
  formation: "framboise",
  audit: "mandarine",
  automatisation: "braise",
  conseil: "ocre",
  metiers: "safran",
  actualite: "framboise",
  ressources: "mandarine",
  evenements: "safran",
};

export const LIBELLE_RUBRIQUE: Record<Rubrique, string | null> = {
  generale: null,
  formation: "Formation",
  audit: "Audit",
  automatisation: "Automatisation",
  conseil: "Conseil",
  metiers: "Métiers",
  actualite: "Actualité",
  ressources: "Ressources",
  evenements: "Événement",
};

export const PHRASE_EQUIPE = "Une équipe partout en France";
