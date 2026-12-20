import { COULEURS_MARQUE } from "@/lib/brand/couleurs-marque";
import { jetonsFiche } from "@/lib/equipe/palette";

import { type IdentiteCarte, formaterTelephone, lignesCoupees } from "../carte-visite";
import { type ClePalette, PALETTES_CARTE } from "../carte-visite-palettes";
import { PHRASE_CLIENT, PHRASE_QR_EN_LIGNE, PHRASE_QR_HORS_LIGNE } from "./fiches/commun";
import { mentionApporteur } from "./mention";
import type { FicheTextes } from "./types";

/**
 * Le MODÈLE d'une fiche : pur, sans base ni rendu. Quatre champs de la personne (prénom, nom, téléphone,
 * e-mail) et l'adresse du QR passée par l'appelant ; rien d'autre n'entre.
 */

/**
 * L'identité Axion-IA.com : IDENTIQUE sur toutes les fiches, quelle que soit la palette de la personne.
 * Les jetons de `COULEURS_MARQUE` d'abord ; les couleurs de décor (safran, braise, corail, encre) sont les
 * `--color-pep-*` et le noir de la maquette (parité testée avec `globals.css`).
 */
export const IDENTITE_FICHE = {
  brique: COULEURS_MARQUE.terracotta,
  briqueFoncee: COULEURS_MARQUE["terracotta-deep"],
  mocha: COULEURS_MARQUE.mocha,
  ivoire: COULEURS_MARQUE.bg,
  ivoireClair: COULEURS_MARQUE["mocha-fg"],
  sable: COULEURS_MARQUE.sand,
  peche: COULEURS_MARQUE["terracotta-soft"],
  papier: COULEURS_MARQUE.paper,
  texte: COULEURS_MARQUE.fg,
  texteDoux: COULEURS_MARQUE["fg-soft"],
  safran: PALETTES_CARTE.neutre.sol,
  miel: PALETTES_CARTE.neutre.solc,
  corail: PALETTES_CARTE.neutre.clair,
  braise: "#ff5a1f",
  mandarine: "#ff8a4c",
  encre: "#14100e",
} as const;

/**
 * Palette « impression » (SPEC-IMPRESSION-VISTAPRINT § 5) : les trois oranges vifs de l'écran, plus mats sur
 * papier. Appliquée au SEUL PDF (à valider sur épreuve) : `IDENTITE_FICHE` et le site restent inchangés.
 */
export const PALETTE_IMPRESSION: Readonly<Record<string, string>> = {
  "#ff5a1f": "#f05a28",
  "#ff8a4c": "#f58b4f",
  "#ffb000": "#fdb515",
};

/** Le code d'impression d'une couleur d'écran (inchangé s'il n'y a pas de correspondance). */
export function versImpression(hex: string): string {
  return PALETTE_IMPRESSION[hex.toLowerCase()] ?? hex;
}

export interface CouleursFiche {
  /** Mots d'accent en italique des titres de bloc, liseré, étiquette de la pastille. */
  accent: string;
  /** Texte sur l'étiquette de la pastille. */
  surAccent: string;
  /** Carte douce (étape 1 de la bande, tuiles claires). */
  carteDouce: string;
  /** Pastilles des coordonnées. */
  pastille: string;
  /** Titre « Votre contact » et libellé du QR (sur mocha). */
  contactTitre: string;
  /** Liseré inférieur du hero : seulement avec une palette de personne. */
  liseré: string | null;
}

/** La palette de la personne ne change QUE ces éléments ; le reste est `IDENTITE_FICHE`. */
export function couleursFiche(cle: ClePalette): CouleursFiche {
  if (cle === "neutre") {
    const j = jetonsFiche(null);
    return {
      accent: j.accent,
      surAccent: IDENTITE_FICHE.encre,
      carteDouce: IDENTITE_FICHE.papier,
      pastille: IDENTITE_FICHE.mandarine,
      contactTitre: IDENTITE_FICHE.papier,
      liseré: null,
    };
  }
  const j = jetonsFiche(cle);
  return {
    accent: j.accent,
    surAccent: IDENTITE_FICHE.papier,
    carteDouce: j["accent-doux"],
    pastille: PALETTES_CARTE[cle].clair,
    contactTitre: PALETTES_CARTE[cle].clair,
    liseré: j.accent,
  };
}

