import "server-only";

import { readFileSync } from "node:fs";
import { join } from "node:path";

import { mesureurTtf, type Mesureur } from "../reseaux/rendu/mesure";
import { CHAMPS, type ModeleFlyer } from "./modele";

const MM_EN_PT = 72 / 25.4;
let mesureur: Mesureur | null = null;

const mesurer = (texte: string, corps: number, lettrageEm: number): number => {
  mesureur ??= mesureurTtf(
    readFileSync(join(process.cwd(), "public", "fonts", "Manrope-ExtraBold.ttf")),
  );
  return mesureur(texte, corps, lettrageEm);
};

/** Chaque signe et son départ (pt) : le dessin SVG de react-pdf ignore l'interlettrage. */
export const signesPoses = (
  texte: string,
  corps: number,
  lettrageEm: number,
): { signe: string; x: number }[] =>
  Array.from(texte).map((signe, i, tous) => ({
    signe,
    x: mesurer(tous.slice(0, i).join(""), corps, lettrageEm),
  }));

/** Le corps (pt) d'une ligne : celui de la maquette, réduit seulement si le texte toucherait le QR. */
function ajuster(texte: string, corps: number, largeurMm: number, lettrageEm = 0): number {
  const largeur = mesurer(texte, corps, lettrageEm);
  const permise = largeurMm * MM_EN_PT;
  return largeur <= permise ? corps : Math.floor((corps * permise * 10) / largeur) / 10;
}

export interface CorpsFlyer {
  readonly nom: number;
  readonly telephone: number;
}

export function corpsDe(m: ModeleFlyer): CorpsFlyer {
  return {
    nom: ajuster(m.nom, CHAMPS.nom.corpsPt, CHAMPS.nom.largeur),
    telephone: ajuster(
      m.telephone,
      CHAMPS.telephone.corpsPt,
      CHAMPS.telephone.largeur,
      CHAMPS.telephone.lettrageEm,
    ),
  };
}
