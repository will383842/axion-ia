/**
 * Console apporteurs : registre des interrupteurs du réseau (IMP-42).
 *
 * Deux familles, deux mécanismes, AUCUN changé :
 *  - `equipe.*` : ligne `SiteSetting`, lue par `lireInterrupteursEquipe`, écrite par
 *    `ecrireInterrupteurEquipe` (bascule possible depuis l'écran, super administrateur seul) ;
 *  - `APPORTEUR_*` : variables d'environnement posées dans Coolify. L'écran les LIT, il ne les écrit jamais.
 *
 * Les textes « ce que ça change » des `equipe.*` viennent de `LIBELLES_INTERRUPTEURS` (une seule source).
 * Pur : aucun accès base, aucun import Next.
 */
import { CIRCUIT_DE_PAIEMENT_DES_LOTS_PRET } from "@/features/apporteurs-reseau/interrupteur-challenges-nature";
import {
  CLES_EQUIPE,
  CLE_AUTORISES_FORCAGE,
  REGLAGES_EQUIPE,
  type CleEquipe,
  type CleReglageEquipe,
} from "@/server/equipe/interrupteurs";

import { MESSAGE_RISQUE, type NatureRisque } from "./interrupteurs-bascule";

export { MESSAGE_RISQUE, type NatureRisque };
export type { EtatBasculeInterrupteur } from "./interrupteurs-bascule";

/** Interrupteurs `equipe.*` sensibles. Une clé absente de cette table n'a pas d'avertissement. */
export const RISQUES_EQUIPE: Readonly<Partial<Record<CleEquipe, NatureRisque>>> = {
  [CLES_EQUIPE.affectationForcee]: "argent",
  [CLES_EQUIPE.fichesDepartement]: "argent",
  [CLES_EQUIPE.invitationAuto]: "envois",
  [CLES_EQUIPE.rappels]: "envois",
  [CLES_EQUIPE.invitationGroupee]: "envois",
  [CLES_EQUIPE.informerCollaborateur]: "envois",
  [CLES_EQUIPE.relancesEntreprise]: "envois",
  [CLES_EQUIPE.gardeDemandes]: "envois",
  [CLES_EQUIPE.fenetreRappel]: "envois",
  [CLES_EQUIPE.emailsDemandeAppel]: "envois",
  [CLES_EQUIPE.emailReponseClient]: "envois",
};

/** Thèmes de l'écran : l'ordre du tableau est l'ordre d'affichage. */
export const THEMES_EQUIPE = [
  { id: "pages", titre: "Pages publiques" },
  { id: "redaction", titre: "Rédaction et contrôles" },
  { id: "provisoire", titre: "Page provisoire" },
  { id: "demandes", titre: "Demandes de clients" },
  { id: "envois", titre: "Invitations et supports" },
  { id: "moteurs", titre: "Moteurs et Studio" },
] as const;

export type ThemeEquipe = (typeof THEMES_EQUIPE)[number]["id"];

const C = CLES_EQUIPE;

