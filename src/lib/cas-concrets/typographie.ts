/**
 * Espaces insécables des contenus enrichis : la ponctuation double, les guillemets, « % » et « € » ne passent jamais
 * seuls à la ligne. Module PUR, appliqué au chargement (`validerEnrichis`) : page, cartes et JSON-LD lisent le même
 * texte. Les fichiers copiés gardent leurs espaces ordinaires.
 *
 * U+00A0 et non l'espace fine U+202F : l'interlettrage négatif des titres (`.p27-h`) fait disparaître la fine.
 */
const NBSP = String.fromCharCode(0xa0);

/** Remplace des espaces existantes, n'en ajoute jamais (une adresse « https://… » reste intacte). */
export function espacesInsecables(texte: string): string {
  return texte
    .replace(/ ([;:!?»])/g, `${NBSP}$1`)
    .replace(/« /g, `«${NBSP}`)
    .replace(/(\d) ([%€])/g, `$1${NBSP}$2`);
}

/** Champs qui ne s'affichent pas ou qui citent une source mot pour mot : laissés tels quels. */
const INTACTS: ReadonlySet<string> = new Set(["requete_principale", "url", "extrait", "motif"]);

/** Applique `espacesInsecables` à tous les textes d'un contenu, en profondeur, sauf aux champs `INTACTS`. */
export function avecEspacesInsecables<T>(valeur: T): T {
  if (typeof valeur === "string") return espacesInsecables(valeur) as T;
  if (Array.isArray(valeur)) return valeur.map((v) => avecEspacesInsecables(v)) as T;
  if (valeur && typeof valeur === "object")
    return Object.fromEntries(
      Object.entries(valeur).map(([k, v]) => [k, INTACTS.has(k) ? v : avecEspacesInsecables(v)]),
    ) as T;
  return valeur;
}
