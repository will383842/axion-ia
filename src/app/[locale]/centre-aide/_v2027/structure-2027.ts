/**
 * Structure des six articles et des six thèmes du centre d'aide v2027, telle que les maquettes du 19/12/2026
 * (dépôt des plans, 38-legal-aide) la montrent : « En bref », blocs d'étapes avec pictogramme, note de fin, titre,
 * thème et extrait de la maquette. Lue SEULEMENT par le nouveau corps. Un article absent de cette table (autre source de
 * données) garde l'affichage en paragraphes. Aucun prix ni délai chiffré (registre des faits).
 */
export interface ItemAide {
  readonly teinte: string;
  readonly icone: string;
  readonly titre: string;
  readonly detail: string;
}
export interface BlocAide {
  readonly titre: { readonly avant: string; readonly accent: string };
  readonly numerote: boolean;
  readonly items: ReadonlyArray<ItemAide>;
  readonly note: string | null;
}
export interface StructureArticleAide {
  readonly icone: string;
  readonly teinte: string;
  readonly bref: string;
  readonly categorie: string;
  readonly titre: string;
  readonly extrait: string;
  readonly blocs: ReadonlyArray<BlocAide>;
}

export const STRUCTURE_ARTICLES: Readonly<Record<string, StructureArticleAide>> = {
  "preparer-une-intervention": {
    icone: "cal",
    teinte: "safran",
    bref: "Une journée bien préparée, c’est une équipe qui repart en sachant où gagner du temps. Il y a 4 préparatifs : les tâches, les personnes, les documents, la journée.",
    blocs: [
      {
        titre: {
          avant: "Les 4 ",
          accent: "préparatifs",
        },
        numerote: true,
        items: [
          {
            teinte: "safran",
            icone: "clip",
            titre: "Toute votre entreprise",
            detail: "Tous vos services : ce qui freine, ce qui coûte, ce qui peut rapporter plus.",
          },
          {
            teinte: "peche",
            icone: "people",
            titre: "1 décideur + 2 à 3 personnes du terrain",
            detail: "Celles qui font ces tâches au quotidien.",
          },
          {
            teinte: "mocha",
            icone: "folder-check",
            titre: "Quelques documents anonymisés",
            detail: "Factures, e-mails… pour les démonstrations.",
          },
          {
            teinte: "brique",
            icone: "cal",
            titre: "1 journée complète réservée",
            detail: "Sans autre réunion en parallèle.",
          },
        ],
        note: "Vous n’installez rien : l’intervenant arrive avec son équipement et ses outils d’IA.",
      },
    ],
    categorie: "Avant l'intervention",
    titre: "Comment préparer une intervention IA ?",
    extrait:
      "Comment préparer une intervention IA Axion-IA.com : toute votre entreprise à regarder, les participants, les documents et la journée à réserver.",
  },
  "perimetre-audit-ia": {
    icone: "search",
    teinte: "mocha",
    bref: "Vous repartez en sachant où l’IA rapporte le plus dans votre entreprise, combien, et dans quel ordre agir. L’audit couvre l’état des lieux, les gains chiffrés et classés, et un plan par priorité.",
    blocs: [
      {
        titre: {
          avant: "Ce que couvre ",
          accent: "l’audit",
        },
        numerote: true,
        items: [
          {
            teinte: "safran",
            icone: "search",
            titre: "État des lieux",
            detail: "Vos façons de travailler, par entretiens.",
          },
          {
            teinte: "peche",
            icone: "chart",
            titre: "Les tâches où l’IA fait gagner du temps",
            detail: "Classées par gain et par facilité.",
          },
          {
            teinte: "mocha",
            icone: "euro",
            titre: "Chaque gain chiffré",
            detail: "Effort, coût, délai.",
          },
          {
            teinte: "brique",
            icone: "flag",
            titre: "Un plan par priorité",
            detail: "La mise en place, dans le bon ordre.",
          },
          {
            teinte: "encre",
            icone: "shield",
            titre: "Données et choix des outils",
            detail: "Des recommandations claires.",
          },
        ],
        note: "Livrable : un document PDF et un atelier de restitution.",
      },
    ],
    categorie: "Comprendre un audit IA",
    titre: "Quel est le périmètre d'un audit IA Axion-IA.com ?",
    extrait:
      "Le périmètre d’un audit IA Axion-IA.com : état des lieux de vos tâches, gains chiffrés et classés, plan de mise en place par priorité.",
  },
  "phases-implementation": {
    icone: "bolt",
    teinte: "brique",
    bref: "Vos tâches répétitives prises en charge sans bloquer l’activité : une mise en place progressive, testée sur vos vrais documents. Elle suit 4 phases : cadrage, premier essai, tests, mise en service.",
    blocs: [
      {
        titre: {
          avant: "4 ",
          accent: "phases",
        },
        numerote: true,
        items: [
          {
            teinte: "safran",
            icone: "pen",
            titre: "Le cadrage",
            detail: "Choix de l’outil d’IA, de son fonctionnement et des données utilisées.",
          },
          {
            teinte: "peche",
            icone: "bolt",
            titre: "Un premier essai",
            detail: "Une version qui marche, testée sur vos vrais documents.",
          },
          {
            teinte: "mocha",
            icone: "people",
            titre: "Les tests",
            detail: "Par 3 à 5 personnes qui l’utiliseront au quotidien.",
          },
          {
            teinte: "brique",
            icone: "flag",
            titre: "La mise en service",
            detail: "Progressive.",
          },
        ],
        note: "Délai : de quelques jours pour un projet simple à plusieurs mois pour une intégration complexe ; il est précisé au devis.",
      },
    ],
    categorie: "Mise en place de l’IA",
    titre: "Quelles sont les phases d’une mise en place de l’IA ?",
    extrait: "4 phases clés : cadrage, premier essai, tests, mise en service.",
  },
  "facturation-tva": {
    icone: "bill",
    teinte: "peche",
    bref: "Un devis écrit, adapté à votre entreprise et à votre projet. Les conditions de paiement y figurent. Axion-IA.com, SAS française, applique la TVA française.",
    blocs: [
      {
        titre: {
          avant: "Le ",
          accent: "paiement",
        },
        numerote: true,
        items: [
          {
            teinte: "safran",
            icone: "contract",
            titre: "Un devis écrit",
            detail: "Avant de commencer.",
          },
          {
            teinte: "peche",
            icone: "euro",
            titre: "Les conditions de paiement",
            detail: "Elles figurent sur le devis. Par virement.",
          },
          {
            teinte: "mocha",
            icone: "bill",
            titre: "La facture en PDF signé",
            detail: "Livrée après la prestation.",
          },
        ],
        note: null,
      },
      {
        titre: {
          avant: "La TVA selon ",
          accent: "votre cas",
        },
        numerote: false,
        items: [
          {
            teinte: "safran",
            icone: "flag",
            titre: "Clients français : TVA 20 %",
            detail: "TVA française.",
          },
          {
            teinte: "encre",
            icone: "globe",
            titre: "Pro UE avec n° de TVA intracommunautaire valide",
            detail: "Autoliquidation, facture sans TVA (art. 196 directive 2006/112/CE).",
          },
          {
            teinte: "peche",
            icone: "globe",
            titre: "Clients UE sans n° de TVA : TVA 20 %",
            detail: "TVA française.",
          },
          {
            teinte: "mocha",
            icone: "globe",
            titre: "Clients hors UE : sans TVA",
            detail: "Facture hors champ.",
          },
        ],
        note: null,
      },
    ],
    categorie: "Facturation & TVA",
    titre: "Comment fonctionne la facturation et la TVA ?",
    extrait: "Virement bancaire, TVA française 20 %, devis écrit.",
  },
  "securite-donnees": {
    icone: "shield",
    teinte: "encre",
    bref: "Vos données restent dans l’UE (Hetzner, Francfort), protégées par le RGPD. Elles ne sont jamais partagées sans votre accord.",
    blocs: [
      {
        titre: {
          avant: "5 ",
          accent: "protections",
        },
        numerote: false,
        items: [
          {
            teinte: "encre",
            icone: "globe",
            titre: "Hébergées dans l’UE",
            detail: "Chez Hetzner, à Francfort.",
          },
          {
            teinte: "safran",
            icone: "handshake",
            titre: "Aucun partage sans votre accord",
            detail: "Partage avec des tiers seulement avec votre consentement explicite.",
          },
          {
            teinte: "peche",
            icone: "box",
            titre: "Chez vous si besoin",
            detail:
              "Les outils d’IA peuvent être hébergés chez vous ou sur une infrastructure dédiée, si votre cas l’exige.",
          },
          {
            teinte: "mocha",
            icone: "shield",
            titre: "Vos droits RGPD",
            detail:
              "Ils s’exercent comme le prévoit notre politique de confidentialité ; DPO joignable à contact@axion-ia.com.",
          },
          {
            teinte: "brique",
            icone: "folder-check",
            titre: "Échantillons anonymisés",
            detail: "Toujours, pour les démonstrations.",
          },
        ],
        note: null,
      },
    ],
    categorie: "Sécurité & données",
    titre: "Comment Axion-IA.com sécurise mes données ?",
    extrait:
      "Hébergement dans l'UE (Hetzner, Francfort), RGPD strict, pas de partage avec des tiers.",
  },
  "support-post-livraison": {
    icone: "box",
    teinte: "sable",
    bref: "À la mise en production, vous recevez le code et la documentation. La suite, c’est vous qui la décidez : la maintenance est optionnelle, sur devis.",
    blocs: [
      {
        titre: {
          avant: "Après la ",
          accent: "mise en service",
        },
        numerote: true,
        items: [
          {
            teinte: "safran",
            icone: "folder-check",
            titre: "Le code et la documentation",
            detail: "Remis à la mise en production, fin de la mission.",
          },
          {
            teinte: "peche",
            icone: "handshake",
            titre: "Vous décidez de la suite",
            detail: "Après la mise en service.",
          },
          {
            teinte: "mocha",
            icone: "headset",
            titre: "Maintenance optionnelle",
            detail: "Un contrat est disponible, sur devis.",
          },
        ],
        note: null,
      },
    ],
    categorie: "Livraison",
    titre: "Que se passe-t-il après la mise en service ?",
    extrait:
      "À la mise en production, vous recevez le code et la documentation ; la maintenance est optionnelle, sur devis.",
  },
};

