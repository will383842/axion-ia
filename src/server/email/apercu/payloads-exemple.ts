/**
 * Le jeu de donnees d'exemple qui alimente l'apercu des gabarits d'e-mail.
 *
 * ## UN SEUL OBJET POUR LES 42 GABARITS — et pourquoi
 *
 * L'evidence serait un jeu de donnees par gabarit : 42 objets a ecrire, a
 * relire, et a corriger un par un le jour ou un champ change de nom. C'est
 * exactement le motif qui a produit les trois oranges divergents de ce depot.
 *
 * A la place : un seul objet qui porte les 118 champs declares par l'ensemble
 * des gabarits. Chaque composant lit `payload as Payload` et ne touche qu'aux
 * siens — il rend donc complet, et ignore les autres.
 *
 * Consequence heureuse : un gabarit neuf dont les champs portent des noms deja
 * connus s'apercoit sans rien ecrire ici.
 *
 * Et quand il introduit un champ inconnu, `payloads-exemple.spec.ts` rougit :
 * il relit les interfaces `Payload` des 42 fichiers et verifie que chaque champ
 * NON optionnel figure ci-dessous. La garde est donc DERIVEE du code, pas une
 * liste recopiee qui vieillirait en silence.
 *
 * ## Aucune donnee reelle
 *
 * Noms fictifs, domaine `.invalid` (reserve par la RFC 2606, donc non
 * routable), liens vers `exemple.invalid`. Un apercu ne doit jamais afficher un
 * vrai prospect, ni un lien qui pointe vers la production — un clic depuis la
 * console ouvrirait une page reelle au nom de quelqu'un.
 */

import {
  remplirAcceptationAppel,
  remplirPropositionAppel,
  sha256TexteAppel,
} from "@/features/apporteurs-reseau/avenant-page/texte-option-appel";
import { phrasesDeLEncart } from "@/features/apporteurs-reseau/challenge-regles";
import { euros } from "@/features/apporteurs-reseau/regles";
import { SEUIL_VIGILANCE_LIBELLE } from "@/lib/vigilance";
import { SITE_URL } from "@/lib/site-url";

// `apporteur-challenge-annonce` : un challenge FICTIF de janvier 2027, par la MÊME fonction que l'encart de l'espace
// (la règle de l'e-mail est celle de l'encart, mot pour mot).
const ENCART_EXEMPLE = phrasesDeLEncart({
  produit: "journee-ia",
  seuil: 10,
  primeHtCents: 200_000,
  debutLe: "2027-01-01",
  finLe: "2027-01-31",
  paiementJusquAu: "2027-03-31",
});

/** Copie fictive de l'avenant d'appel accepté : le modèle figé, rempli de valeurs d'exemple. */
export function texteAvenantExemple(): string {
  const propose = remplirPropositionAppel({
    societeIdentite: "société par actions simplifiée (exemple)",
    apporteurPartie: "Camille Exemple",
    apporteurStatut: "Entrepreneur individuel",
    apporteurSiren: "123 456 782",
    apporteurEtablissement: "dont le siège est 1 rue de l'Exemple, 69000 Lyon",
    apporteurRepresentant: ", agissant en son nom propre",
    versionSignee: "2.9",
    dateContresignature: "1 décembre 2026",
    contratSigneSha256: "a".repeat(64),
  });
  return remplirAcceptationAppel(propose, {
    apporteurSignataire: "Camille EXEMPLE",
    dateAcceptation: "10 décembre 2026 à 11 h 00 (heure de Paris)",
    texteSha256: sha256TexteAppel(propose),
  });
}

/**
 * Ce qui remplit les [crochets] des e-mails aux formateurs indépendants (`formateur-independant-textes.ts`) :
 * la clé est le texte EXACT du crochet. Tout est FICTIF. Un même crochet sert à plusieurs e-mails (« [date] »,
 * « [motif] »…) : chaque valeur est choisie pour se lire dans tous ; une variante peut la remplacer.
 * « [journées] » et « [période] » se déduisent de N, M et des deux dates, comme à l'envoi.
 */
