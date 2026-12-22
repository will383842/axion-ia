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
const BRAND_SUFFIX = /\s*(?:\||—|–|-|·)\s*Axion-IA(?:\.com)?\s*$/i;

/**
 * G9-9 — même suffixe, mais tronqué en base à 60 signes : « … | Axio »,
 * « … | Axion-I », ou un séparateur « | » resté seul.
 */
const BRAND_SUFFIX_TRONQUE = /\s*(?:(?:\||—|–|-|·)\s*Axi(?:o(?:n(?:-I?)?)?)?|\|\s*(?:Ax?)?)\s*$/i;

/**
 * Le nom ENTIER du site en fin de titre : « … · Axion-IA.com ». Les formes courtes (« | Axion-IA ») ou coupées
 * restent des restes de gabarit, toujours retirées.
 */
const MARQUE_ENTIERE = /\s(?:\||—|–|-|·)\sAxion-IA\.com$/;

/**
 * Le fondateur : comme pour un logo, la marque fait partie du sujet de l'image. Ses titres méta sont écrits à la
 * main « Williams Jullin … · Axion-IA.com » (`content/galerie/textes-photos-fondateur.ts`) et gardent ce nom.
 */
const FONDATEUR = /\bWilliams Jullin\b/;

/**
 * Vrai si la marque finale est voulue : nom ENTIER, sur un logo ou sur une photo du fondateur dont le titre tient
 * sans coupe. L'enrichissement termine chaque titre méta par « | Axion-IA », logos compris : ce reste est retiré.
 */
function marqueVoulue(titre: string, logo: boolean): boolean {
  if (!MARQUE_ENTIERE.test(titre)) return false;
  return logo || (titre.length <= IMAGE_TITLE_MAX_LENGTH && FONDATEUR.test(titre));
}

/** Mot de liaison ou signe qui ne peut pas terminer un titre coupé. */
const FIN_ORPHELINE =
  /(?:\s+(?:de|des|du|et|ou|à|au|aux|la|le|les|un|une|en|pour|avec|sur|par|sans|[dl]['’]|[&+|/·—–-])|\s*[,;:])\s*$/i;

/** Retire les mots de liaison et signes restés en fin de texte après une coupe. */
export function retirerFinOrpheline(texte: string): string {
  let resultat = texte.trim();
  while (FIN_ORPHELINE.test(resultat)) resultat = resultat.replace(FIN_ORPHELINE, "").trim();
  return resultat;
}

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
 *   - suffixe « | Axion-IA » retiré, même tronqué (« | Axio »), sauf logos et photos du fondateur ;
 *   - doublons de mots/expressions adjacents supprimés ;
 *   - coupé à ~60 signes sur une frontière de mot, sans mot de liaison final.
 */
export function cleanImageTitle(titre: string, options: { logo?: boolean } = {}): string {
  // Règle unique (audit 22/12/2026, lot 8) : pas de marque dans le titre d'une image,
  // sauf quand elle fait partie du sujet : les logos, et les photos du fondateur.
  const net = normaliser(titre);
  const sansSuffixe = marqueVoulue(net, options.logo ?? false)
    ? net
    : net.replace(BRAND_SUFFIX, "").replace(BRAND_SUFFIX_TRONQUE, "").trim();
  const mots = retirerDoublons(sansSuffixe.split(" ").filter(Boolean));
  let resultat = mots.join(" ");

  if (resultat.length > IMAGE_TITLE_MAX_LENGTH) {
    const tranche = resultat.slice(0, IMAGE_TITLE_MAX_LENGTH + 1);
    const derniereEspace = tranche.lastIndexOf(" ");
    resultat = retirerFinOrpheline(
      derniereEspace > 0
        ? tranche.slice(0, derniereEspace)
        : resultat.slice(0, IMAGE_TITLE_MAX_LENGTH),
    );
  }

  return resultat;
}
