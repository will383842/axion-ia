// G2 (Will, décision D1) — titre de page d'une image de la galerie.
//
// Un titre de galerie est un titre d'ENTRÉE, pas une bannière : il doit tenir
// en ~60 signes, ne pas répéter un mot ou une expression déjà écrite, et ne
// pas porter de suffixe technique de gabarit (« | Axion-IA »). Ces trois
// règles sont appliquées ici, à un seul endroit, pour que `<title>` et `<h1>`
// ne puissent pas diverger.

/** Longueur cible d'un titre de page (repère SEO : ~60 signes). */
export const IMAGE_TITLE_MAX_LENGTH = 60;

/**
 * Suffixe de gabarit retiré en fin de titre. Axion-IA reste le nom du site,
 * il n'a pas à être concaténé au titre de chaque image.
 */
const BRAND_SUFFIX = /\s*(?:\||—|–|-|·)\s*Axion-IA\s*$/i;

/** Espaces multiples, insécables et sauts de ligne → une seule espace. */
function normaliser(texte: string): string {
  return texte.replace(/\s+/g, " ").trim();
}

/** Clé de comparaison : casse et ponctuation neutralisées. */
function cle(mot: string): string {
  return mot.toLocaleLowerCase("fr").replace(/[.,;:!?«»"'’()\[\]]/g, "");
}

/**
 * Retire les séquences adjacentes identiques (1 à 4 mots).
 * « Image IA générée Image IA générée » → « Image IA générée ».
 */
function retirerDoublons(mots: string[]): string[] {
  for (let taille = 4; taille >= 1; taille--) {
    let i = 0;
    while (i + taille * 2 <= mots.length) {
      let identique = true;
      for (let k = 0; k < taille; k++) {
        if (cle(mots[i + k] ?? "") !== cle(mots[i + taille + k] ?? "")) {
          identique = false;
          break;
        }
      }
      if (identique) {
        mots.splice(i + taille, taille);
      } else {
        i++;
      }
    }
  }
  return mots;
}

/**
 * Titre propre pour `<title>` et `<h1>` :
 *   - espaces normalisés ;
 *   - suffixe « | Axion-IA » retiré ;
 *   - doublons de mots/expressions adjacents supprimés ;
 *   - coupé à ~60 signes sur une frontière de mot.
 */
export function cleanImageTitle(titre: string): string {
  const sansSuffixe = normaliser(titre).replace(BRAND_SUFFIX, "").trim();
  const mots = retirerDoublons(sansSuffixe.split(" ").filter(Boolean));
  let resultat = mots.join(" ");

  if (resultat.length > IMAGE_TITLE_MAX_LENGTH) {
    const tranche = resultat.slice(0, IMAGE_TITLE_MAX_LENGTH + 1);
    const derniereEspace = tranche.lastIndexOf(" ");
    resultat = (
      derniereEspace > 0
        ? tranche.slice(0, derniereEspace)
        : resultat.slice(0, IMAGE_TITLE_MAX_LENGTH)
    ).trim();
  }

  return resultat;
}
