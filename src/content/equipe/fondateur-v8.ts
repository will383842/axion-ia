/**
 * Page fondateur (`/fr/equipe/williams`, lot L3 du plan F1·F2·F3) : TEXTES.
 *
 * Source : maquette `pages-collaborateurs/gabarit/v10b/maquette-williams.html` (validée par Will le
 * 08/12/2026 : même gabarit qu'un collaborateur homme ; les maquettes v8 et v9 sont rejetées).
 * Peu de texte, voix « nous ». L'affichage est fait par le gabarit collaborateur
 * (`lib/equipe/fondateur/fiche-fondateur.ts`).
 * Servis seulement quand l'interrupteur `equipe.page_fondateur_v2` est allumé ; éteint, la page
 * actuelle (`williams.ts`, gardé tel quel : signature du blog et image OG le lisent) ne bouge pas.
 *
 * Règles (bloquantes, vérifiées par `fondateur-v8.spec.ts`) : « Axion-IA.com » en entier ;
 * aucun fait biographique ni chiffre inventé (parcours, citations, effectifs = contenus fournis
 * par Williams, lus ailleurs, jamais écrits ici) ; aucun prix ; « Grenoble » seulement comme siège (ligne « Siège » de la
 * carte « en bref », jamais dans un texte ci-dessous) ; jamais « réseau », « apporteur », « gratuit ».
 */

import { FOUNDER } from "@/lib/brand";
import { SLOGAN_AXION_COURT } from "@/lib/marque/slogan";

/** Date de révision des textes v8 : plancher de `dateModified` quand la page v2 est servie. */
export const FONDATEUR_V8_REVISION_DATE = "2026-12-08T00:00:00.000Z";

export const FONDATEUR_V8 = {
  titreSeo: `${FOUNDER.fullName} : parcours et contact · Axion-IA.com`,
  metaDescription: `${FOUNDER.fullName}, fondateur d’Axion-IA.com : son parcours, sa façon de mettre l’IA au travail dans les TPE et PME, et comment le joindre.`,
  /** Sous-titre du héros (réponse de tête). */
  accroche: SLOGAN_AXION_COURT,
  /** Description du `Person` (aucun fait biographique). */
  descriptionPerson: `${FOUNDER.fullName} est le fondateur d’Axion-IA.com et dirige son équipe de collaborateurs et de spécialistes.`,
  altPortrait: `Portrait de ${FOUNDER.fullName}, fondateur d’Axion-IA.com`,
  bandeReperes: ["Partout en France", "Données dans l’UE", "Entreprise française"],
  ceQueNousFaisons: {
    titre: "Ce que nous faisons",
    reponse: "Nous prenons des tâches en charge et installons l’IA dans vos outils.",
    cartes: ["Tâches prises en charge", "IA dans vos outils", "Temps rendu au dirigeant"],
    /** Schéma avant / après : ILLUSTRATION, présentée comme exemples. */
    avantApres: [
      { avant: "Devis à la main", apres: "Devis préparés" },
      { avant: "Relances oubliées", apres: "Relances suivies" },
      { avant: "Ressaisies", apres: "Saisie unique" },
    ],
  },
  methode: {
    titre: "Notre méthode",
    phrase: "Vous décidez à chaque étape.",
  },
  faqTitre: "Questions fréquentes",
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
      question: "Qui est derrière Axion-IA.com\u00a0?",
      reponse: `Une entreprise française. ${FOUNDER.fullName}, fondateur et CEO, dirige collaborateurs et spécialistes.`,
    },
    {
      id: "concretement",
      question: "Que faites-vous concrètement\u00a0?",
      reponse:
        "Nous prenons des tâches en charge et installons l’IA dans vos outils, pour rendre du temps au dirigeant.",
    },
    {
      id: "par-ou-commencer",
      question: "Par où commencer\u00a0?",
      reponse: "Par une Journée IA, sans engagement, en visio ou par téléphone.",
    },
    {
      id: "partout-en-france",
      question: "Intervenez-vous partout en France\u00a0?",
      reponse: "Oui, partout en France. Les données sont hébergées dans l’Union européenne.",
    },
    ...(financementPublic
      ? [
          {
            id: "financement",
            question: "Vos formations sont-elles finançables par un OPCO\u00a0?",
            reponse:
              "Selon votre situation, une formation peut être prise en charge par votre OPCO ou par France Travail. Nous étudions l’éligibilité et montons le dossier avec vous.",
          },
        ]
      : []),
  ];
}
