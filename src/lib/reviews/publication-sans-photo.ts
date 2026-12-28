/**
 * Annonce « avis publié sans sa photo », portée par l'adresse de l'écran de modération, comme
 * `?erreur=`. Un code fixe, jamais un texte : l'écran choisit les mots.
 */
const PARAMETRE = "publie";
const VALEUR = "sans-photo";

export const TEXTE_PUBLIE_SANS_PHOTO =
  "L'avis est publié sans sa photo, refusée par l'antivirus. La photo reste conservée.";

export function estPublieSansPhoto(valeur: string | string[] | undefined): boolean {
  return valeur === VALEUR;
}

/**
 * Écran où revenir après une action réussie, ou `null` s'il n'y a pas à changer d'adresse.
 * L'annonce est posée quand la photo est écartée, et retirée à l'action suivante.
 */
export function retourApresAction(referer: string | null, photoEcartee: boolean): string | null {
  // L'action a déjà réussi : une adresse d'origine absente ou illisible ne la fait pas échouer.
  if (referer === null || !URL.canParse(referer)) return null;
  const url = new URL(referer);
  if (!photoEcartee && !url.searchParams.has(PARAMETRE)) return null;
  const retires = photoEcartee ? [PARAMETRE, "erreur"] : [PARAMETRE];
  const parametres = new URLSearchParams(
    [...url.searchParams].filter(([nom]) => !retires.includes(nom)),
  );
  if (photoEcartee) parametres.set(PARAMETRE, VALEUR);
  const recherche = parametres.toString();
  return `${url.pathname}${recherche ? `?${recherche}` : ""}`;
}