/** Thème de chaque interrupteur `equipe.*` : `Record` complet, une clé oubliée ne compile pas. */
export const THEME_EQUIPE: Readonly<Record<CleEquipe, ThemeEquipe>> = {
  [C.maPageV2]: "pages",
  [C.pageFondateurV2]: "pages",
  [C.hubsParType]: "pages",
  [C.pageRejoindre]: "pages",
  [C.miniFicheCarte]: "pages",
  [C.blocRegions]: "pages",
  [C.chiffresPage]: "pages",
  [C.nouvelArrivant]: "pages",
  [C.contactPage]: "pages",
  [C.logoPhoto]: "pages",
  [C.photoAuto]: "pages",
  [C.redactionAuto]: "redaction",
  [C.redactionChoix]: "redaction",
  [C.redactionV3]: "redaction",
  [C.preparationAuto]: "redaction",
  [C.analyseLocale]: "redaction",
  [C.antiDoublon]: "redaction",
  [C.examenPages]: "redaction",
  [C.controleApresPublication]: "redaction",
  [C.accordProvisoireSignature]: "provisoire",
  [C.pageProvisoire]: "provisoire",
  [C.fichesDepartement]: "provisoire",
  [C.fichesDepartementAffichage]: "provisoire",
  [C.pagesGeneriquesRetirees]: "provisoire",
  [C.provisoireSurCarte]: "provisoire",
  [C.informerCollaborateur]: "demandes",
  [C.relancesEntreprise]: "demandes",
  [C.affectationForcee]: "demandes",
  [C.gardeDemandes]: "demandes",
  [C.appelReception]: "demandes",
  [C.avenantAppel]: "demandes",
  [C.accesDemandesContact]: "demandes",
  [C.fenetreRappel]: "demandes",
  [C.consoleAppels]: "demandes",
  [C.emailsDemandeAppel]: "demandes",
  [C.emailReponseClient]: "demandes",
  [C.fenetreDeclarationPage]: "demandes",
  [C.invitationAuto]: "envois",
  [C.rappels]: "envois",
  [C.invitationGroupee]: "envois",
  [C.visioRattachee]: "envois",
  [C.kitGoogleFicheOfficielle]: "envois",
  [C.afficheJourneeIaApporteur]: "envois",
  [C.signalementMoteurs]: "moteurs",
  [C.llmsCollaborateurs]: "moteurs",
  [C.listePourStudio]: "moteurs",
  [C.etatPostsStudio]: "moteurs",
};

/**
 * Interrupteurs `equipe.*` sans lecteur dans le code : les allumer ne change rien. Vide depuis le retrait des cinq
 * clés jamais lues (lot 6-A). Une clé qui n'a pas encore de lecteur se déclare ici.
 */
export const NON_BRANCHES: ReadonlySet<CleEquipe> = new Set<CleEquipe>();

/** Mention affichée sur l'écran « Interrupteurs » pour une clé ou une variable que rien ne lit (audit du 21/12/2026). */
export const MENTION_NON_BRANCHE = "Pas encore branché : sans effet";

/**
 * Variables `APPORTEUR_*` sans aucun lecteur dans le code (vérifié le 21/12/2026 : seules leur définition ici et des
 * commentaires les citent). Les allumer dans Coolify ne change rien. À retirer d'ici dès qu'un lecteur est branché.
 */
export const VARIABLES_NON_BRANCHEES: ReadonlySet<string> = new Set([
  "APPORTEUR_ESPACE_DEMARRAGE_ENABLED",
  // Purge automatique neutralisée dans le code : quelle que soit la valeur, rien n'est effacé.
  "APPORTEURS_PURGE_RGPD",
]);

/** Sous-réglages (hors liste fermée), lus seulement : le parent doit être allumé pour qu'ils comptent. */
export const SOUS_REGLAGES: readonly {
  cle: CleReglageEquipe;
  libelle: string;
  parent: CleEquipe;
}[] = [
  {
    cle: REGLAGES_EQUIPE.examenPagesVision,
    libelle: "Examen des pages : regard sur la photo",
    parent: C.examenPages,
  },
  {
    cle: REGLAGES_EQUIPE.examenPagesRelectureEcriture,
    libelle: "Examen des pages : seconde relecture du texte",
    parent: C.examenPages,
  },
  {
    cle: REGLAGES_EQUIPE.photoAutoVision,
    libelle: "Photo automatique : regard sur la photo",
    parent: C.photoAuto,
  },
];

/** Clé de la liste des comptes autorisés à forcer une mise en ligne (affichée en lecture). */
export const CLE_LISTE_FORCAGE = CLE_AUTORISES_FORCAGE;

export interface VariableApporteur {
  nom: string;
  libelle: string;
  effet: string;
  risque?: NatureRisque;
  /** Le ou les conteneurs dont le code lit la variable ; renseigné quand l'écran doit le dire. */
  conteneur?: Conteneur;
}

/** L'écran ne lit que le conteneur du site : le worker est un autre conteneur, avec ses propres variables. */
export type Conteneur = "site" | "worker" | "site-et-worker";

export const LIBELLE_CONTENEUR: Readonly<Record<Conteneur, string>> = {
  site: "Lue par le site.",
  worker:
    "Lue par le worker seulement : l'état affiché est celui du site, pas forcément celui du worker.",
  "site-et-worker":
    "Lue par le site et par le worker : l'état affiché est celui du site seulement.",
};

