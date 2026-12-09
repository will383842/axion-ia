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
  /** Pour qui : `client` (remise à un client) ou `apporteur` (pour lui seul, jamais remise). */
  audience: "client" | "apporteur";
  /** Sorties servies : « bureau » seul pour un document qui ne va pas chez l'imprimeur (S11, S17). */
  sorties: readonly ("bureau" | "imprimeur")[];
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
    audience: "client",
    sorties: ["bureau", "imprimeur"],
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
    audience: "client",
    sorties: ["bureau", "imprimeur"],
    valideeParWill: true,
  },
  {
    cle: "loi-ia",
    id: "S04",
    categorie: "Parler d'un sujet",
    titre: "La loi européenne sur l'IA",
    motsCles: ["loi", "règlement", "IA Act", "ChatGPT", "conformité", "formation"],
    publics: ["TPE", "PME", "ETI"],
    format: "A4",
    audience: "client",
    sorties: ["bureau", "imprimeur"],
    // Éteinte tant que Will n'a pas décidé de l'allumer (pas d'avocat : information générale, VERIFICATION-LOI-IA.md).
    valideeParWill: false,
  },
  {
    cle: "paiement",
    id: "S17",
    categorie: "Pour moi",
    titre: "Comment je suis payé",
    motsCles: ["paiement", "commission", "autofacture", "virement", "TVA", "facture"],
    publics: [],
    format: "A4",
    audience: "apporteur",
    sorties: ["bureau"],
    // Éteinte tant que Will n'a pas validé le texte.
    valideeParWill: false,
  },
];

/** Liste blanche : une clé inconnue ou non validée rend `null`. */
export function ficheServie(cle: string): SupportCatalogue | null {
  const f = CATALOGUE_FICHES.find((x) => x.cle === cle);
  return f && f.valideeParWill ? f : null;
}
