/**
 * Lecture BORNÉE d'un plan du site (P-sitemap-1, P-sitemap-2) : en temps (l'appelant passe un signal) ET en
 * taille. Le corps est lu morceau par morceau et la lecture s'arrête dès `maxOctets` : un plan démesuré (ou une
 * réponse inattendue) ne se charge jamais en entier dans la mémoire du worker. `r.text()` suivi d'un `slice`
 * ne bornait rien : tout le corps était déjà lu.
 */

/**
 * Au-dessus des 50 Mo de Google : un plan plus gros est lu jusqu'ici, et sa mesure dépasse donc la limite
 * (alerte « urgent ») au lieu de se taire.
 */
export const OCTETS_LECTURE_MAX = 64 * 1024 * 1024;

/** Texte UTF-8 des `maxOctets` premiers octets du corps ; le reste n'est jamais téléchargé. */
export async function texteBorne(
  r: Response,
  maxOctets: number = OCTETS_LECTURE_MAX,
): Promise<string> {
  if (!r.body) return "";
  const lecteur = r.body.getReader();
  const decodeur = new TextDecoder("utf-8");
  let lus = 0;
  let texte = "";
  for (;;) {
    const { done, value } = await lecteur.read();
    if (done) break;
    const reste = maxOctets - lus;
    const morceau = value.byteLength > reste ? value.subarray(0, reste) : value;
    lus += morceau.byteLength;
    texte += decodeur.decode(morceau, { stream: true });
    if (lus >= maxOctets) {
      await lecteur.cancel().catch(() => undefined);
      break;
    }
  }
  return texte + decodeur.decode();
}

/** Libère une réponse dont on ne lit pas le corps (sinon la connexion reste tenue jusqu'au ramasse-miettes). */
export async function abandonner(r: Response): Promise<void> {
  await r.body?.cancel().catch(() => undefined);
}
