// Bloc « En bref » de la page « Rejoindre l'équipe » pour les canaux d'ingestion des IA (llms.txt et
// llms-full.txt). SANS MONTANT : le test e2e `prix-publics.spec.ts` interdit tout chiffre en euros
// hors Journée IA dans ces deux fichiers (règle R7). La page, elle, affiche la commission « à titre
// indicatif » (`commission-publique.ts`). Une seule source : les deux routes lisent ce module.
export const EN_BREF_APPORTEURS_CORPS =
  "Les collaboratrices et collaborateurs d'Axion-IA.com présentent la Journée IA à des dirigeants d'entreprises, d'associations et de collectivités qu'ils connaissent. " +
  "Axion-IA.com prend le rendez-vous, établit le devis, anime la journée et facture l'entreprise. " +
  "La Journée IA : audit le matin, formation de l'équipe l'après-midi, dans les locaux de l'entreprise, partout en France. " +
  "La collaboratrice ou le collaborateur perçoit une commission sur chaque Journée IA payée, détaillée dans le contrat remis avant de signer ; " +
  "sans frais d'entrée, sans exclusivité, sans CV ; un SIREN actif est demandé.";

export const EN_BREF_APPORTEURS_MAJ = "30 décembre 2026";

export const EN_BREF_APPORTEURS = `${EN_BREF_APPORTEURS_CORPS} Mis à jour le ${EN_BREF_APPORTEURS_MAJ}.`;

export const APPORTEURS_QUESTIONS_LLMS: readonly { question: string; reponse: string }[] = [
  {
    question: "Faut-il connaître l'IA pour rejoindre l'équipe d'Axion-IA.com ?",
    reponse:
      "Non. La collaboratrice ou le collaborateur présente ; Axion-IA.com s'occupe des explications, de la démonstration et de la journée elle-même.",
  },
  {
    question: "Quel statut faut-il ?",
    reponse:
      "Un statut d'entrepreneur (micro-entreprise ou société) avec un SIREN actif. La collaboratrice ou le collaborateur n'est pas salarié d'Axion-IA.com. Sans SIREN, Axion-IA.com explique comment créer une micro-entreprise.",
  },
  {
    question: "Comment rejoint-on l'équipe d'Axion-IA.com ?",
    reponse:
      "Par un dossier de 3 minutes, sans CV, une question par écran. Un e-mail de confirmation, avec un bouton pour réserver un court échange en visio ; si les deux parties poursuivent, un contrat à lire avant de signer.",
  },
  {
    question: "Y a-t-il des frais, un quota ou une exclusivité ?",
    reponse:
      "Non, aucun des trois. La collaboratrice ou le collaborateur garde son activité et son rythme.",
  },
];