/**
 * Réglages utiles qui ne sont pas des interrupteurs de l'espace : l'écran dit seulement « posé » ou
 * « absent », jamais la valeur (identifiants et montants). `booleen` : posé = exactement « true ».
 */
export const AUTRES_REGLAGES: readonly {
  nom: string;
  libelle: string;
  booleen?: boolean;
  risque?: NatureRisque;
  conteneur?: Conteneur;
}[] = [
  {
    nom: "APPORTEUR_CHALLENGES_PRIX_MINIMUM_CENTS",
    libelle: "Challenges : prix minimum d'une Journée",
  },
  { nom: "APPORTEUR_VERIFIER_PLAFOND", libelle: "Vérifier une entreprise : plafond" },
  { nom: "APPORTEUR_ANNUAIRE_PLAFOND", libelle: "Annuaire des entreprises : plafond" },
  { nom: "APPORTEUR_PAIEMENT_TELEGRAM_ADMINS", libelle: "Paiement Telegram : comptes autorisés" },
  { nom: "TELEGRAM_CHAT_ID_PAIEMENTS_APPORTEURS", libelle: "Paiement Telegram : salon" },
  { nom: "CRM_SYNC_ENABLED", libelle: "Synchronisation vers le CRM (générale)", booleen: true },
  {
    nom: "CRM_SYNC_RESEAU_ENABLED",
    libelle: "Synchronisation du réseau d'apporteurs vers le CRM",
    booleen: true,
  },
  {
    nom: "CRM_SYNC_RESEAU_APPORTEURS_EXCLUS_ENABLED",
    libelle: "Apporteurs à ne pas démarcher : envoi au CRM",
    booleen: true,
    risque: "envois",
    conteneur: "worker",
  },
];

/**
 * Variables `APPORTEUR_*` et `APPORTEURS_*` : vraies seulement si la valeur est exactement « true ». Lecture seule.
 */
