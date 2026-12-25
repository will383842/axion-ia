/**
 * Charte v2 (refonte 2027) — typographie, espaces et géométrie des PDF.
 *
 * A4, marges de 18 mm, corps 10,5 pt, légendes jamais sous 8 pt, Manrope 800 en titre
 * (`polices.ts` l'enregistre en plus des graisses de `fonts.ts`). Maquette de référence :
 * `refonte-2027/42-pdf/maquette-chassis.html` + `chassis.css`.
 *
 * Les tailles sont en POINTS (unité de `@react-pdf/renderer`), les longueurs de la maquette en mm
 * converties par `mm()`.
 */

/** Millimètres → points. */
export function mm(valeur: number): number {
  return Math.round(((valeur * 72) / 25.4) * 100) / 100;
}

export const CHARTE2_TYPO = {
  police: "Manrope",
  /** Titre en italique (un seul mot par titre, cf. charte) : Fraunces italique, déjà enregistrée. */
  policeAccent: "Fraunces",
  graisses: { normale: 400, moyenne: 500, grasse: 700, extra: 800 },
  corps: { taille: 10.5, interligne: 1.45 },
  /** Texte de tableau et de champs. */
  courant: { taille: 10 },
  /** Libellés de colonne et de champ. */
  libelle: { taille: 9 },
  /** Légendes, mentions : jamais sous 8 pt. */
  legende: { taille: 8 },
  pied: { taille: 8, interligne: 1.35 },
  surTitre: { taille: 8, interlettrage: 0.5 },
  titre1: { taille: 23, interligne: 1.05, interlettrage: -0.69 },
  titre2: { taille: 12, interlettrage: -0.12 },
  titre3: { taille: 10.5 },
  titreCouverture: { taille: 30, interligne: 1.05, interlettrage: -0.9 },
  montantTotal: { taille: 13 },
} as const;

/** Taille minimale admise pour tout texte imprimé (en pt). */
export const TAILLE_MINIMALE_PT = 8;

export const CHARTE2_ESPACES = {
  margeCote: mm(18),
  margeHaut: mm(10),
  /** Réserve du bas : contient le pied, même sur `CHARTE2_PIED.lignesMax` lignes. */
  basReserve: mm(30),
  ecartBlocs: mm(2.8),
  rayonCarte: mm(3),
  rayonTotal: mm(2.5),
  rayonPastille: 99,
  carteV: mm(2.5),
  carteH: mm(4),
  /** Filet brique sous l'en-tête (1,2 mm). */
  filetEntete: mm(1.2),
  /** Hauteur du logo en en-tête (13 mm). */
  hauteurLogo: mm(13),
} as const;

/**
 * Liseré brique des encadrés : 4 px (= 3 pt, 1 px = 0,75 pt). Posé comme une bande pleine à gauche
 * d'un bloc dont seuls les angles de droite sont arrondis : @react-pdf n'accepte pas une bordure
 * d'un seul côté sur un bloc arrondi.
 */
export const LISERE_ENCADRE_PT = 3;

export const CHARTE2_PIED = {
  bas: mm(7),
  filet: 0.85,
  espaceHaut: mm(2),
  espaceEntreLignes: 1,
  lignesMax: 4,
} as const;
