/**
 * Le catalogue des supports de l'espace apporteur : PUR (aucune base, aucun rendu). La route PDF n'exécute que
 * les fiches de cette liste blanche, allumées une à une par `valideeParWill`.
 */
export type CategorieSupport =
  | "Me présenter"
  | "Parler d'un sujet"
  | "Après un échange"
  | "Événements et challenges"
  | "Pour moi";

export interface SupportCatalogue {
  /** Clé d'URL : `supports/fiche/<cle>/pdf`. */
  cle: string;
  id: string;
  categorie: CategorieSupport;
  titre: string;
  motsCles: readonly string[];
  publics: readonly string[];
  format: "A4" | "A5";
  /** Texte validé par Will : tant que c'est `false`, la route répond 404. */
  valideeParWill: boolean;
}

export const CATALOGUE_FICHES: readonly SupportCatalogue[] = [
  {
    cle: "journee-ia",
    id: "S03",
    categorie: "Parler d'un sujet",
    titre: "La Journée IA",
    motsCles: ["journée", "audit", "formation", "garantie", "prix"],
    publics: ["TPE", "PME"],
    format: "A4",
    valideeParWill: true,
  },
  {
    cle: "services",
    id: "S02",
    categorie: "Me présenter",
    titre: "Axion-IA.com : tous nos services en une page",
    motsCles: ["services", "audit", "formation", "mise en place", "dirigeants", "diagnostic"],
    publics: ["TPE", "PME", "ETI"],
    format: "A4",
    valideeParWill: true,
  },
  {
    cle: "mise-en-place",
    id: "S07",
    categorie: "Parler d'un sujet",
    titre: "Mettre l'IA au travail",
    motsCles: ["mise en place", "assistant", "pilote", "logiciels", "documents", "maintenance"],
    publics: ["PME", "ETI", "grand programme"],
    format: "A4",
    valideeParWill: false,
  },
  {
    cle: "prochaine-etape",
    id: "S10",
    categorie: "Après un échange",
    titre: "Prochaine étape (A5)",
    motsCles: ["merci", "diagnostic", "rendez-vous", "après un échange", "pack de départ"],
    publics: ["TPE", "PME", "ETI"],
    format: "A5",
    valideeParWill: false,
  },
];

/** Liste blanche : une clé inconnue ou non validée rend `null`. */
export function ficheServie(cle: string): SupportCatalogue | null {
  const f = CATALOGUE_FICHES.find((x) => x.cle === cle);
  return f && f.valideeParWill ? f : null;
}
