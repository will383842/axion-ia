// La page de référence d'une ville est la page service × ville (`/formations/par-ville/…`).
// Les autres pages (implantation, article local) y renvoient par ces liens.
//
// Module pur : ni base, ni environnement. Il lit UNIQUEMENT la liste générée des villes
// publiables. `villeIndexableParPorte` n'est pas utilisée : son réglage n'existe qu'à
// l'exécution, une page prérendue graverait « éteint » au build.
import { VILLES_PUBLIABLES_CAP } from "@/generated/villes-publiables";

const AVEC_PAGE: ReadonlySet<string> = new Set(VILLES_PUBLIABLES_CAP);

/** « à Brest », « au Havre », « aux Mureaux », « à La Rochelle ». */
export function aVille(nom: string): string {
  if (nom.startsWith("Le ")) return `au ${nom.slice(3)}`;
  if (nom.startsWith("Les ")) return `aux ${nom.slice(4)}`;
  return `à ${nom}`;
}

// Communes en H muet ou en Y voyelle du catalogue. Les autres (Haguenau, Houilles, Yutz…)
// gardent « de » : l'initiale seule ne permet pas de trancher.
const H_OU_Y_ELIDE =
  /^(?:Hendaye|Hénin|Hennebont|Herbignac|Herblay|Héric|Héricourt|Hérouville|Hirson|Hyères|Yerres|Yffiniac|Yssingeaux|Yvetot|Yzeure)(?![\p{L}])/u;

/** « de Lyon », « d’Angers », « du Havre », « des Mureaux », « de La Rochelle ». */
export function deVille(nom: string): string {
  if (nom.startsWith("Le ")) return `du ${nom.slice(3)}`;
  if (nom.startsWith("Les ")) return `des ${nom.slice(4)}`;
  const elide = /^[aeiouœ]/i.test(nom.normalize("NFD")) || H_OU_Y_ELIDE.test(nom.normalize("NFC"));
  return elide ? `d’${nom}` : `de ${nom}`;
}

export function aPageDeReference(villeSlug: string): boolean {
  return AVEC_PAGE.has(villeSlug);
}

export interface LienReference {
  /** Chemin sans préfixe de langue. */
  readonly href: string;
  readonly ancre: string;
}

/** La formation en premier. */
const SERVICES = [
  ["/formations/par-ville", "Formation IA en entreprise"],
  ["/audit/par-ville", "Audit IA"],
  ["/implementation/par-ville", "Implémentation IA"],
  ["/un-a-un/par-ville", "Accompagnement IA du dirigeant"],
  ["/sites-web-augmentes/par-ville", "Site web avec IA"],
] as const;

/** Liens vers les pages service × ville ; liste vide pour une ville sans page de référence. */
export function liensReference(ville: {
  readonly slug: string;
  readonly nameFr: string;
}): ReadonlyArray<LienReference> {
  if (!aPageDeReference(ville.slug)) return [];
  return SERVICES.map(([chemin, nom]) => ({
    href: `${chemin}/${ville.slug}`,
    ancre: `${nom} ${aVille(ville.nameFr)}`,
  }));
}
