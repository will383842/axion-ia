import "server-only";

import { readFileSync } from "node:fs";
import { join } from "node:path";

import { mesureurTtf, type Mesureur } from "../reseaux/rendu/mesure";
import { CHAMPS, type ChampTexte, type Gabarit, type ModeleFlyer } from "./modele";

const MM_EN_PT = 72 / 25.4;
const POLICES = { 700: "Manrope-Bold.ttf", 800: "Manrope-ExtraBold.ttf" } as const;
type Graisse = keyof typeof POLICES;
const mesureurs = new Map<Graisse, Mesureur>();

const mesurer = (texte: string, corps: number, lettrageEm: number, graisse: Graisse): number => {
  let m = mesureurs.get(graisse);
  if (!m) {
    m = mesureurTtf(readFileSync(join(process.cwd(), "public", "fonts", POLICES[graisse])));
    mesureurs.set(graisse, m);
  }
  return m(texte, corps, lettrageEm);
};

/** Chaque signe et son départ (pt) : le dessin SVG de react-pdf ignore l'interlettrage. */
export const signesPoses = (
  texte: string,
  corps: number,
  lettrageEm: number,
): { signe: string; x: number }[] =>
  Array.from(texte).map((signe, i, tous) => ({
    signe,
    x: mesurer(tous.slice(0, i).join(""), corps, lettrageEm, CHAMPS.telephone.graisse),
  }));

/** Le corps (pt) d'une ligne : celui de la maquette, réduit seulement si le texte dépassait sa largeur. */
function ajuster(texte: string, champ: ChampTexte): number {
  const largeur = mesurer(texte, champ.corpsPt, champ.lettrageEm, champ.graisse);
  const permise = champ.largeur * MM_EN_PT;
  return largeur <= permise
    ? champ.corpsPt
    : Math.floor((champ.corpsPt * permise * 10) / largeur) / 10;
}

export interface CorpsFlyer {
  readonly nom: number;
  readonly telephone: number;
}

export function corpsDe(m: ModeleFlyer, champs: Gabarit["champs"] = CHAMPS): CorpsFlyer {
  return {
    nom: ajuster(m.nom, champs.nom),
    telephone: ajuster(m.telephone, champs.telephone),
  };
}