const VALEURS_FORMATEUR_EXEMPLE: Readonly<Record<string, string>> = {
  // Court exprès : l'objet de `formateur-formation-annulee` porte l'intitulé ET la date (60 caractères au plus).
  intitulé: "IA au bureau",
  date: "15 septembre 2026",
  jour: "mardi 15 septembre",
  heure: "11:00",
  "HH:MM": "11:00",
  "date, un mois après": "15 octobre 2026",
  "date de début": "15 septembre 2026",
  "date de fin": "16 septembre 2026",
  N: "2",
  M: "0",
  lieu: "Lyon",
  code: "123456",
  durée: "15 minutes",
  // Argent : montants et numéros d'exemple, coordonnées bancaires impossibles (que des zéros).
  montant: "1 450,00",
  total: "1 450,00",
  "le cas échéant": "(compris dans les honoraires)",
  numéro: "EX-2026-001",
  "numéro de l'avoir": "EX-AV-2026-001",
  "numéro de la nouvelle facture": "EX-2026-002",
  "coordonnées bancaires d'Axion":
    "Société Exemple · IBAN FR00 0000 0000 0000 0000 0000 000 · BIC EXEMPLEX",
  // Motifs et précisions.
  motif: "un justificatif d'activité en cours",
  "motif : changement d'organisation du client / autre choix d'Axion":
    "changement d'organisation du client",
  "motif : illisible / périmée / ne correspond pas à votre nom / incomplète": "illisible",
  "motif : à votre demande / à notre demande, avec un préavis de 30, 60 ou 90 jours":
    "à votre demande, avec un préavis de 30 jours",
  "motif : entreprise ou numéro de déclaration devenus caducs / manquement grave":
    "votre numéro de déclaration étant devenu caduc",
  "motif écrit par vous": "le nombre de journées facturées est celui des feuilles de présence",
  "fait précis, écrit par Will": "deux feuilles de présence n'ont pas été signées",
  "liste courte": "l'article sur les délais de paiement est plus détaillé",
  "ce qui change": "la formation commence à 9 h 30 au lieu de 9 h",
  nature: "votre adresse",
  "nature : votre adresse / votre régime de TVA / votre compte bancaire": "votre adresse",
  "la pièce": "votre attestation d'assurance RC pro",
  // Messages internes.
  "identifiant court": "demo-0000",
  "vert / orange / rouge": "vert",
  "type de pièce": "attestation d'assurance RC pro",
  "lien console": "https://exemple.invalid/lien-de-demonstration",
  "lien console « Vérifier et contresigner »": "https://exemple.invalid/lien-de-demonstration",
};

/** F30, variantes : « La raison : [motif] » demande une raison, pas une pièce manquante. */
const VALEURS_MISSION_RETIREE = {
  ...VALEURS_FORMATEUR_EXEMPLE,
  motif: "changement d'organisation du client",
};

