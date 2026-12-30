// Copie des données d'un apporteur (art. 15) : pour chaque table reliée à son dossier, la rubrique qui la rend, ou
// la phrase qui dit pourquoi elle n'y est pas. Pur. Une table neuve absente d'ici rougit
// (`rgpd-apporteur-tables.spec.ts` lit le schéma) : une copie incomplète ne se présente jamais comme complète.

export type SortDansLaCopie =
  /** Rubrique de la copie où la table est rendue. */
  | { readonly rubrique: string }
  /** Hors copie : la phrase est montrée à la personne. */
  | { readonly horsCopie: string };

const rubrique = (r: string): SortDansLaCopie => ({ rubrique: r });
const horsCopie = (phrase: string): SortDansLaCopie => ({ horsCopie: phrase });

/** Clé : nom de la table en base. */
export const TABLES_DU_DOSSIER: Readonly<Record<string, SortDansLaCopie>> = {
  apporteur_affectations_forcees: rubrique("autresRubriques.entreprisesConfiees"),
  apporteur_appels: rubrique("appelsRelance"),
  apporteur_avenants: rubrique("avenants"),
  apporteur_blocages_declaration: rubrique("blocagesDeclaration"),
  apporteur_carte_codes: rubrique("autresRubriques.carteDeVisite"),
  apporteur_changements_email: rubrique("changementsEmail"),
  apporteur_changements_iban: rubrique("autresRubriques.changementsDeCompte"),
  apporteur_connexions: rubrique("connexions"),
  apporteur_controles_registre: rubrique("autresRubriques.controleRegistre"),
  apporteur_documents_remis: rubrique("autresRubriques.documentsRemis"),
  apporteur_factures_recues: rubrique("facturesRecues"),
  apporteur_iban_historique: rubrique("autresRubriques.historiqueComptes"),
  apporteur_indisponibilites: rubrique("absences"),
  apporteur_liste: rubrique("maListe"),
  apporteur_liste_interlocuteurs: rubrique("carnet"),
  apporteur_messages_recus: rubrique("messagesRecus"),
  apporteur_numeros_reserves: horsCopie(
    "Numéros de facture réservés avant l'émission : suivi technique ; les factures émises sont dans la copie.",
  ),
  apporteur_page_provisoire_accords: rubrique("accordPageProvisoire"),
  apporteur_paiement_telegram: horsCopie(
    "Annonces internes d'un paiement à faire : suivi technique ; les virements sont dans la copie.",
  ),
  apporteur_purges_rgpd: horsCopie(
    "Journal technique des anciennes mises à l'écart : aucune donnée sur vous, seulement une règle et une date.",
  ),
  apporteur_reseau_opposition: rubrique("oppositionReseau"),
  apporteur_reseau_retrait: rubrique("autresRubriques.classement"),
  apporteur_reseau_siret: rubrique("siret"),
  apporteur_resiliation: rubrique("autresRubriques.resiliation"),
  apporteur_retours: rubrique("retours"),
  apporteur_transmissions: rubrique("carnet"),
  apporteur_regime_tva_changements: rubrique("autresRubriques.changementsRegimeTva"),
  apporteur_verifications: rubrique("verifications"),
  apporteur_virements_compte: rubrique("autresRubriques.virements"),
  challenges_acceptations: rubrique("reglementsAcceptes"),
  challenges_annonces: rubrique("annoncesChallenge"),
  challenges_decisions_journees: rubrique("decisionsJourneesChallenge"),
  challenges_mandats_facture: rubrique("accordsDeFacturationDesPrimes"),
  challenges_primes: rubrique("primesChallenge"),
  commissions_apporteur: rubrique("commissions"),
  crm_reseau_synchro: rubrique("ficheCrmPro"),
  declarations_en_attente: rubrique("autresRubriques.declarationsEnAttente"),
  documents_envoyes_remis: rubrique("autresRubriques.documentsRemis"),
  pieces_apporteur: rubrique("pieces"),
  pieces_autofacture_apporteur: rubrique("autresRubriques.facturesEmises"),
  presentation_complements: rubrique("complementsProposes"),
  presentations_contact: rubrique("contactsPresentes"),
  presentations_entreprise: rubrique("entreprisesPresentees"),
  releves_mensuels_apporteur: rubrique("autresRubriques.relevesMensuels"),
  team_member_demande_appels: rubrique("appelsDeclares"),
  team_member_demandes: rubrique("autresRubriques.demandesRecuesParSaPage"),
  team_member_photos: rubrique("photos"),
  team_member_suivis: rubrique("autresRubriques.suivisDesDemandes"),
  team_members: rubrique("fichesEquipe"),
  team_page_avenants: rubrique("avenantsPage"),
  team_page_brouillons: rubrique("pageBrouillon"),
  team_page_invitations: rubrique("autresRubriques.invitationsPage"),
  team_page_refus: rubrique("pageRefus"),
};

const SUR_DEMANDE = "sur demande écrite à contact@axion-ia.com";

/** Colonnes de la fiche hors copie. Toute autre colonne y est rendue. */
export const COLONNES_FICHE_HORS_COPIE: Readonly<Record<string, string>> = {
  id: "référence interne",
  submissionId: "référence interne de votre candidature, rendue à part",
  emailHash: "empreinte technique de votre adresse",
  parrainId: "la personne qui vous a présenté est dans « presentateurs »",
  versionLien: "numéro technique du lien de votre espace",
  contratCle: "emplacement du fichier",
  contratSha256: "empreinte du fichier",
  contratSigneCle: "emplacement du fichier",
  contratSigneSha256: "empreinte du fichier",
  contresignatureReserveeJusqua: "verrou technique",
  effaceLe: "vide tant que le dossier existe",
  majAt: "date technique de dernière écriture",
};

/** Ce que la copie ne contient pas, dit à la personne. */
export const HORS_COPIE_APPORTEUR: readonly string[] = [
  `Fichiers (contrat signé, avenants, pièces déposées, factures, relevés) : la copie en donne la liste ; les fichiers ${SUR_DEMANDE}.`,
  `Numéros de compte bancaire précédents ou proposés : seuls les quatre derniers caractères figurent ; le numéro complet ${SUR_DEMANDE}, après vérification de votre identité.`,
  `Motifs écrits par notre équipe (classement, fin de contrat, refus, entreprise confiée) et notes de suivi : ${SUR_DEMANDE}.`,
  "Clients, personnes jointes et personnes notées dans votre carnet : ce sont les données d'autres personnes.",
  "Empreintes d'adresses de connexion et journal interne des gestes de notre équipe : données de sécurité.",
  ...Object.values(TABLES_DU_DOSSIER).flatMap((s) => ("horsCopie" in s ? [s.horsCopie] : [])),
];
