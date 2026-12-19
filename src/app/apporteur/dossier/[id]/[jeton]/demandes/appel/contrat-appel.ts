// Contrat de la carte « appel réel » de l'espace apporteur. Pur : aucun accès base, aucune horloge, pas de server-only.
// La lecture fournit un `AppelEspace` ; la vue (`appel-vue.ts`) décide de ce qui s'affiche, à l'heure donnée.

export type EtatAppel =
  | "offre"
  | "pris"
  | "essai"
  | "contact"
  | "trop_tard"
  | "reprise_equipe"
  | "deja_prise"
  | "pause"
  | "inconnu"
  | "non_prenable";

export const ETATS_APPEL: readonly EtatAppel[] = [
  "offre",
  "pris",
  "essai",
  "contact",
  "trop_tard",
  "reprise_equipe",
  "deja_prise",
  "pause",
  "inconnu",
  "non_prenable",
];

export interface FaitsAppel {
  secteur: string | null;
  effectif: string | null;
  departement: string | null;
  besoin: string | null;
}

export interface CoordonneesAppel {
  entreprise: string | null;
  contact: string | null;
  telephone: string | null;
  email: string | null;
  ville: string | null;
  message: string | null;
}

export type SuiteContact = "reservee" | "fiche_a_completer" | "a_trancher";

export interface ContactAppel {
  faitAt: Date;
  reserveeJusqua: Date | null;
  suite: SuiteContact;
}

export interface AppelEspace {
  etat: EtatAppel;
  /** Demande d'essai : aucun client réel. */
  test: boolean;
  /** Heure limite de départ (avant tout essai). */
  finInitiale: Date | null;
  /** Heure limite en cours (repoussée par chaque essai noté). */
  fin: Date | null;
  /** Nombre d'essais « pas de réponse » notés : 0 avant, 1 ou 2 à l'état « essai ». */
  prolongations: 0 | 1 | 2;
  faits: FaitsAppel;
  coordonnees: CoordonneesAppel | null;
  messageClientAt: Date | null;
  rendezVousAt: Date | null;
  contact: ContactAppel | null;
}

/** Ce qu'une action a fait : à afficher en bandeau. */
export const CODES_FAIT = ["pris", "essai", "contact", "message", "deja"] as const;
export type CodeFait = (typeof CODES_FAIT)[number];

export const CODES_REFUS = [
  "trop_tard",
  "deja_prise",
  "reprise_equipe",
  "conflit",
  "non_prenable",
  "essai_trop_tot",
  "essais_epuises",
  "saisie",
  "emprunt",
  "indisponible",
  "refus",
] as const;
export type CodeRefus = (typeof CODES_REFUS)[number];

export type ResultatGeste =
  { ok: true; fait: CodeFait; deja: boolean } | { ok: false; code: CodeRefus };

export type ResultatCarte = { fait: CodeFait } | { refus: CodeRefus } | null;

export function estCodeFait(v: unknown): v is CodeFait {
  return typeof v === "string" && (CODES_FAIT as readonly string[]).includes(v);
}
export function estCodeRefus(v: unknown): v is CodeRefus {
  return typeof v === "string" && (CODES_REFUS as readonly string[]).includes(v);
}