export const VARIABLES_APPORTEUR: readonly VariableApporteur[] = [
  {
    nom: "APPORTEUR_ESPACE_V10_ENABLED",
    libelle: "Nouvel espace apporteur (V10)",
    effet: "Tous les apporteurs voient le nouveau design de leur espace.",
  },
  {
    nom: "APPORTEUR_CONSOLE_V10_ENABLED",
    libelle: "Nouvelle console apporteurs (V10) : menu, fiche, listes, argent et « À traiter »",
    effet:
      "La console passe au nouveau design : menu latéral, barre de section et fil d'Ariane, fiche d'un apporteur, listes (apporteurs, entreprises), argent (commissions, relevés, changements de compte) et écran « À traiter » (introuvable tant que c'est éteint).",
  },
  {
    nom: "APPORTEUR_CONSOLE_DESSIN_ENABLED",
    libelle: "Nouveau dessin de la console apporteurs",
    effet:
      "La console apporteurs change de dessin (onglets « Versement du mois », « Primes à valider », pastille des primes, puis chaque écran au fil des lots). Sans effet si la console V10 est éteinte.",
  },
  {
    nom: "APPORTEUR_ESPACE_DEMARRAGE_ENABLED",
    libelle: "Carte « Bien démarrer »",
    effet: "Le premier jour, l'apporteur voit la carte « Bien démarrer ».",
  },
  {
    nom: "APPORTEUR_CARTE_VISITE_ENABLED",
    libelle: "Carte de visite",
    effet: "L'apporteur accède à sa carte de visite.",
    conteneur: "site-et-worker",
  },
  {
    nom: "APPORTEUR_SUPPORTS_FICHES_ENABLED",
    libelle: "Fiches de supports",
    effet: "Les fiches de supports apparaissent dans « Mes supports ».",
  },
  {
    nom: "APPORTEUR_CATALOGUE_2027_ENABLED",
    libelle: "Catalogue 2027",
    effet:
      "Le nouvel espace montre le catalogue de 48 pages au nom de l'apporteur, en tête de « Mes supports ». Sans effet tant que le fichier n'est pas déposé.",
  },
  {
    nom: "APPORTEUR_FLYERS_A5_ENABLED",
    libelle: "Flyers à remplir",
    effet:
      "La route PDF des flyers à remplir répond, au nom de l'apporteur. Un flyer dont le fond n'est pas déposé reste indisponible.",
  },
  {
    nom: "APPORTEUR_FLYERS_PRIX_ENABLED",
    libelle: "Flyers avec un prix",
    effet:
      "Le nouvel espace propose aussi les flyers qui impriment un prix (La Journée IA, Toutes nos offres).",
  },
  {
    nom: "APPORTEUR_KIT_IMPRIMER_ENABLED",
    libelle: "Mon kit à imprimer",
    effet:
      "Le nouvel espace propose « Mon kit » (quoi remettre, quoi commander, tout télécharger) à la place d'« Imprimer ». Sans effet si les flyers avec un prix sont éteints.",
  },
  {
    nom: "APPORTEUR_SUPPORTS_TIROIRS_ENABLED",
    libelle: "Supports en quatre tiroirs",
    effet:
      "Le nouvel espace range les supports selon la personne à qui l'on parle, avec une page par support. Éteint : la page des supports d'avant.",
  },
  {
    nom: "APPORTEUR_GUIDES_ENABLED",
    libelle: "Guides et dossier pour les médias",
    effet:
      "Le nouvel espace propose les guides « Pour moi » (page Facebook, médias, publications) et le dossier média au nom de l'apporteur.",
  },
  {
    nom: "APPORTEUR_KIT_RESEAUX_ENABLED",
    libelle: "Kit réseaux",
    effet: "Le kit réseaux sociaux est proposé à l'apporteur.",
  },
  {
    nom: "APPORTEUR_OUTILS_COMMUNICATION_ENABLED",
    libelle: "Mes outils : un seul moteur",
    effet:
      "Dans le nouvel espace, « Mes outils » est dessiné par le moteur du kit réseaux et les couleurs se choisissent.",
  },
  {
    nom: "APPORTEUR_ONGLET_JOURNEE_IA_ENABLED",
    libelle: "Onglet « La Journée IA »",
    effet: "Le nouvel espace propose l'onglet « La Journée IA ».",
  },
  {
    nom: "APPORTEUR_MES_COMMISSIONS_ENABLED",
    libelle: "Page « Mes commissions »",
    effet: "L'apporteur voit ses commissions dans son espace.",
    risque: "argent",
  },
  {
    nom: "APPORTEUR_CARNET_ENABLED",
    libelle: "Ma liste et carnet",
    effet:
      "Le nouvel espace propose « Mon carnet » aux contrats 2.13 : la console n'en lit rien, sauf pour répondre à une demande d'effacement.",
    conteneur: "site-et-worker",
  },
  {
    nom: "APPORTEUR_CARNET_TRANSMISSION_ENABLED",
    libelle: "Carnet : transmettre un contact",
    effet:
      "L'apporteur transmet un contact de son carnet ; la copie est envoyée au CRM. Demande aussi le carnet et la synchronisation du réseau d'apporteurs vers le CRM.",
    risque: "envois",
    conteneur: "site-et-worker",
  },
  {
    nom: "APPORTEUR_COMPLETER_ENABLED",
    libelle: "Compléter une entreprise",
    effet:
      "L'apporteur propose un complément sur une entreprise qu'il a présentée ; un administrateur le valide ou le refuse dans la console.",
    conteneur: "site-et-worker",
  },
  {
    nom: "APPORTEUR_COMPLETER_ENVOI_ENABLED",
    libelle: "Compléter une entreprise : envoi au CRM",
    effet:
      "Les compléments validés en console sont envoyés au CRM. Demande aussi la synchronisation du réseau d'apporteurs vers le CRM.",
    risque: "envois",
    conteneur: "site-et-worker",
  },
  {
    nom: "APPORTEUR_VERIFIER_ENABLED",
    libelle: "Vérifier une entreprise",
    effet:
      "L'apporteur demande si une entreprise est disponible, depuis « Mes entreprises » du nouvel espace. Chaque réponse est enregistrée (article 3.5). Allumer d'abord l'envoi au CRM de la liste « ne pas démarcher », qui en tient compte.",
  },
  {
    nom: "APPORTEUR_ANNUAIRE_ENABLED",
    libelle: "Annuaire des entreprises",
    effet:
      "Le nouvel espace propose « Trouver des entreprises » et « Mes échanges » aux apporteurs dont le contrat en vigueur est la 2.13. Seule la fiche ouverte d'une entreprise « disponible » est enregistrée comme une vérification (article 3.5), jamais la liste. Allumer d'abord l'envoi au CRM de la liste « ne pas démarcher », qui en tient compte.",
  },
  {
    nom: "APPORTEUR_CHALLENGES_CONSOLE_ENABLED",
    libelle: "Challenges : console",
    effet: "La console propose la gestion des challenges.",
  },
  {
    nom: "APPORTEUR_CHALLENGES_ESPACE_ENABLED",
    libelle: "Challenges : espace apporteur",
    effet: "Les challenges publiés sont visibles dans l'espace apporteur.",
    conteneur: "site-et-worker",
  },
  {
    nom: "APPORTEUR_CHALLENGES_PRIMES_ENABLED",
    libelle: "Challenges : primes",
    effet: "Les primes de challenge peuvent être calculées et validées.",
    risque: "argent",
    conteneur: "site-et-worker",
  },
  {
    nom: "APPORTEURS_EMAIL_PRIME_VALIDEE_ENABLED",
    libelle: "Challenges : e-mail « prime validée » à l'apporteur",
    effet: "La personne reçoit un e-mail quand sa prime est validée.",
    conteneur: "site",
  },
  {
    nom: "APPORTEUR_PRIMES_SUR_FACTURE_ENABLED",
    libelle: "Challenges : primes payées sur la facture de la personne",
    effet: "Les factures reçues des apporteurs peuvent être enregistrées, contrôlées puis virées.",
    risque: "argent",
    conteneur: "site-et-worker",
  },
  {
    nom: "APPORTEUR_PRIMES_ACCORD_FACTURE_ENABLED",
    libelle: "Challenges : faire la facture de la prime avec l'accord de la personne",
    effet:
      "La personne peut autoriser, d'un clic, la facture de sa prime ; la console peut saisir un accord reçu par courriel.",
    risque: "argent",
    conteneur: "site-et-worker",
  },
  {
    nom: "APPORTEUR_CHALLENGES_COOPTATION_ENABLED",
    libelle: "Challenges : présenter un contact",
    effet: "Lien personnel et suivi des contacts présentés par un apporteur.",
    conteneur: "site-et-worker",
  },
  {
    nom: "APPORTEUR_CHALLENGES_PALIERS_ENABLED",
    libelle: "Challenges : plusieurs niveaux",
    effet:
      "Les primes suivent le niveau le plus haut atteint, montant en tout et non additionné. Ouvre aussi le budget et ses alertes, le calendrier, l'origine des ventes et l'état du programme.",
    risque: "argent",
    conteneur: "site-et-worker",
  },
  {
    nom: "APPORTEUR_CHALLENGES_PUBLICATION_PROGRAMMEE_ENABLED",
    libelle: "Challenges : publication programmée",
    effet:
      "Un challenge peut être publié tout seul à la date d'un accord enregistré pour lui, ce règlement et cette date.",
    risque: "argent",
    conteneur: "site-et-worker",
  },
  {
    nom: "APPORTEUR_CHALLENGES_PAGE_PUBLIQUE_ENABLED",
    libelle: "Challenges : pages publiques",
    effet: "Le challenge publié en cours peut être lu pour les pages publiques des apporteurs.",
    conteneur: "site-et-worker",
  },
  {
    nom: "APPORTEUR_CHALLENGES_NATURE_ENABLED",
    libelle: "Challenges : récompenses en nature",
    // Recette 99, N4 : tant que le virement ne sait pas déduire un lot, le code les garde fermées.
    effet: CIRCUIT_DE_PAIEMENT_DES_LOTS_PRET
      ? "Une prime peut être réglée par un lot acheté au nom de l'apporteur."
      : "Rien pour l'instant : les lots restent fermés tant que le virement ne sait pas les déduire.",
    risque: "argent",
    conteneur: "site-et-worker",
  },
  {
    nom: "APPORTEUR_CHALLENGES_ANNONCE_ENABLED",
    libelle: "Challenges : annonce au réseau",
    effet: "L'annonce d'un challenge peut partir par e-mail à tout le réseau.",
    risque: "envois",
    conteneur: "site-et-worker",
  },
  {
    nom: "APPORTEUR_CHANGEMENT_EMAIL_ENABLED",
    libelle: "Changement d'adresse e-mail",
    effet: "L'apporteur peut demander à changer son adresse e-mail.",
  },
  {
    nom: "APPORTEUR_CHANGEMENT_IBAN_ENABLED",
    libelle: "Changement de compte bancaire",
    effet: "L'apporteur peut demander à changer le compte sur lequel il est payé.",
    risque: "argent",
    conteneur: "site",
  },
  {
    nom: "APPORTEUR_COMMISSION_TEST_ENABLED",
    libelle: "Commission d'essai",
    effet: "Le calcul de commission d'essai est disponible.",
    risque: "argent",
  },
  {
    nom: "APPORTEUR_ENCAISSEMENT_REJETE_ENABLED",
    libelle: "Encaissement rejeté",
    effet:
      "Le super administrateur peut rouvrir une facture client dont le paiement a été rejeté ; aucun versement ne part sur une facture dont les encaissements ne sont pas enregistrés.",
    risque: "argent",
    conteneur: "site-et-worker",
  },
  {
    nom: "APPORTEUR_SUITE_ACCUEIL_ENABLED",
    libelle: "Suite d'accueil",
    effet:
      "Une semaine après la contresignature, l'apporteur reçoit un seul e-mail de repères (jamais pour un contrat signé avant l'allumage). La « Bienvenue » ne répète plus un lien de dossier déjà parti. À poser sur le site ET sur le worker.",
    conteneur: "site-et-worker",
  },
  {
    nom: "APPORTEUR_VERSEMENT_MENSUEL_ENABLED",
    libelle: "Versement mensuel",
    effet:
      "La console des commissions montre la liste du mois, avec un seul virement par personne. Une facture retardée par une information manquante de l'apporteur a 30 jours à partir de son émission (contrat 2.13 : le 10 du mois qui suit). Un remboursement partiel du client est déduit avant le virement. À poser sur le site ET sur le worker. Ne plus l'éteindre dès qu'une personne est en contrat 2.13 : son versement est promis le 10. Avant d'éteindre, virer ou solder les factures qui portent un avoir en attente.",
    risque: "argent",
    conteneur: "site-et-worker",
  },
  {
    nom: "APPORTEUR_PAIEMENT_TELEGRAM_ENABLED",
    libelle: "Paiement : annonce Telegram",
    effet: "Les paiements sont annoncés sur Telegram.",
    risque: "argent",
    conteneur: "site-et-worker",
  },
  {
    nom: "APPORTEUR_PAIEMENT_TELEGRAM_BOUTON_ENABLED",
    libelle: "Paiement : bouton Telegram",
    effet: "Le bouton de validation d'un paiement fonctionne depuis Telegram.",
    risque: "argent",
  },
  {
    nom: "APPORTEUR_PILOTAGE_CONSOLE_ENABLED",
    libelle: "Pilotage du réseau",
    effet: "La console propose l'écran de pilotage du réseau.",
  },
  {
    nom: "APPORTEUR_RETOURS_ENABLED",
    libelle: "Retours des apporteurs",
    effet:
      "La console propose l'écran « Retours », et une demande d'aide envoyée depuis l'espace y ouvre un retour.",
  },
  {
    nom: "APPORTEUR_EFFACEMENT_CONSOLE_ENABLED",
    libelle: "Effacer un apporteur à sa demande",
    effet:
      "Le super administrateur peut effacer un apporteur depuis sa fiche, après un aperçu et deux confirmations. « À traiter » propose de retirer les numéros vérifiés depuis plus de cinq ans. Rien ne part tout seul.",
  },
  {
    nom: "APPORTEURS_CONTRAT_2_11",
    libelle: "Contrat version 2.11",
    effet:
      "Qui n'a jamais signé reçoit le contrat 2.11 à signer ; l'avenant n° 2 peut être proposé et accepté. Ne s'allume que si la notice publique des personnes présentées annonce trois ans.",
    risque: "argent",
    conteneur: "site-et-worker",
  },
  {
    nom: "APPORTEURS_CONTRAT_2_12",
    libelle: "Contrat version 2.12",
    effet:
      "Seulement si le contrat 2.11 est allumé aussi : qui n'a jamais signé reçoit le contrat 2.12 (paragraphe « Garantie ») et l'avenant n° 3 peut être proposé, accepté et enregistré.",
    risque: "argent",
    conteneur: "site",
  },
  {
    nom: "APPORTEURS_CONTRAT_2_13",
    libelle: "Contrat version 2.13",
    effet:
      "Seulement si le contrat 2.11 et le versement mensuel sont allumés aussi (versement mensuel : site ET worker, à allumer avant) : qui n'a jamais signé reçoit le contrat 2.13 et l'avenant n° 4 peut être proposé, accepté et enregistré.",
    risque: "argent",
    conteneur: "site",
  },
  {
    nom: "APPORTEURS_VALIDATION_RDV",
    libelle: "Validation par rendez-vous",
    effet:
      "Pour les contrats 2.8 et suivants : une déclaration est validée par un rendez-vous (rapproché tout seul ou validé à la console), plus par le silence de l'entreprise.",
    risque: "argent",
    conteneur: "site-et-worker",
  },
  {
    nom: "APPORTEURS_RESERVATION_SUFFIT",
    libelle: "La réservation d'un rendez-vous suffit",
    effet:
      "Pour un contrat 2.11 et suivants : réserver un rendez-vous suffit à valider la déclaration, sans attendre qu'il ait lieu. Ne compte que si la validation par rendez-vous est allumée.",
    risque: "argent",
    conteneur: "site-et-worker",
  },
  {
    nom: "APPORTEURS_LIEN_RESERVATION_ENABLED",
    libelle: "Lien de réservation d'une déclaration",
    effet:
      "Chaque nouvelle déclaration reçoit un lien de réservation personnel, montré dans l'espace ; un rendez-vous pris par ce lien est rattaché à la déclaration.",
    conteneur: "site-et-worker",
  },
  {
    nom: "APPORTEURS_CONTACT_AUTO",
    libelle: "E-mail automatique à l'entreprise déclarée",
    effet:
      "Deux heures après une déclaration, l'e-mail « m'a parlé de vous » part tout seul à l'entreprise si les contrôles passent (10 par jour et par apporteur) ; une entreprise indisponible ou déjà cliente est écartée sans clic.",
    risque: "envois",
    conteneur: "site-et-worker",
  },
  {
    nom: "APPORTEURS_DECLARATION_EMAILS_ENABLED",
    libelle: "E-mails de réservation à l'apporteur",
    effet:
      "Trois e-mails à l'apporteur : accusé de déclaration avec la date de fin, point 10 jours avant la fin sans rendez-vous, fin de la réservation.",
    risque: "envois",
    conteneur: "site-et-worker",
  },
  {
    nom: "APPORTEURS_EMAIL_REFUS",
    libelle: "E-mail « entreprise non retenue »",
    effet:
      "Quand la console note que l'entreprise dit ne pas connaître l'apporteur, un e-mail l'annonce à l'apporteur (un seul par présentation).",
    risque: "envois",
    conteneur: "site",
  },
  {
    nom: "APPORTEURS_KBIS_AUTO",
    libelle: "Demande de Kbis automatique",
    effet:
      "Chaque heure, pour un dossier dont le registre public ne répond pas, une demande de Kbis part à l'apporteur, puis une relance sept jours après.",
    risque: "envois",
    conteneur: "worker",
  },
  {
    nom: "APPORTEURS_PURGE_RGPD",
    libelle: "Purge automatique des données",
    effet:
      "Rien : la purge automatique est neutralisée dans le code, aucune valeur n'efface quoi que ce soit.",
    conteneur: "worker",
  },
];
