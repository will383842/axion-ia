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
    cle: "formation",
    id: "S05",
    categorie: "Parler d'un sujet",
    titre: "Former vos équipes à l'IA",
    motsCles: ["formation", "équipes", "métier", "secteur", "attestation"],
    publics: ["TPE", "PME", "ETI"],
    format: "A4",
    audience: "client",
    sorties: ["bureau", "imprimeur"],
    valideeParWill: false,
  },
  {
    cle: "audit",
    id: "S06",
    categorie: "Parler d'un sujet",
    titre: "L'audit IA",
    motsCles: ["audit", "gains", "rapport", "diagnostic"],
    publics: ["TPE", "PME", "ETI"],
    format: "A4",
    audience: "client",
    sorties: ["bureau", "imprimeur"],
    valideeParWill: false,
  },
  {
    cle: "dirigeants",
    id: "S08",
    categorie: "Parler d'un sujet",
    titre: "Dirigeants : accompagnement et conférences",
    motsCles: ["dirigeants", "accompagnement", "conférence", "coaching", "tête-à-tête"],
    publics: ["TPE", "PME", "ETI"],
    format: "A4",
    audience: "client",
    sorties: ["bureau", "imprimeur"],
    valideeParWill: false,
  },
  {
    cle: "sites-web",
    id: "S09",
    categorie: "Parler d'un sujet",
    titre: "Sites web augmentés par l'IA",
    motsCles: ["site web", "chatbot", "boutique en ligne", "Shopify", "WooCommerce", "assistant"],
    publics: ["TPE", "PME"],
    format: "A4",
    audience: "client",
    sorties: ["bureau", "imprimeur"],
    valideeParWill: false,
  },
  {
    cle: "aide-memoire",
    id: "S11",
    categorie: "Pour moi",
    titre: "Mon aide-mémoire",
    motsCles: ["aide-mémoire", "déclarer", "SIRET", "rendez-vous", "phrase"],
    publics: ["Apporteur"],
    format: "A4",
    audience: "apporteur",
    sorties: ["bureau"],
    valideeParWill: false,
  },
  {
    cle: "mise-en-place",
    id: "S07",
    categorie: "Parler d'un sujet",
    titre: "Mettre l'IA au travail",
    motsCles: ["mise en place", "assistant", "pilote", "logiciels", "documents", "maintenance"],
    publics: ["PME", "ETI", "grand programme"],
    format: "A4",
    audience: "client",
    sorties: ["bureau", "imprimeur"],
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
    audience: "client",
    sorties: ["bureau", "imprimeur"],
    valideeParWill: false,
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
