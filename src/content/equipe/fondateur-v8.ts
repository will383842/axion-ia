/**
 * Page fondateur v8 (`/fr/equipe/williams`, lot L3 du plan F1·F2·F3) : TEXTES.
 *
 * Source : maquette `pages-collaborateurs/gabarit/v5/maquette-williams.html` v8 (validée par Will
 * le 08/12/2026) et NOTE-V8 : peu de texte, voix « nous », offre d'abord puis formations.
 * Servis seulement quand l'interrupteur `equipe.page_fondateur_v2` est allumé ; éteint, la page
 * actuelle (`williams.ts`, gardé tel quel : signature du blog et image OG le lisent) ne bouge pas.
 *
 * Règles (bloquantes, vérifiées par `fondateur-v8.spec.ts`) : « Axion-IA.com » en entier ;
 * aucun fait biographique ni chiffre inventé (parcours, citations, effectifs = contenus fournis
 * par Williams, lus ailleurs, jamais écrits ici) ; aucun prix ; « Grenoble » absent ; jamais
 * « réseau », « apporteur », « gratuit ».
 */

import { FOUNDER } from "@/lib/brand";

/** Date de révision des textes v8 : plancher de `dateModified` quand la page v2 est servie. */
export const FONDATEUR_V8_REVISION_DATE = "2026-12-08T00:00:00.000Z";

export const FONDATEUR_V8 = {
  titreSeo: `Axion-IA.com, équipe dirigée par ${FOUNDER.fullName}`,
  metaDescription: `Axion-IA.com : des équipes qui prennent en charge vos tâches, installent l’IA dans vos outils et rendent du temps au dirigeant. ${FOUNDER.fullName}, fondateur, dirige l’équipe.`,
  /** H1 = la marque ; sous-titre dans le H1 = la personne (maquette v8). */
  h1Marque: "Axion-IA.com",
  h1Sous: `Une équipe dirigée par ${FOUNDER.fullName}`,
  /** Réponse de tête (`data-answer`, speakable). */
  accroche: "Nous prenons vos tâches en charge et nous vous rendons du temps.",
  /** Description du `Person` (aucun fait biographique). */
  descriptionPerson: `${FOUNDER.fullName} est le fondateur d’Axion-IA.com et dirige son équipe de collaborateurs et de spécialistes.`,
  altPortrait: `Portrait de ${FOUNDER.fullName}, fondateur d’Axion-IA.com`,
  macaron: "Fondateur",
  cta: {
    principal: { libelle: "Réserver un Diagnostic IA", href: "/fr/appel?depuis=williams" },
    secondaire: { libelle: "Nous écrire", href: "/fr/contact" },
  },
  bandeResultats: ["Temps rendu", "Productivité", "Rentabilité", "Chiffre d’affaires"],
  bandeReperes: ["Partout en France", "Données dans l’UE", "Start-up française"],
  ceQueNousFaisons: {
    titre: "Ce que nous faisons",
    reponse: "Nous prenons des tâches en charge et installons l’IA dans vos outils.",
    cartes: ["Tâches prises en charge", "IA dans vos outils", "Temps rendu au dirigeant"],
    /** Schéma avant / après : ILLUSTRATION, toujours marquée « exemple ». */
    avantApres: [
      { avant: "Devis à la main", apres: "Devis préparés" },
      { avant: "Relances oubliées", apres: "Relances suivies" },
      { avant: "Ressaisies", apres: "Saisie unique" },
    ],
    lien: { libelle: "Voir la mise en place →", href: "/fr/implementation" },
  },
  offre: {
    titre: "Formations et Journée IA",
    cartes: [
      {
        titre: "Formations",
        href: "/fr/formations",
        texte: "Vos équipes gardent la main sur les outils.",
      },
      {
        titre: "Journée IA",
        href: "/fr/journee-ia",
        texte: "Une journée pour repérer les tâches à alléger.",
      },
    ],
  },
  equipe: {
    titre: "Notre équipe",
    cartes: [
      { titre: "Direction", texte: `${FOUNDER.fullName} fixe le cap.`, href: null },
      { titre: "Collaborateurs en région", texte: "Les découvrir", href: "/fr/equipe" },
      { titre: "Spécialistes", texte: "Ils réalisent les missions.", href: null },
    ],
    domaines: [
      { libelle: "Mise en place", href: "/fr/implementation" },
      { libelle: "Automatisation", href: null },
      { libelle: "Coaching dirigeant", href: "/fr/un-a-un" },
      { libelle: "Formations", href: "/fr/formations" },
    ],
  },
  methode: {
    titre: "Notre méthode",
    etapes: ["Chiffrer", "Essayer", "Trancher"],
    phrase: "Vous décidez à chaque étape.",
    lien: { libelle: "Le processus →", href: "/fr/implementation/processus" },
  },
  pourQui: {
    titre: "Pour qui ?",
    // Décision 73 (05/12) : on s'adresse à toutes les organisations, sans ordre de priorité.
    publics: [
      "TPE",
      "PME",
      "ETI",
      "Grands groupes",
      "Administrations",
      "Dirigeants de tous métiers",
    ],
    lien: { libelle: "Les secteurs →", href: "/fr/secteurs" },
  },
  fondateur: {
    titre: "Le fondateur",
    reponse: `${FOUNDER.fullName}, fondateur et CEO, dirige l’équipe.`,
  },
  faqTitre: "Questions fréquentes",
  contact: {
    titre: "Parler à l’équipe",
    rejoindre: { libelle: "Rejoindre l’équipe", href: "/fr/devenir-commercial-ia" },
  },
} as const;

export interface QrFondateur {
  id: string;
  question: string;
  reponse: string;
}

/**
 * FAQ v8 : 4 Q/R (NOTE-V8 l'emporte sur les 8 du cahier D). La Q/R de financement n'est émise
 * que si les deux drapeaux Qualiopi sont vrais (visibilité ET certification réelle). FAQPage =
 * exactement cette liste, dans cet ordre.
 */
export function faqFondateurV8({
  financementPublic,
}: {
  financementPublic: boolean;
}): ReadonlyArray<QrFondateur> {
  return [
    {
      id: "qui-est-derriere",
      question: "Qui est derrière Axion-IA.com ?",
      reponse: `Une start-up française. ${FOUNDER.fullName}, fondateur et CEO, dirige collaborateurs et spécialistes.`,
    },
    {
      id: "concretement",
      question: "Que faites-vous concrètement ?",
      reponse:
        "Nous prenons des tâches en charge et installons l’IA dans vos outils, pour rendre du temps au dirigeant.",
    },
    {
      id: "par-ou-commencer",
      question: "Par où commencer ?",
      reponse: "Par un Diagnostic IA, sans engagement, en visio ou par téléphone.",
    },
    {
      id: "partout-en-france",
      question: "Intervenez-vous partout en France ?",
      reponse: "Oui, outre-mer compris. Les données sont hébergées dans l’Union européenne.",
    },
    ...(financementPublic
      ? [
          {
            id: "financement",
            question: "Vos formations sont-elles finançables par un OPCO ?",
            reponse:
              "Selon votre situation, une formation peut être prise en charge par votre OPCO ou par France Travail. Nous étudions l’éligibilité et montons le dossier avec vous.",
          },
        ]
      : []),
  ];
}
