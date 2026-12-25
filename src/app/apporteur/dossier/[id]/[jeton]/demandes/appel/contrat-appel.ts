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
  | "non_prenable"
  | "plus_disponible"
  | "attribuee";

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
  "plus_disponible",
  "attribuee",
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
  /** Un contact est déjà noté sans que le journal ait pu le dire : la carte reste neutre (« C'est noté »). */
  contactNote?: boolean;
  /** Accord de l'entreprise pour être rappelée par téléphone. Absent ou faux : traité comme refusé. */
  rappelSouhaite?: boolean;
}

/** Natures lues dans le journal `TeamMemberDemandeAppel` (colonne `nature`, valeur fermée tenue par le code : les deux gestes). */
export const NATURES_JOURNAL = ["essai", "contact"] as const;
export type NatureJournal = (typeof NATURES_JOURNAL)[number];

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

/** Code propre à la page (jamais rendu par le moteur) : trop de clics en peu de temps. */
export const CODE_DEBIT = "debit" as const;
export type CodeRefusPage = CodeRefus | typeof CODE_DEBIT;

export type ResultatGeste =
  { ok: true; fait: CodeFait; deja: boolean } | { ok: false; code: CodeRefus };

export type ResultatCarte = { fait: CodeFait } | { refus: CodeRefusPage } | null;

export function estCodeFait(v: unknown): v is CodeFait {
  return typeof v === "string" && (CODES_FAIT as readonly string[]).includes(v);
}
export function estCodeRefus(v: unknown): v is CodeRefus {
  return typeof v === "string" && (CODES_REFUS as readonly string[]).includes(v);
}

export function estCodeRefusPage(v: unknown): v is CodeRefusPage {
  return v === CODE_DEBIT || estCodeRefus(v);
}

export const MOYENS_ESSAI = ["telephone", "sms", "email", "numero_faux"] as const;
export type MoyenEssai = (typeof MOYENS_ESSAI)[number];
export const MOYENS_CONTACT = ["telephone", "visio", "presence", "ecrit"] as const;
export type MoyenContact = (typeof MOYENS_CONTACT)[number];
export const SUITES_CONTACT = [
  "rdv",
  "rappel",
  "documentation",
  "ne_plus_contacter",
  "rien",
] as const;
export type SuiteDemandee = (typeof SUITES_CONTACT)[number];
export const MOTIFS_SANS_SUITE = ["budget", "moment", "equipe", "interet", "autre"] as const;
export type MotifSansSuite = (typeof MOTIFS_SANS_SUITE)[number];

/**
 * Les quatre gestes de la carte. L'identité (`apporteurId`) est relue côté serveur, jamais prise du formulaire.
 * Le moteur rend toujours un `ResultatGeste` ; il contrôle aussi que `faitAt` n'est pas antérieur à la prise
 * (la date de prise n'est pas lue côté action).
 */
export interface GestesAppel {
  prendre(e: { demandeId: string; apporteurId: string }): Promise<ResultatGeste>;
  noterEssai(e: {
    demandeId: string;
    apporteurId: string;
    cleEnvoi: string;
    prolongationsVues: 0 | 1 | 2;
    moyen: MoyenEssai;
    faitAt: Date;
  }): Promise<ResultatGeste>;
  noterContact(e: {
    demandeId: string;
    apporteurId: string;
    cleEnvoi: string;
    moyen: MoyenContact;
    faitAt: Date;
    personneJointe: string | null;
    suite: SuiteDemandee;
    motifSansSuite: MotifSansSuite | null;
    suiteAt: Date | null;
    note: string | null;
    certifie: true;
  }): Promise<ResultatGeste>;
  demanderMessage(e: { demandeId: string; apporteurId: string }): Promise<ResultatGeste>;
}
