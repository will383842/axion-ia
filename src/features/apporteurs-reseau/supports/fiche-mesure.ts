// Mesure des textes des fiches PDF : combien de lignes, donc quelle hauteur, avant le rendu. Module PUR (aucun
// react-pdf) : les briques s'en servent pour donner à chaque cadre la hauteur de son contenu, et les tests pour
// refuser tout débordement. L'estimation est volontairement PRUDENTE (les arrondis vont toujours vers plus haut) :
// elle peut laisser un souffle de blanc, jamais couper un texte.

/** Points par millimètre (72 / 25,4) : recopié ici pour ne pas importer le module de rendu. */
const PT = 72 / 25.4;

/** Largeur moyenne d'un signe, en « em » : Manrope courant, Manrope gras, Fraunces italique. */
// Mesuré sur les fichiers de police (moyenne par signe hors espace, texte français) : 0,48 / 0,51 / 0,47.
const LARGEUR_EM = { regulier: 0.48, gras: 0.51, serif: 0.47 } as const;
export type Graisse = keyof typeof LARGEUR_EM;

/** Marge de sécurité sur la largeur d'une ligne (1 = mesure exacte ; la marge est prise par les tests, en mm). */
const SECURITE = 1.0;

/** Nombre de lignes d'un texte dans `largeurMm` à `taillePt` ; les retours à la ligne (`\n`) comptent. */
export function nbLignes(
  texte: string,
  largeurMm: number,
  taillePt: number,
  graisse: Graisse = "regulier",
): number {
  const maxPt = largeurMm * PT;
  const signe = LARGEUR_EM[graisse] * taillePt * SECURITE;
  let total = 0;
  for (const para of texte.split("\n")) {
    const mots = para.split(/ +/).filter((x) => x !== "");
    if (mots.length === 0) {
      total += 1;
      continue;
    }
    let lignes = 1;
    let courant = 0;
    for (const mot of mots) {
      const w = mot.length * signe;
      const avecEspace = courant === 0 ? w : courant + 0.26 * taillePt + w;
      if (courant > 0 && avecEspace > maxPt) {
        lignes += 1;
        courant = w;
      } else {
        courant = avecEspace;
      }
    }
    total += lignes;
  }
  return total;
}

/** Hauteur (mm) d'un texte : lignes × corps × interligne. */
export function hauteurTexte(
  texte: string,
  largeurMm: number,
  taillePt: number,
  interligne: number,
  graisse: Graisse = "regulier",
): number {
  return (nbLignes(texte, largeurMm, taillePt, graisse) * taillePt * interligne) / PT;
}

/** Corps (pt) du grand mot d'une « mise en avant » : 26 pt, réduit pour tenir sur UNE ligne dans `largeurMm`. */
export function tailleGrand(grand: string, largeurMm: number, max = 26): number {
  const n = Math.max(grand.length, 1);
  // 0,58 em : chiffres et capitales du gras sont plus larges que la moyenne des lettres.
  const tenir = (largeurMm * PT) / (n * 0.58);
  return Math.floor(Math.min(max, tenir) * 2) / 2;
}