export interface ThemeVisuelAide {
  readonly icone: string;
  readonly teinte: string;
  readonly h1: string;
  readonly intro: string;
}

/** Pictogramme, teinte, titre et introduction de chaque thème (clé : slug du thème). */
export const THEMES_VISUEL: Readonly<Record<string, ThemeVisuelAide>> = {
  "avant-l-intervention": {
    icone: "cal",
    teinte: "safran",
    h1: "Avant l'intervention",
    intro:
      "Une journée bien préparée : le soir même, vous savez où votre entreprise gagne du temps. À prévoir : les tâches, les personnes, les documents et la journée.",
  },
  "comprendre-un-audit-ia": {
    icone: "search",
    teinte: "mocha",
    h1: "Comprendre un audit IA",
    intro:
      "Ce que l’audit vous apporte : où gagner, combien, dans quel ordre agir. Livrable : un document PDF et un atelier de restitution.",
  },
  "implementation-ia": {
    icone: "bolt",
    teinte: "brique",
    h1: "Mise en place de l’IA",
    intro:
      "Vos tâches répétitives prises en charge, étape par étape : la même équipe produit plus. Les 4 phases : cadrage, premier essai, tests, mise en service.",
  },
  "facturation-tva": {
    icone: "bill",
    teinte: "peche",
    h1: "Facturation & TVA",
    intro:
      "Un devis écrit, adapté à votre entreprise et à votre projet. Les conditions de paiement y figurent.",
  },
  "securite-donnees": {
    icone: "shield",
    teinte: "encre",
    h1: "Sécurité & données",
    intro:
      "Vos risques maîtrisés : données protégées, dans l’UE, à chaque étape. Aucun partage avec des tiers sans votre accord.",
  },
  livraison: {
    icone: "box",
    teinte: "sable",
    h1: "Livraison",
    intro:
      "Après la mise en service, vous décidez de la suite. Vous avez reçu le code et la documentation ; la maintenance est optionnelle, sur devis.",
  },
};
