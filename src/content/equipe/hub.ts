/**
 * Contenu du hub `/fr/equipe` (réponse de tête, sections de texte, FAQ).
 *
 * Même doctrine que `williams.ts` : un seul fichier de texte pour le HTML visible ET le
 * JSON-LD, afin que les deux ne divergent pas. Aucun prix, aucun chiffre de succès,
 * aucune ville : la cible est « TPE et PME », partout en France.
 */

import { FOUNDER } from "@/lib/brand";
import type { FicheCollaborateur } from "@/lib/equipe";

/** Date de dernière révision ÉDITORIALE du hub. À bouger à la main, seulement si le texte change. */
export const HUB_DATE_MAJ = "2026-12-05";

export const HUB_TITRE = "L'équipe d'Axion-IA";

export const HUB_META_TITRE = "L’équipe d’Axion-IA : le fondateur et les collaborateurs";

export const HUB_META_DESCRIPTION =
  "Qui travaille chez Axion-IA ? Williams Jullin, fondateur, et des collaborateurs. Interlocuteur unique, équipe complète, partout en France.";

/** Réponse auto-portante (AEO) : première phrase = nom + nature + cible + périmètre. */
export const HUB_REPONSE = `Axion-IA est une start-up française fondée par ${FOUNDER.fullName}. Ses collaborateurs aident les entreprises à passer à l’IA, partout en France : vous avez un interlocuteur unique, toujours le même, de la première prise de contact jusqu’à la mise en place. Derrière lui, plusieurs personnes de l’équipe interviennent sur votre dossier pour une qualité optimale.`;

export const HUB_TRAVAIL_TITRE = "Comment l'équipe travaille avec vous";

export const HUB_TRAVAIL_INTRO =
  "Vous avez un interlocuteur unique, toujours le même. Plusieurs personnes de l’équipe interviennent sur votre dossier pour une qualité optimale. Vous parlez de votre métier et de vos clients ; nous nous occupons des outils, des réglages et de la mise en place. La méthode tient en trois temps :";

export const HUB_TRAVAIL_ETAPES: ReadonlyArray<{ titre: string; texte: string }> = [
  {
    titre: "Chiffrer",
    texte:
      "avant tout achat, nous mesurons ce que chaque tâche vous coûte et ce que l'IA peut vous rendre.",
  },
  {
    titre: "Essayer",
    texte: "nous testons sur vos vrais dossiers, avec vos équipes, à petite échelle.",
  },
  {
    titre: "Trancher",
    texte:
      "vous gardez ce qui rapporte, vous arrêtez le reste ; ce qui est gardé, nous l'installons de A à Z.",
  },
];

export const HUB_REJOINDRE_TITRE = "Rejoindre le réseau Axion-IA.com";

export const HUB_REJOINDRE_TEXTE =
  "Vous connaissez des dirigeants de TPE ou de PME que l'IA pourrait aider ? Le réseau Axion-IA.com accueille des collaborateurs partout en France : ils font connaître Axion-IA.com ; Axion-IA.com établit le devis et réalise la mission.";

/** Décision n° 63 : le statut est dit UNE fois, discrètement, en bas de page. Jamais « indépendant » ailleurs. */
export const HUB_STATUT_LIGNE =
  "Les collaborateurs d'Axion-IA.com exercent sous leur propre statut professionnel.";

export const HUB_APPORTEURS_LIEN = "Rejoindre le réseau Axion-IA.com";

export const HUB_TRANSPARENCE_TEXTE =
  "Transparence : une partie des contenus publiés sur ce site est rédigée avec l'aide de l'IA et signée par son auteur, Williams Jullin, fondateur d'Axion-IA.com.";

export const HUB_FAQ_TITRE = "Questions fréquentes sur l'équipe d'Axion-IA";

export const HUB_FAQ: ReadonlyArray<{ id: string; question: string; answer: string }> = [
  {
    id: "qui-travaille",
    question: "Qui travaille chez Axion-IA ?",
    answer: `Axion-IA est dirigée par son fondateur, ${FOUNDER.fullName}. Cette page présente les personnes de l'équipe qui ont accepté d\'y figurer, et s\'enrichit à mesure que de nouveaux collaborateurs la rejoignent.`,
  },
  {
    id: "qui-a-fonde",
    question: "Qui a fondé Axion-IA ?",
    answer: `Axion-IA a été fondée par ${FOUNDER.fullName}, qui la dirige. C'est une start-up française qui aide les TPE et PME à gagner en rentabilité avec l'équipe qu'elles ont déjà.`,
  },
  {
    id: "partout-en-france",
    question: "Axion-IA intervient-elle partout en France ?",
    answer:
      "Oui. L’équipe intervient auprès des TPE et PME partout en France. La Journée IA se passe toujours dans vos locaux ; les autres missions, sur place ou à distance selon le besoin.",
  },
  {
    id: "interlocuteurs",
    question: "Qui sera mon interlocuteur ?",
    answer:
      "Toujours la même personne, de la première prise de contact jusqu'à la mise en place. Derrière elle, l'équipe travaille sur votre dossier pour une qualité optimale.",
  },
  {
    id: "apporteur-ou-consultant",
    question: "Que fait un collaborateur du réseau Axion-IA.com ?",
    answer:
      "Il fait connaître Axion-IA.com à un dirigeant ; il ne vend pas, ne négocie pas et ne signe rien au nom d'Axion-IA.com. Axion-IA.com établit le devis et réalise la mission avec ses équipes.",
  },
  {
    id: "rejoindre",
    question: "Comment rejoindre l'équipe d'Axion-IA ?",
    answer:
      "Les offres ouvertes sont sur la page Carrières. Si vous connaissez des dirigeants de TPE ou de PME, vous pouvez aussi rejoindre le réseau des collaborateurs d'Axion-IA.com.",
  },
];

/**
 * Fiches affichées sur le hub tant que le régime base n'est pas branché : Williams seul.
 * Le dirigeant principal n'a ni ville ni point sur la carte (cf. `regles.ts`).
 */
export const FICHES_HUB_STATIQUES: ReadonlyArray<FicheCollaborateur> = [
  {
    slug: FOUNDER.slug,
    categorie: "direction",
    prenom: FOUNDER.displayName,
    nomComplet: FOUNDER.fullName,
    estDirigeantPrincipal: true,
    accord: "m",
    fonction: FOUNDER.jobTitleFr,
    reponseQui: HUB_REPONSE,
    afficherSurCarte: false,
    photo: {
      src: "/illustrations/home-founder-william.avif",
      largeur: 2048,
      hauteur: 2048,
      alt: `${FOUNDER.fullName}, ${FOUNDER.jobTitleFr}`,
      // Portrait déjà publié sur le site (accueil, fiche fondateur).
      consentementLe: "2026-08-19",
    },
  },
];
