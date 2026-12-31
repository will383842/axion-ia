/** Textes de l'Accueil V10 (écran E-02, aguerri). Tous les textes visibles vivent ici. */
export const TEXTES_ACCUEIL_V10 = {
  /** Liens montrés par les ancres `#depot` et `#compte` des e-mails (`AncresDuDepot`). */
  ancreDepot: "Déposer mes documents",
  ancreCompte: "Mon compte bancaire",
  phraseHeros: "Voici ce qui compte aujourd'hui pour vos entreprises.",
  declarer: "Déclarer une entreprise",
  aVotreRythme: "À votre rythme.",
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
  entreprisesVide:
    "Vous n'avez encore déclaré aucune entreprise. Commencez par une que vous connaissez bien.",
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
  // Premier jour (aucune déclaration)
  bienvenue: (prenom: string) => `Bienvenue ${prenom}`,
  raccourcisPremierJourTitre: "Pour commencer",
  imprimerFicheJourneeIa: "Imprimer la fiche Journée IA",
  imprimerFlyerJourneeIa: "Imprimer le flyer La Journée IA",
  flyerJourneeIa: "Flyer La Journée IA",
  declarerPremiere: "Déclarer ma première entreprise",
  activiteVideTitre: "Mon activité",
  activiteVideIllustration: "Courbe en pointillé : votre activité apparaîtra ici.",
  activiteVidePhrase:
    "Vous n'avez encore déclaré aucune entreprise. Commencez par une que vous connaissez bien.",
} as const;