export interface ModeleFiche {
  textes: FicheTextes;
  nomLignes: string[];
  tailleNom: number;
  telephone: string | null;
  email: { lignes: string[]; taille: number };
  mention: string;
  libelleQr: string;
  /** « Scannez le code : vous arrivez sur ma page, d'où vous réservez » (page en ligne) ou le repli. */
  phraseQr: string;
  urlQr: string;
  cle: ClePalette;
  couleurs: CouleursFiche;
  /**
   * Version CLIENT sans apporteur (pièce jointe du questionnaire avant audit) : ni nom, ni téléphone, ni
   * e-mail, ni QR, ni phrase de statut. Faux par défaut : le mode apporteur est inchangé.
   */
  sansApporteur: boolean;
}

/**
 * Adresse passée au calcul de GÉOMÉTRIE du QR (hauteurs) quand il n'y a pas d'apporteur : elle ne sert QU'AUX
 * calculs de hauteur et n'est jamais dessinée (`QRCode.create("")` planterait).
 */
export const URL_QR_GEOMETRIE = "https://axion-ia.com";

export interface ContexteFiche {
  palette: ClePalette;
  accord: "f" | "m";
  urlQr: string;
  /** La page publique de la personne est en ligne (défaut : oui) : le QR y mène ; sinon, à l'accueil. */
  pageEnLigne?: boolean;
}

/** « Prénom NOM », une ou deux lignes ; le corps (pt) baisse avec la longueur. Jamais tronqué. */
export function nomAffiche(identite: Pick<IdentiteCarte, "prenom" | "nom">): {
  lignes: string[];
  taille: number;
} {
  const complet = `${identite.prenom.trim()} ${identite.nom.trim().toLocaleUpperCase("fr-FR")}`;
  const lignes = lignesCoupees(complet, 34);
  const max = Math.max(...lignes.map((l) => l.length));
  return { lignes, taille: max <= 24 ? 20 : 16 };
}

/** 12 pt ; 10 pt au-delà de 32 signes ; coupé à « @ » sur deux lignes au-delà de 44. */
export function emailAffiche(brut: string): { lignes: string[]; taille: number } {
  const e = brut.trim();
  if (e.length > 44) {
    const a = e.indexOf("@");
    if (a > 0) return { lignes: [e.slice(0, a), e.slice(a)], taille: 10 };
  }
  return { lignes: [e], taille: e.length > 32 ? 10 : 12 };
}

export function modeleFiche(
  textes: FicheTextes,
  identite: IdentiteCarte,
  ctx: ContexteFiche,
): ModeleFiche {
  const nom = nomAffiche(identite);
  return {
    textes,
    nomLignes: nom.lignes,
    tailleNom: nom.taille,
    telephone: formaterTelephone(identite.telephone),
    email: emailAffiche(identite.email),
    mention: mentionApporteur(ctx.accord),
    libelleQr: "Scannez pour me joindre",
    phraseQr:
      ctx.pageEnLigne === false ? PHRASE_QR_HORS_LIGNE : (textes.phraseQr ?? PHRASE_QR_EN_LIGNE),
    urlQr: ctx.urlQr,
    cle: ctx.palette,
    couleurs: couleursFiche(ctx.palette),
    sansApporteur: false,
  };
}

/**
 * Le modèle d'une fiche en VERSION CLIENT : identité « Axion-IA.com », palette neutre, aucune coordonnée de
 * personne, aucune mention, aucun libellé de QR. `urlQr` ne sert qu'aux calculs de hauteur.
 */
export function modeleFicheClient(textes: FicheTextes): ModeleFiche {
  return {
    textes,
    nomLignes: ["Axion-IA.com"],
    tailleNom: 20,
    telephone: null,
    email: { lignes: ["axion-ia.com"], taille: 12 },
    mention: "",
    libelleQr: "",
    phraseQr: PHRASE_CLIENT,
    urlQr: URL_QR_GEOMETRIE,
    cle: "neutre",
    couleurs: couleursFiche("neutre"),
    sansApporteur: true,
  };
}
