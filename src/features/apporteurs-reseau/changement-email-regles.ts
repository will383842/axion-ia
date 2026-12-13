/**
 * Changement d'adresse e-mail d'un apporteur : les RÈGLES PURES (lot 2 du plan
 * `PLAN-CHANGEMENT-EMAIL-APPORTEUR-2026-12-12`).
 *
 * Aucun accès à la base, à l'horloge ni à l'environnement : tout instant est PASSÉ en paramètre, ce qui permet de
 * tester chaque borne. Module sans `server-only` : il peut être chargé par le worker comme par l'application.
 *
 * Les constantes de délai sont ISOLÉES : une valeur de plan, jamais recopiée ailleurs.
 */

/** Les huit états d'une demande (texte contraint par CHECK en base, aucune énumération Postgres). */
export const STATUTS_CHANGEMENT_EMAIL = [
  "a_confirmer",
  "confirmee",
  "opposee",
  "annulee",
  "remplacee",
  "expiree",
  "abandonnee",
  "annulee_retour",
] as const;
export type StatutChangementEmail = (typeof STATUTS_CHANGEMENT_EMAIL)[number];

const MINUTE_MS = 60_000;
const HEURE_MS = 60 * MINUTE_MS;
const JOUR_MS = 24 * HEURE_MS;

/** La demande non confirmée expire au-delà de 24 heures (et le lien de confirmation avec elle). */
export const DELAI_CONFIRMATION_MS = 24 * HEURE_MS;
/** « Ce n'est pas moi » remet l'ancienne adresse pendant 7 jours après la confirmation. */
export const FENETRE_RETOUR_MS = 7 * JOUR_MS;
/** Une demande de changement d'IBAN est refusée pendant 7 jours après un changement d'adresse. */
export const BLOCAGE_IBAN_APRES_EMAIL_MS = 7 * JOUR_MS;
/** Fenêtre du plafond « trois demandes au plus » : 30 jours glissants. */
export const FENETRE_LIMITE_DEMANDES_MS = 30 * JOUR_MS;
export const MAX_DEMANDES_PAR_FENETRE = 3;
/** Fenêtre de l'alerte « adresse changée récemment » sur l'écran de validation d'un IBAN : 30 jours. */
export const FENETRE_ALERTE_IBAN_MS = 30 * JOUR_MS;
/** Une opposition tardive (confirmée depuis 7 à 30 jours, remplacée, annulée…) reste recevable 30 jours. */
export const FENETRE_OPPOSITION_TARDIVE_MS = 30 * JOUR_MS;
/** Double clic : une même demande (apporteur + nouvelle adresse) n'est traitée qu'une fois par 120 s. */
export const DOUBLON_DEMANDE_SECONDES = 120;
/**
 * Marque posée dans `motifAbandon` d'une ligne dont l'opposition n'a pu ni remettre l'ancienne adresse ni écrire à
 * la fiche (adresse de la fiche peut-être aux mains d'un tiers). Aucune colonne ni migration : `motif_abandon` est
 * libre (varchar 40, sans CHECK).
 */
export const MOTIF_OPPOSITION_SANS_RETOUR = "opposition_sans_retour";

/** Longueur maximale d'une adresse (RFC 5321). */
export const LONGUEUR_MAX_ADRESSE = 254;

/** Forme minimale d'une adresse e-mail (partagée avec la correction des coordonnées de la console). */
export const EMAIL_VALIDE = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[A-Za-z]{2,}$/;

/**
 * Les limites de débit. Chaque entrée : nombre d'essais et durée de la fenêtre en secondes. Toutes sont « fermées en
 * cas de panne » (`surPanne: "refuser"`), ce que l'appelant pose. Les clés sont des gabarits : `<ip>` est l'IP
 * HACHÉE, `<id>` un identifiant, `<hash>` une empreinte d'adresse : jamais une IP ni une adresse.
 */
export const LIMITES_DE_DEBIT = {
  demandeParIp: { cle: "apporteur:email:demande:ip:<ip>", essais: 5, fenetreSecondes: 3600 },
  demandeParApporteur: {
    cle: "apporteur:email:demande:apporteur:<id>",
    essais: 3,
    fenetreSecondes: 86_400,
  },
  demandeParCible: {
    cle: "apporteur:email:demande:cible:<hash>",
    essais: 3,
    fenetreSecondes: 86_400,
  },
  confirmerParIp: { cle: "apporteur:email:confirmer:ip:<ip>", essais: 10, fenetreSecondes: 900 },
  opposerParIp: { cle: "apporteur:email:opposer:ip:<ip>", essais: 10, fenetreSecondes: 900 },
  doublonDemande: {
    cle: "apporteur:email:demande:doublon:<id>",
    essais: 1,
    fenetreSecondes: DOUBLON_DEMANDE_SECONDES,
  },
  opposerParDemande: {
    cle: "apporteur:email:opposer:demande:<id>",
    essais: 5,
    fenetreSecondes: 3600,
  },
  annulerParIp: { cle: "apporteur:email:annuler:ip:<ip>", essais: 10, fenetreSecondes: 900 },
} as const;