export const PAYLOAD_EXEMPLE: Readonly<Record<string, unknown>> = {
  // `apporteur-page-en-ligne` (F1a) : adresse de la page de démonstration, sur le site (le gabarit refuse un autre hôte).
  adresse: `${SITE_URL}/fr/equipe/camille-lyon`,
  amountTtc: "1 450,00 €",
  appels: 12,
  auditType: "Audit IA",
  avecCoordonnees: true,
  bodyMarkdown: "Bonjour, voici le message d'exemple utilisé pour l'aperçu de ce gabarit.",
  bookingId: "demo-0000",
  budget: "10 000 – 25 000 €",
  calendlyUrl: "https://exemple.invalid/lien-de-demonstration",
  cancelUrl: "https://exemple.invalid/lien-de-demonstration",
  demandeId: "demo-demande-0000",
  // `apporteur-apres-echange` : le bouton « recevoir mon contrat » et les pièces d'un premier envoi.
  demandeUrl: "https://exemple.invalid/lien-de-demonstration",
  piecesJointes: ["rejoindre-le-reseau", "fiche-commissions", "fiche-loi-ia", "affiche-challenge"],
  dossierUrl: "https://exemple.invalid/lien-de-demonstration",
  downloadToken: "jeton-de-demonstration",
  etape: "j2",
  expireLe: "2026-12-19T10:00:00.000Z",
  inviteId: "00000000-0000-4000-8000-000000000000",
  memberId: "00000000-0000-4000-8000-000000000001",
  cancellationWindow: "14 jours",
  candidatures: 3,
  changeNote: "Bonjour, voici le message d'exemple utilisé pour l'aperçu de ce gabarit.",
  checkoutUrl: "https://exemple.invalid/lien-de-demonstration",
  city: "Grenoble",
  clientNom: "Camille Dupont",
  companyName: "Atelier Lumen",
  confirmToken: "jeton-de-demonstration",
  consignesAcces:
    "Se présenter à l'accueil du bâtiment B, badge visiteur à retirer. Parking visiteurs au sous-sol -1.",
  consoleUrl: "https://exemple.invalid/lien-de-demonstration",
  contactName: "Camille Dupont",
  // `apporteur-accueil` : la date de contresignature, déjà formatée.
  dateContreSignature: "3 mars 2027",
  // `apporteur-attribution-confirmee` (variante « confirmée ») : champ facultatif, donné pour que
  // l'aperçu montre la ligne « Date de la validation ». Date fictive.
  dateValidation: "8 octobre 2026",
  contactNom: "Camille Dupont",
  contactSurPlace: "Camille Dupont — 06 00 00 00 00",
  contestationAvantLabel: "18 septembre 2026",
  contexte: "Bonjour, voici le message d'exemple utilisé pour l'aperçu de ce gabarit.",
  conversations: 38,
  dateCandidature: "28 août 2026",
  dateDebut: "lundi 15 septembre 2026",
  dateDebutFormation: "lundi 15 septembre 2026",
  dateEcheance: "30 septembre 2026",
  dateEcheanceLabel: "30 septembre 2026",
  dateFin: "mardi 16 septembre 2026",
  dateFinFormation: "mardi 16 septembre 2026",
  dateLimiteReponse: "lundi 15 septembre 2026",
  dateValiditeLabel: "30 septembre 2026",
  demandes: 7,
  demandesGuide: 2,
  // Demande de contresignature au formateur (2026-09-15) : une ligne par
  // demi-journée signée par les stagiaires et non contresignée.
  demiJournees: ["mardi 15 septembre 2026 — matin", "mardi 15 septembre 2026 — après-midi"],
  deposeeLe: "28 août 2026",
  destinataireNom: "Camille Dupont",
  dureeMinutes: 45,
  effectif: "8 inscrits (10 prévus)",
  effectueLe: "28 août 2026",
  estAvoir: false,
  experiences: 2,
  expiresAt: "28 août 2026 à 18:00",
  expiresHours: 48,
  expiresInMin: 30,
  exportUrl: "https://exemple.invalid/lien-de-demonstration",
  extrait: "Bonjour, voici le message d'exemple utilisé pour l'aperçu de ce gabarit.",
  familleLabel: "Audit IA",
  formateurNom: "Camille Dupont",
  formateurPrenomNom: "Camille Dupont",
  // Contrat de travail du salarié (2026-09-12). ⚠️ Une date d'embauche AU
  // PASSÉ : l'aperçu sert à relire le texte, et une date future ferait lire
  // « entrée en fonction le … » comme une projection plutôt qu'un fait.
  natureContrat: "CDI",
  poste: "Formateur en intelligence artificielle",
  dateEmbauche: "01/10/2026",
  numeroPiece: "AXI-DOC-2026-050",
  fteRecovered: 0.4,
  headcount: 24,
  // `format` et `moment` servent aux DEUX familles de rappel (rendez-vous
  // commercial et entretien de recrutement) : les deux lisent le même
  // vocabulaire, une seule valeur d'exemple suffit aux deux aperçus.
  format: "visio",
  heure: "11:00",
  horaires: "lun. 15/09 09:00–17:00 · mar. 16/09 09:00–12:30",
  implType: "Audit IA",
  industry: "Industrie",
  interventionLabel: "Audit IA",
  interventionType: "Audit IA",
  invoiceNumber: "F-2026-0142",
  // Délai réel avant le démarrage : l'objet et le titre de la convocation
  // formateur en dérivent. Sans lui, l'aperçu retomberait sur le repli neutre.
  joursAvantDebut: 7,
  joursOpposition: 30,
  joursRetard: 12,
  leaderName: "Camille Dupont",
  // Ajouté le 2026-09-05 : `piece-exemplaire-signe` (lot A) déclarait ce champ
  // requis sans valeur d'exemple, et son aperçu s'affichait troué en silence.
  libellePiece: "la convention de formation",
  libelleQuestionnaire: "Questionnaire de positionnement",
  lienPresence: "https://exemple.invalid/lien-de-demonstration",
  lienEmargement: "https://exemple.invalid/lien-de-demonstration",
  // Lien de connexion COMPLET — ADR 0048 §4.1. Le seul e-mail qui le porte est
  // le rappel de la veille : la convocation, elle, n'en montre que l'hôte.
  lienVisio: "https://exemple.invalid/lien-de-demonstration",
  lienEnquete: "https://exemple.invalid/lien-de-demonstration",
  lienEspace: "https://exemple.invalid/lien-de-demonstration",
  lienFacture: "https://exemple.invalid/lien-de-demonstration",
  lienPortail: "https://exemple.invalid/lien-de-demonstration",
  // Espace client (L3) : le rendu exige l'hôte du site et le chemin d'accès ; faux jeton lisible.
  lienEspaceClient: `https://${new URL(SITE_URL).host}/fr/espace-client/acces/jeton-de-demonstration`,
  lienQuestionnaire: "https://exemple.invalid/lien-de-demonstration",
  lienReponse: "https://exemple.invalid/lien-de-demonstration",
  lieu: "+33 7 00 00 00 00",
  lieuAdresseComplete: "12 rue de l'Exemple, 38000 Grenoble",
  lieuSalle: "Salle Fraunces",
  magicLink: "https://exemple.invalid/lien-de-demonstration",
  messageLibre: "Bonjour, voici le message d'exemple utilisé pour l'aperçu de ce gabarit.",
  messagePersonnalise: "Bonjour, voici le message d'exemple utilisé pour l'aperçu de ce gabarit.",
  modalite: "Audit IA",
  // L5d : sans « cas » connu, les e-mails de changement de session refusent de se rendre.
  cas: "modification",
  changements: ["dates"],
  moment: "j1",
  montantDu: "1 450,00 €",
  montantLabel: "1 450,00 €",
  montantHtLabel: "1 450,00 €",
  montantTvaLabel: "290,00 €",
  montantTtcLabel: "1 740,00 €",
  // Offres de priorité (lot L5, sans émetteur allumé) : exemple FICTIF, heures et dates déjà mises en forme.
  limite: "18 h 00",
  rappelA: "17 h 00",
  fonction: "gérante",
  metier: "menuiserie",
  villeEntreprise: "Villefictive",
  creneauCourt: "jeudi matin",
  creneauLong: "jeudi matin (17 décembre)",
  collaborateur: "Dominique",
  appelLe: "aujourd'hui à 14 h 20",
  // Règle « appel réel » (lot S3, onze gabarits dormants) : version de charge exigée, et les champs que seuls
  // ces gabarits lisent. Exemples FICTIFS ; aucune coordonnée de client.
  v: 1,
  secteur: "menuiserie",
  departement: "Rhône",
  besoin: "gagner du temps sur les devis",
  dateDeclaration: "17 décembre",
  question: "Quelle était la durée de l'appel ?",
  decision: "appel maintenu",
  // `apporteur-file-attente-premier-rang` (gabarit livré avant son émetteur) : exemple FICTIF.
  entreprise: "Société Exemple",
  jusquAu: "12 décembre 2026",
  // `apporteur-avenant-*` (lot S4, sans émetteur) : exemple FICTIF.
  versionSignee: "2.6",
  dateEffet: "15 décembre 2026",
  // `apporteur-avenant-appel-enregistre` : la copie de l'avenant accepté (texte fictif rempli).
  texteAvenant: texteAvenantExemple(),
  // `apporteur-releve-mensuel` (gabarit dormant) : exemple FICTIF, tout est facultatif.
  mois: "octobre 2026",
  totalMois: "1 450,00 €",
  nombreCommissions: 3,
  report: "290,00 €",
  delaiForme: "30 jours",
  delaiCalcul: "12 mois",
  delaiReponse: "30 jours",
  pdfR2Key: "exemple/releve-de-demonstration.pdf",
  cgvVersionLabel: "4 octobre 2026",
  newsletter: 120,
  nom: "Dupont",
  nomFamille: "Dupont",
  notes: "Bonjour, voici le message d'exemple utilisé pour l'aperçu de ce gabarit.",
  numero: "F-2026-0142",
  numeroFacture: "F-2026-0142",
  numeroSession: "SESS-2026-018",
  // Lot OPCO A8 — `opco-suivi-entreprise` (variante « envoi » par défaut).
  intituleFormation: "Piloter son activité avec l'IA",
  dateDebutSession: "14/09/2026",
  nomOpco: "OPCO Atlas",
  offerTitle: "Piloter son activité avec l'IA",
  offre: "Piloter son activité avec l'IA",
  oppositionUrl: "https://exemple.invalid/lien-de-demonstration",
  periodeLabel: "août 2026",
  originalSubmissionExcerpt:
    "Bonjour, voici le message d'exemple utilisé pour l'aperçu de ce gabarit.",
  ouvertParOrganisme: true,
  paidAt: "28 août 2026",
  paymentType: "Audit IA",
  pdfUrl: "https://exemple.invalid/lien-de-demonstration",
  penalitesLabel: "40,00 € de pénalités",
  pitch: "Bonjour, voici le message d'exemple utilisé pour l'aperçu de ce gabarit.",
  portalUrl: "https://exemple.invalid/lien-de-demonstration",
  prenom: "Camille",
  // `apporteur-challenge-annonce` : la règle et la rassurance de l'encart (le titre : voir `VARIANTES_EXEMPLE`).
  regle: ENCART_EXEMPLE.principale,
  rassurance: ENCART_EXEMPLE.rassurance,
  questionnaireEnAttente: true,
  raisonSociale: "Atelier Lumen",
  reasonCode: "INDISPONIBLE",
  reference: "SESS-2026-018",
  refundPercentage: 50,
  reportUrl: "https://exemple.invalid/lien-de-demonstration",
  rescheduleUrl: "https://exemple.invalid/lien-de-demonstration",
  retryUrl: "https://exemple.invalid/lien-de-demonstration",
  roleLibelle: "formateur principal",
  rows: [{ label: "Ligne d'exemple", value: "1 450,00 €" }],
  savedEurHigh: 24000,
  savedEurLow: 12000,
  savedEurPerYear: 18000,
  savedHoursPerYear: 320,
  sectorLabel: "Industrie",
  signataireNom: "Camille Dupont",
  signature: "Williams\nAxion-IA.com",
  signatureUrl: `${SITE_URL}/fr/portail/signer/jeton-de-demonstration`,
  // Identité structurée : « Bonjour Monsieur Dupont, » (devis-envoi, relance-devis-client).
  salutation: { civilite: "monsieur", nomFamille: "Dupont" },
  pieceJointe: true,
  size: "24 salariés",
  slotTitre: "Créneau du 3 septembre à 13:00",
  soldePartiel: false,
  sourceFormat: "Audit IA",
  sourceUrl: "https://exemple.invalid/lien-de-demonstration",
  stagiairePrenomNom: "Camille Dupont",
  subject: "Votre demande",
  submissionId: "demo-0000",
  // Alerte interne : sans ces trois champs, l'apercu affichait
  // « [INFO] Alerte formation — undefined ».
  niveau: "critique",
  code: "FACTURE_IMPAYEE",
  titre: "Facture arrivée à échéance sans règlement",
  guichet: "Administration",
  sousTraitantNom: "Camille Roux",
  telephone: "+33 7 00 00 00 00",
  titreFormation: "Piloter son activité avec l'IA",
  ton: "professionnel",
  // Les noms de champs suivent `TopTask` de `roi-report.tsx` : `hours` et
  // `eur`, pas `hoursPerYear`/`eurPerYear`. Un nom approchant rendait « NaN ».
  topTasks: [
    { label: "Devis et relances", hours: 120, eur: 6600, weeks: 3 },
    { label: "Comptes rendus d'entretien", hours: 90, eur: 4950, weeks: 2 },
  ],
  type: "Audit IA",
  typeDocument: "Audit IA",
  unsubscribeToken: "jeton-de-demonstration",
  version: "v2",
  ville: "Grenoble",
  // Lot L1a — résiliation du contrat d'apporteur (gabarits sans émetteur).
  fondement: "11.2",
  notifieeLe: "25 novembre 2026",
  effetLe: "25 décembre 2026",
  miseEnDemeureLe: "5 novembre 2026",
  motif: "Motif d'exemple, saisi par l'administrateur.",
  // `apporteur-non-commissionne` : sans lui l'aperçu montrait « » (guillemets vides).
  motifNonCommissionne: "Produit d'exemple, créé après la signature du contrat.",
  departSixMois: "reservation",
  articleContrat: "annexe 1, A1.8",
  argentEnJeu: true,
  lien: "https://exemple.invalid/lien-de-demonstration",
  // Lot 2 « changement de compte bancaire » : fins de compte fictives (4 caractères, jamais d'IBAN).
  nouveauFin: "5678",
  ancienFin: "1234",
  // Liens de la forme exigée par le gabarit (https, origine du site, chemin de demande) : sans
  // eux l'e-mail 1 refuse de se rendre.
  lienConfirmer: `https://${new URL(SITE_URL).host}/apporteur/dossier/compte/demande-de-demonstration/signature-a`,
  lienBloquer: `https://${new URL(SITE_URL).host}/apporteur/dossier/compte/demande-de-demonstration/signature-b`,
  // Changement d'adresse e-mail (plan 2026-12-12, lot 1) : liens de la forme exigée par `apporteur-email.tsx`
  // (https, origine du site, `/apporteur/dossier/email/<demande>/<signature>`), adresses déjà masquées, et
  // « ancienne » pour `apporteur-email-change` (sans elle ce gabarit refuse de se rendre).
  lienConfirmerEmail: `https://${new URL(SITE_URL).host}/apporteur/dossier/email/demande-de-demonstration/signature-a`,
  lienOpposerEmail: `https://${new URL(SITE_URL).host}/apporteur/dossier/email/demande-de-demonstration/signature-b`,
  nouveauMasque: "n***@exemple.invalid",
  ancienMasque: "a***@exemple.invalid",
  pourAdresse: "ancienne",
  // Chantier QNC, L09 — réclamations (accusé et réponse signée).
  recueLe: "16 octobre 2026",
  reponseAvant: "6 novembre 2026",
  reponse:
    "Bonjour, voici la réponse d'exemple utilisée pour l'aperçu de ce gabarit. La salle est désormais confirmée par écrit 48 h avant chaque session.",
  signataireQualite: "Responsable qualité",
  organisme: "Axion-IA SAS",
  // E-mails aux formateurs indépendants : les [crochets] de leurs textes (et le code de `devis-code-signature`).
  valeurs: VALEURS_FORMATEUR_EXEMPLE,
} as const;

