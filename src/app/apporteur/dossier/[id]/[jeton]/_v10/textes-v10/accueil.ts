/** Textes de l'Accueil V10 (écran E-02, aguerri). Tous les textes visibles vivent ici. */
export const TEXTES_ACCUEIL_V10 = {
  /** Liens montrés par les ancres `#depot` et `#compte` des e-mails (`AncresDuDepot`). */
  ancreDepot: "Déposer mes documents",
  ancreCompte: "Mon compte bancaire",
  phraseHeros: "Voici ce qui compte aujourd'hui pour vos entreprises.",
  declarer: "Déclarer une entreprise",
  // L'en-tête de la feuille de calendrier : avec le jour et le mois, lit « au plus tard le 10 janvier 2027 ».
  auPlusTardLe: "au plus tard le",
  activiteTitre: "Mon activité en bref",
  activitePeriode: "Les six derniers mois de versements",
  prochainVersement: "Prochain versement",
  versementEnVerification: "En vérification",
  duFactureEnPreparation: "Montant dû : facture en préparation.",
  // Jamais un jour ferme : « au plus tard », avec la même règle que « Mes commissions ».
  versementAuPlusTardLe: (date: string) => `au plus tard le ${date}`,
  voirActivite: "Voir mon activité",
  entreprisesTitre: "Mes entreprises en cours",
  entreprisesVide: "Vos entreprises s'afficheront ici.",
  entreprisesAucuneEnCours:
    "Aucune entreprise en cours. Vos entreprises terminées sont dans Mes entreprises.",
  voirToutes: "Voir toutes mes entreprises",
  clientsTitre: "Pour mes clients",
  ficheJourneeIa: "Fiche Journée IA",
  imprimer: "Imprimer",
  carte: "Ma carte de visite",
  telechargerCarte: "Télécharger ma carte",
  raccourcisTitre: "Raccourcis",
  imprimerFiche: "Imprimer une fiche",
  partagerPage: "Partager ma page",
  voirChallenge: "Voir le challenge",
  lireReglement: "Lire le règlement",
  reglementFaitFoi: "Le règlement fait foi.",
  supportsTitre: "Mes supports",
  declareesEtProtegees: (d: number, p: number) =>
    `${d} déclarée${d > 1 ? "s" : ""}, ${p} réservée${p > 1 ? "s" : ""} ou protégée${p > 1 ? "s" : ""}`,
  raccourciTrouver: "Trouver une entreprise",
  raccourciImages: "Mes images",
  raccourciEcrire: "Écrire à l'équipe",
  nouveautesTitre: "Nouveautés",
  questionTitre: "Une question ?",
  questionLigne: "Notre équipe vous répond.",
  allerAide: "Aller dans l'aide",
  // Challenges : l'annonce du mois suivant et les règlements passés (mêmes mots que l'accueil actuel)
  aVenir: (titre: string) => `À venir : ${titre}`,
  reglementsPasses: "Règlements des challenges passés",
  // Ma page web : le retrait promis « depuis mon espace »
  retirerPage: "Retirer ma page du site",
  // Fiches éteintes : mêmes mots que les vignettes de l'accueil actuel
  entreprisesSuivies: "Entreprises suivies",
  verseDouzeMois: "Versé sur 12 mois",
  // Premier jour (aucune déclaration, 30 jours au plus après la contresignature)
  bienvenue: (prenom: string) => `Bienvenue ${prenom}`,
  flyerJourneeIa: "Flyer La Journée IA",
  uneSeulePersonne: "Une seule personne suffit pour commencer.",
  commentCommencer: "Comment commencer",
  etapeDirigeant: "Pensez à un dirigeant.",
  etapeDirigeantSuite: "Quelqu'un que vous connaissez déjà.",
  etapeEcrire: "Écrivez-lui",
  messageAuDirigeant:
    "Bonjour, je connais Axion-IA.com, qui aide les entreprises à bien se servir de l'IA. Voulez-vous qu'ils vous écrivent de ma part ? Si cela ne vous parle pas, aucun souci.",
  copierMessage: "Copier le message",
  messageCopie: "Message copié",
  etapeDeclarer:
    "C'est oui ? Déclarez son entreprise avant son premier rendez-vous. Nous prenons le relais.",
  premierePrimeTitre: "Votre première prime",
  premierePrimePour: "Pour votre 1ʳᵉ Journée IA, en plus de la commission.",
  /** `periode` : « entre le … et le … », les jours de la personne. */
  premierePrimeDates: (periode: string) => `Facturée ${periode} et payée en entier.`,
} as const;
