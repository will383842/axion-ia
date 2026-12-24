/**
 * O8-1 : tri rapide AVANT la garde de doublon du site. Ne décide rien : écarte seulement les paires
 * pour lesquelles `detecterDoublonSujet` (sans mot-clé) ne PEUT PAS répondre, pour que le relevé
 * reste rapide sur un millier d'articles. Conditions nécessaires des deux règles de la garde :
 *  - titre proche : une retouche change au plus deux paires de lettres voisines, donc la distance
 *    d'édition vaut au moins la moitié de l'écart entre les paires des deux titres ;
 *  - mêmes mots (au moins quatre, Jaccard 0,75) : au moins trois mots de plus de 3 lettres en commun.
 */
import {
  normaliserSujet,
  SEUIL_TITRE_PROCHE,
} from "../adaptateur/axion-server-content-gen-quality-garde-doublon-sujet";

const CASES = 256;
const MOTS_COMMUNS_AU_MOINS = 3;

export interface Empreinte {
  readonly norme: string;
  readonly longueur: number;
  readonly paires: Int32Array;
  readonly motsTitre: ReadonlySet<string>;
  readonly motsSlug: ReadonlySet<string>;
}

const mots = (t: string): ReadonlySet<string> =>
  new Set(
    normaliserSujet(t)
      .split(" ")
      .filter((m) => m.length > 3),
  );

export function empreinteSujet(titre: string, slug: string): Empreinte {
  const bas = titre.toLowerCase().trim();
  // Deux paires dans la même case ne font que baisser l'écart : le tri reste prudent.
  const paires = new Int32Array(CASES);
  for (let i = 1; i < bas.length; i += 1) {
    paires[(bas.charCodeAt(i - 1) * 31 + bas.charCodeAt(i)) % CASES]! += 1;
  }
  return {
    norme: normaliserSujet(titre),
    longueur: bas.length,
    paires,
    motsTitre: mots(titre),
    motsSlug: mots(slug),
  };
}

function communs(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  let n = 0;
  for (const m of a) if (b.has(m)) n += 1;
  return n;
}

export function peutDoubler(sujet: Empreinte, autre: Empreinte): boolean {
  if (sujet.norme === autre.norme) return true;
  let enPlus = 0;
  let enMoins = 0;
  for (let i = 0; i < CASES; i += 1) {
    const ecart = sujet.paires[i]! - autre.paires[i]!;
    if (ecart > 0) enPlus += ecart;
    else enMoins -= ecart;
  }
  const max = Math.max(sujet.longueur, autre.longueur);
  if (max === 0 || 1 - Math.ceil(Math.max(enPlus, enMoins) / 2) / max >= SEUIL_TITRE_PROCHE)
    return true;
  return (
    communs(sujet.motsTitre, autre.motsTitre) >= MOTS_COMMUNS_AU_MOINS ||
    communs(sujet.motsTitre, autre.motsSlug) >= MOTS_COMMUNS_AU_MOINS
  );
}
