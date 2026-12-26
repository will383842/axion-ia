/**
 * Challenges d'apporteurs — réglages lus sur le serveur. Aucun montant n'est écrit dans le code.
 * Lus à chaque appel, sur le site ET sur le worker.
 */

/**
 * Prix net minimum d'une Journée qui compte, en centimes HT. `null` si le réglage est absent ou
 * illisible : l'appelant refuse alors (jamais un montant supposé).
 */
export function prixMinimumJourneeCents(): number | null {
  const brut = (process.env.APPORTEUR_CHALLENGES_PRIX_MINIMUM_CENTS ?? "").trim();
  if (!/^[1-9]\d*$/.test(brut)) return null;
  const cents = Number(brut);
  return Number.isSafeInteger(cents) ? cents : null;
}

/** Le réglage manque, ou diffère du montant écrit dans le règlement : on refuse, sans rien supposer. */
export class PrixMinimumNonRegle extends Error {
  constructor() {
    super("prix minimum d'une Journée non réglé ou différent du règlement");
    this.name = "PrixMinimumNonRegle";
  }
}
export type TypeReglage = "entier" | "euros" | "date" | "pourcent";

export interface DefinitionReglage {
  libelle: string;
  aide: string;
  type: TypeReglage;
  min: number;
  max: number;
  /** Valeur de départ du code ; `null` = rien tant que la console ne l'a pas posée. */
  defaut: number | string | null;
}

/**
 * Les réglages des challenges. AUCUN montant d'argent n'a de valeur de départ dans le code :
 * le prix minimum vient du réglage du serveur, les autres montants se posent dans la console.
 * Les valeurs de départ écrites ici ne sont que des durées et des limites de saisie.
 */
export const DEFINITIONS_REGLAGES = {
  prix_net_minimum_cents: {
    libelle: "Prix net minimum d'une Journée qui compte (€ HT)",
    aide: "Doit être égal au réglage du serveur, que le calcul des primes lit. Tant qu'il n'est pas posé ici, celui du serveur sert.",
    type: "euros",
    min: 1,
    max: 100_000_000,
    defaut: null,
  },
  plafond_annuel_cents: {
    libelle: "Plafond annuel de primes par apporteur (€ HT)",
    aide: "Seuil d'alerte : aucune prime gagnée n'est coupée. Pas encore utilisé.",
    type: "euros",
    min: 1,
    max: 1_000_000_000,
    defaut: null,
  },
  cout_production_journee_cents: {
    libelle: "Coût de production d'une Journée (€ HT)",
    aide: "Sert au suivi du budget.",
    type: "euros",
    min: 1,
    max: 100_000_000,
    defaut: null,
  },
  duree_premiers_pas_jours: {
    libelle: "Durée individuelle d'un challenge de démarrage (jours)",
    aide: "Le jour de la signature ne compte pas.",
    type: "entier",
    min: 1,
    max: 366,
    defaut: null,
  },
  depart_au_plus_tot_le: {
    libelle: "Départ au plus tôt d'un challenge de démarrage",
    aide: "Aucune Journée ne compte avant ce jour.",
    type: "date",
    min: 0,
    max: 0,
    defaut: null,
  },
  carence_jours: {
    libelle: "Jours d'attente après la remise du rapport",
    aide: "Une prime n'est pas validable avant ce délai.",
    type: "entier",
    min: 0,
    max: 180,
    defaut: 30,
  },
  fenetre_mois: {
    libelle: "Fenêtre d'une présentation (mois)",
    aide: "Durée pendant laquelle les ventes du contact présenté comptent.",
    type: "entier",
    min: 1,
    max: 36,
    defaut: null,
  },
  plafond_presentes: {
    libelle: "Nombre maximum de contacts présentés qui comptent",
    aide: "Par apporteur.",
    type: "entier",
    min: 1,
    max: 1000,
    defaut: null,
  },
  delai_rattrapage_jours: {
    libelle: "Jours de rattrapage du constat après la date limite",
    aide: "Délai après lequel le constat ne créerait plus de prime. Pas encore utilisé.",
    type: "entier",
    min: 1,
    max: 365,
    defaut: 60,
  },
  marches_max: {
    libelle: "Nombre maximum de marches d'un challenge",
    aide: "De 1 à 10.",
    type: "entier",
    min: 1,
    max: 10,
    defaut: 10,
  },
  seuil_primes_sur_ca_pourcent: {
    libelle: "Tableau de bord : seuil primes / chiffre d'affaires (%)",
    aide: "Au-delà, la ligne passe en alerte.",
    type: "pourcent",
    min: 1,
    max: 100,
    defaut: null,
  },
  seuil_verse_sur_ca_pourcent: {
    libelle: "Tableau de bord : seuil versé total / chiffre d'affaires (%)",
    aide: "Au-delà, la ligne passe en alerte.",
    type: "pourcent",
    min: 1,
    max: 100,
    defaut: null,
  },
  alerte_enveloppe_pourcent: {
    libelle: "Alerte d'enveloppe (%)",
    aide: "Part de l'enveloppe à partir de laquelle la console avertit.",
    type: "pourcent",
    min: 1,
    max: 100,
    defaut: null,
  },
} as const satisfies Record<string, DefinitionReglage>;

export type CleReglage = keyof typeof DEFINITIONS_REGLAGES;