/** Une demande ouverte : celle que l'index unique partiel compte (une seule par apporteur). */
export function estOuverte(statut: StatutChangementEmail): boolean {
  return statut === "a_confirmer";
}

/**
 * Une demande `a_confirmer` de PLUS de 24 heures est expirée (strictement : à 24 h pile elle vit encore, comme
 * l'écriture conditionnelle `demandee_at < maintenant - 24 h`).
 */
export function confirmationExpiree(
  demande: { statut: StatutChangementEmail | string; demandeeAt: Date },
  maintenant: Date,
): boolean {
  if (demande.statut !== "a_confirmer") return false;
  return demande.demandeeAt.getTime() < maintenant.getTime() - DELAI_CONFIRMATION_MS;
}

/** Seuil de l'écriture conditionnelle « expirer avant d'insérer » : source unique du `WHERE`. */
export function seuilExpiration(maintenant: Date): Date {
  return new Date(maintenant.getTime() - DELAI_CONFIRMATION_MS);
}

/** Date limite de la confirmation par lien (signée dans le lien : la même borne que l'expiration). */
export function echeanceConfirmation(demandeeAt: Date): Date {
  return new Date(demandeeAt.getTime() + DELAI_CONFIRMATION_MS);
}

/** Trois demandes au plus sur 30 jours glissants, toutes issues confondues. */
export function demandePermiseSurLaFenetre(
  datesDesDemandes: ReadonlyArray<Date>,
  maintenant: Date,
): boolean {
  const debut = maintenant.getTime() - FENETRE_LIMITE_DEMANDES_MS;
  const recentes = datesDesDemandes.filter((d) => d.getTime() > debut).length;
  return recentes < MAX_DEMANDES_PAR_FENETRE;
}

/** Le retour en arrière est possible tant que la confirmation date de MOINS de 7 jours (strictement). */
export function retourEnArrierePossible(confirmeeAt: Date, maintenant: Date): boolean {
  return maintenant.getTime() - confirmeeAt.getTime() < FENETRE_RETOUR_MS;
}

/** Premier instant où une demande de changement d'IBAN est de nouveau permise. */
export function ibanPermisA(confirmeeAt: Date): Date {
  return new Date(confirmeeAt.getTime() + BLOCAGE_IBAN_APRES_EMAIL_MS);
}

/** L'IBAN est bloqué tant que le changement d'adresse date de MOINS de 7 jours. */
export function ibanBloqueApresChangementEmail(confirmeeAt: Date, maintenant: Date): boolean {
  return maintenant.getTime() < ibanPermisA(confirmeeAt).getTime();
}

/**
 * Instant d'un changement d'adresse « effectif » : la confirmation, ou, pour un retour en arrière, l'opposition
 * (l'adresse a alors bougé une seconde fois). Null si la ligne n'a rien changé.
 */
export function dateDuChangement(l: {
  statut: StatutChangementEmail | string;
  confirmeeAt: Date | null;
  opposeeAt: Date | null;
}): Date | null {
  if (l.statut === "annulee_retour") return l.opposeeAt ?? l.confirmeeAt;
  return l.confirmeeAt;
}

/**
 * Une opposition arrivée après la fenêtre de retour reste RECEVABLE 30 jours : on coupe l'accès, sans remettre
 * l'ancienne adresse. Départ : la confirmation si elle a eu lieu, sinon la demande.
 */
export function oppositionTardiveRecevable(
  d: { statut: StatutChangementEmail | string; demandeeAt: Date; confirmeeAt: Date | null },
  maintenant: Date,
): boolean {
  const depart = d.statut === "confirmee" && d.confirmeeAt ? d.confirmeeAt : d.demandeeAt;
  return maintenant.getTime() - depart.getTime() < FENETRE_OPPOSITION_TARDIVE_MS;
}

/** Premier instant où une NOUVELLE demande d'adresse est de nouveau permise après un changement. */
export function nouvelleDemandePermiseA(confirmeeAt: Date): Date {
  return new Date(confirmeeAt.getTime() + FENETRE_RETOUR_MS);
}

/** Date lisible (fuseau de Paris) pour le message de blocage : « 19 décembre 2026 ». */
export function dateLisible(d: Date): string {
  return d.toLocaleDateString("fr-FR", {
    timeZone: "Europe/Paris",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}
