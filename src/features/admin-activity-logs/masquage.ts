// Lecture du journal par un rôle qui n'ouvre pas les dossiers de personnes : ce que `changes`
// porte de texte saisi est masqué À L'AFFICHAGE, anciennes lignes comprises. La base n'est pas
// touchée. Règle fermée : seuls passent les nombres, booléens, identifiants, dates et codes
// (`en_cours`, `guide-ia`) sous une clé qui n'est pas connue pour porter du texte ou une personne.

export const MASQUE = "[masqué]";

const CLE_DE_TEXTE =
  /(assign|motif|reason|raison|note|texte|comment|message|objet|titre|libelle|libellé|detail|description|resume|sujet|payload|piece|attachment|bilan|nom|name|denomination|email|mail|courriel|tel|phone|adresse|address|ville|recherche|search)/i;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}([T ][\d:.+Z-]+)?$/;
const CODE = /^[a-z][a-z0-9_.-]{0,60}$/;

export function masquerChanges(valeur: unknown, sousCleDeTexte = false): unknown {
  if (typeof valeur === "string") {
    if (valeur === "" || UUID.test(valeur) || DATE.test(valeur)) return valeur;
    if (!sousCleDeTexte && CODE.test(valeur) && !/\d{6}/.test(valeur)) return valeur;
    return MASQUE;
  }
  if (Array.isArray(valeur)) return valeur.map((v) => masquerChanges(v, sousCleDeTexte));
  if (valeur !== null && typeof valeur === "object") {
    return Object.fromEntries(
      Object.entries(valeur).map(([cle, v], i) => [
        // Une clé libre (adresse, nom avec espace) est masquée elle aussi.
        /^[\w.-]+$/.test(cle) ? cle : `${MASQUE} ${i + 1}`,
        masquerChanges(v, sousCleDeTexte || CLE_DE_TEXTE.test(cle)),
      ]),
    );
  }
  return valeur;
}
