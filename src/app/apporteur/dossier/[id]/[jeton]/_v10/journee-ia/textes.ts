/**
 * Textes de l'onglet « La Journée IA ». Aucune condition de l'offre (prix, remise, délai, durée,
 * remboursement, financement) : le contrat réserve ces réponses à Axion-IA.com (article 8.3).
 * Le déroulé vient de la source commune du site, jamais recopié.
 */
import { DEROULE_JOURNEE_IA } from "@/content/journee-ia-commun";

export const TEXTES_JOURNEE_IA = {
  menu: "La Journée IA",
  titre: "La Journée IA",
  intro: "Ce que vous pouvez faire connaître, en bref.",
  bref: {
    titre: "En bref",
    ou: "Une journée dans les locaux de l’organisation.",
    deroule: DEROULE_JOURNEE_IA,
    but: "Le but : plus de marges, de chiffre d’affaires, de productivité et de rentabilité, avec des charges de personnel plus légères.",
  },
  presenter: {
    titre: "La présenter",
    questionsTitre: "Trois questions à poser",
    questions: [
      "Quelles tâches reviennent chaque semaine et prennent trop de temps ?",
      "Chez vous, chacun utilise-t-il l’IA dans son coin ?",
      "Quel service aimeriez-vous soulager en premier ?",
    ],
    reponsesTitre: "Si l’on vous répond",
    reponses: [
      {
        question: "« Nous utilisons déjà ChatGPT. »",
        reponse: "Très bien. Axion-IA.com part des tâches de l’équipe, avec ou sans ChatGPT.",
      },
      {
        question: "« Nous n’y connaissons rien. »",
        reponse: "On parle du travail de tous les jours, pas de technique.",
      },
    ],
    renvoi:
      "Une question sur le prix, les dates, le contenu, la durée ou les conditions : c’est Axion-IA.com qui répond. Renvoyez la personne vers la page de la Journée IA.",
  },
  qui: {
    titre: "À qui en parler",
    phrase:
      "Aux dirigeants et responsables : TPE et PME, associations, fédérations, collectivités, administrations.",
    grande: "S’il y a plusieurs services : commencez par celui que vous connaissez.",
  },
  message: {
    titre: "Un message à envoyer",
    aide: "Copiez le texte, puis adaptez-le à la personne.",
    copier: "Copier le message",
    copie: "Message copié",
    maPage: (lien: string) => `Ma page, avec mes coordonnées : ${lien}`,
    pagePublique: (lien: string) => `La page de la Journée IA : ${lien}`,
    texte: (prenom: string, ligneLien: string) =>
      `Bonjour,\n\nJe travaille avec Axion-IA.com, sous mon propre statut professionnel. Axion-IA.com propose la Journée IA : une journée dans vos locaux, à partir des tâches de vos équipes.\n\n${ligneLien}\n\nBien à vous,\n${prenom}`,
  },
  supports: {
    titre: "Les supports",
    page: "Voir la page de la Journée IA",
    affiche: "Ouvrir l’affiche de la Journée IA",
    tous: "Ma carte de visite et les fiches",
    kit: "Mon kit réseaux sociaux",
  },
  declarer: "Déclarer une entreprise",
} as const;