/**
 * Les VARIANTES d'un gabarit partagé, validées à part par Will (registre « texte
 * validé », clé `<gabarit>#<variante>`) : chacune a son aperçu, pour être relue
 * avant d'être validée. La page d'aperçu les lit par `?variante=<nom>` ; les
 * champs ci-dessous s'ajoutent au jeu commun.
 */
export const VARIANTES_EXEMPLE: Readonly<
  Record<string, Readonly<Record<string, Readonly<Record<string, unknown>>>>>
> = {
  // F1a : les deux paragraphes facultatifs de « Votre page est en ligne » sont visibles à l'aperçu.
  "apporteur-page-en-ligne": {
    "corrections-de-forme": { modifieeSurLeFond: true },
    "avec-avenant": { informationDemandes: "avec_avenant" },
  },
  // Lot L11b-ux — F23 chiffrée : le montant avant « J'accepte ».
  "formateur-mission-proposee": {
    honoraires: {
      variante: "honoraires",
      lignesJours: [
        "mardi 15 septembre 2026 · matin et après-midi",
        "mercredi 16 septembre 2026 · matin et après-midi",
      ],
      lieuMission: "12 rue de l'Exemple, 69003 Lyon",
      ligneHonoraires: "2 journées × 350 € HT = 700 € HT",
      ligneDeplacement: "forfait de 80 € HT par journée de déplacement",
    },
  },
  // L11e — fin de mission, lettre non signée (étape 2 du payload), validée à part.
  "formateur-mission-retiree": {
    "lettre-non-signee": { etape: 2, valeurs: VALEURS_MISSION_RETIREE },
    // Lot C (M11) — mission acceptée sans lettre (étape 3), validée à part.
    "sans-lettre": { etape: 3, valeurs: VALEURS_MISSION_RETIREE },
    // Lot L8-5 — annulation à moins de 72 heures (étapes 4 et 5).
    "indemnite-lettre-non-signee": { etape: 4, valeurs: VALEURS_MISSION_RETIREE },
    "indemnite-sans-lettre": { etape: 5, valeurs: VALEURS_MISSION_RETIREE },
  },
  "formateur-formation-annulee": {
    "lettre-non-signee": { etape: 2 },
    "sans-lettre": { etape: 3 },
    "indemnite-lettre-non-signee": { etape: 4 },
    "indemnite-sans-lettre": { etape: 5 },
  },
  // Annonces de l'avoir client (art. 4.5) : sans pièce jointe, montants en chaînes formatées.
  // Exemples en centimes passés par euros() : aucun montant écrit en dur.
  "apporteur-commission-avoir-client": {
    reduite: {
      variante: "reduite",
      avant: euros(60_000),
      apres: euros(30_000),
      annulationLe: "12 novembre 2026",
    },
    annulee: { variante: "annulee", avant: euros(60_000), annulationLe: "12 novembre 2026" },
    reprise: { variante: "reprise", repris: euros(30_000), annulationLe: "12 novembre 2026" },
  },
  // Variantes de l'issue de l'échange et de la fin de contrat : chacune a son aperçu, pour que
  // le pré-en-tête et le corps relus soient ceux de la variante, pas ceux de la variante par défaut.
  "lead-apporteur-recu": {
    "dossier-commence": { variante: "dossier-commence" },
    "vsl-abandon": { variante: "vsl-abandon" },
    "vsl-etape2": { variante: "vsl-etape2" },
  },
  "lead-apporteur-relance": {
    j7: { etape: "j7" },
    vsl: { variante: "vsl" },
  },
  "apporteur-page-invitation": {
    // Le texte #1 (invitation) est déjà l'aperçu par défaut : une variante identique ferait rougir `famille-apporteur-habillage-commun`.
    "rappel-1": { variante: "invitation", rappel: 1 },
    "rappel-2": { variante: "invitation", rappel: 2 },
    "accord-v2": { variante: "accord_v2" },
  },
  "apporteur-apres-echange": {
    "rappel-1": { rappel: 1 },
    "rappel-2": { rappel: 2 },
  },
  "apporteur-invitation-relance": {
    j7: { etape: "j7" },
    offre: { offreEmploi: "Chargé de projet IA" },
  },
  "apporteur-page-precisions": {
    "avec-photo": {
      motifs: [
        "Votre présentation pourrait en dire un peu plus sur vous : votre parcours, ce qui vous plaît.",
      ],
      photoMotif: "La photo est nette et bien éclairée",
    },
  },
  "apporteur-page-refusee": {
    "avec-mot": {
      note: "Votre présentation reste trop courte : dites-nous un peu plus sur votre parcours.",
    },
  },
  "apporteur-invitation-appel": {
    offre: { offreEmploi: "Chargé de projet IA" },
  },
  // Prime validée : les deux variantes (la personne fait sa facture, ou nous la faisons).
  "apporteur-prime-validee": {
    "facture-a-envoyer": {
      titre: "Prime exceptionnelle de janvier 2027",
      montant: "2 000,00 €",
      surFacture: true,
      adresse: "factures@exemple.invalid",
      recevoirAvant: "2 avril 2027",
      datePromise: "10 avril 2027",
      aEcrire: ["Vos nom, adresse et numéro SIREN."],
    },
    "rien-a-faire": {
      titre: "Prime exceptionnelle de janvier 2027",
      montant: "2 000,00 €",
      surFacture: false,
      versementLe: "10 avril 2027",
    },
  },
  // Annonce d'un challenge : le titre du challenge fictif de janvier 2027 (la règle est dans le jeu commun).
  "apporteur-challenge-annonce": {
    "janvier-2027": { titre: "Prime exceptionnelle de janvier 2027" },
  },
  "apporteur-attribution-confirmee": {
    prolongee: { variante: "prolongee" },
  },
  // E4a : aucune coordonnée du client dans l'e-mail ; variante par défaut = demande avec suite dans l'espace, l'autre = sans suite.
  "apporteur-demande-via-page": {
    "avec-espace": {
      entreprise: "Entreprise Exemple",
      rappelSouhaite: true,
      fenetreFin: "15/12",
    },
    "sans-coordonnees": { avecCoordonnees: false },
  },
  // E7a : la relance J+2 est l'aperçu par défaut (`etape: "j2"`), la dernière a le sien.
  "entreprise-demande-page-relance": {
    j7: { etape: "j7" },
  },
  // Demande de pièces de vigilance : la relance (« Petit rappel », objet distinct) et le
  // renouvellement semestriel de l'attestation ont chacun leur texte.
  "apporteur-vigilance": {
    relance: { relance: 1 },
    renouvellement: { variante: "renouvellement" },
  },
  "apporteur-kbis-a-deposer": {
    relance: { relance: 1 },
  },
  "apporteur-regime-tva": {
    annulation: { annule: true, effetAu: "1er janvier 2027" },
  },
  "apporteur-issue-retenu": {
    signe: { dossierSigne: true },
    "lien-deja-envoye": { lienDossierDejaEnvoye: true },
  },
  "apporteur-resiliation-notifiee": {
    "11.1-apporteur": { fondement: "11.1-apporteur" },
    "12.5": { fondement: "12.5" },
  },
  // F3 : la phrase « page retirée » est visible à l'aperçu.
  "apporteur-resiliation-effective": {
    "page-retiree": { pageRetiree: true },
  },
  "apporteur-manquement": {
    parrain: { parrain: true },
    "avoir-seul": { avoirSeul: true },
  },
  // Lot G1 — F40 à l'approche du seuil de vigilance (étape 4), validée à part.
  "formateur-vigilance": {
    "approche-seuil": { etape: 4, valeurs: { montant: SEUIL_VIGILANCE_LIBELLE } },
  },
};
