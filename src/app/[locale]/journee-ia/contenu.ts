// La Journée IA — TOUT le texte de la page, en un seul endroit.
//
// Source : la maquette validée `PAGE-FINIE-JOURNEE-IA.html` (09/11/2026, décisions 1 à 30
// de l'audit final et arbitrages du § 8). Les composants ne portent aucun texte visible, ils le
// reçoivent d'ici, et le test des mots interdits (`__tests__/contenu.spec.ts`) lit CE fichier.
//
// 🔑 Aucun montant n'est écrit. Quatre jetons sont remplacés par `remplacerJetons()`
// (`@/content/journee-ia-commun`) avec la valeur lue dans `pricing.ts` ou calculée :
//   {{PRIX}}  ·  {{GAIN_EXEMPLE}}  ·  {{TAUX_HORAIRE}}  ·  {{HEURES_EXEMPLE}}
//
// Les espaces insécables (U+202F avant « ? : ; ! », U+00A0 avant « h », « % », « n° ») et les
// apostrophes « ’ » sont ceux de la maquette : ne pas les « normaliser ».

import { formatAmount } from "@/content/pricing";
import { reponseReference } from "@/content/questions-reference";
import {
  CONDITION_GARANTIE,
  EN_BREF_JOURNEE_IA,
  GARANTIE,
  GARANTIE_PHRASE,
  JETON_PRIX,
  MENTION_DECLARATION_OF,
  RAPPORT_COMPLET,
  DEDUCTION_JOURNEE_IA,
  DELAI_RAPPORT_JOURS_OUVRES,
  MAJORATION_PLANCHER_COUT_HORAIRE_PCT,
  DELAI_DEMANDE_REMBOURSEMENT_JOURS,
  DELAI_REPONSE_REMBOURSEMENT_JOURS,
  DELAI_VIREMENT_REMBOURSEMENT_JOURS,
  seuilGarantieEur,
} from "@/content/journee-ia-commun";

/** Seuil de la garantie, calculé depuis le prix de la journée (jamais tapé à la main). */
const SEUIL = formatAmount(seuilGarantieEur(), "fr");

// Le jeton de prix et la garantie vivent dans le module commun (partagés avec l'accueil, le
// JSON-LD et llms*.txt) ; on les réexporte pour les importeurs actuels (`prix.ts`, les tests).
export { GARANTIE, JETON_PRIX };

/** Le seul libellé de bouton de la page (haut, déroulé, prix, appel final, barre mobile). */
export { altIllustrationSecteur } from "@/content/journee-ia-illustrations";
export const LIBELLE_CTA = "Réserver un appel";

/** Titre de la page (59 caractères) : il porte la marque, donc il est rendu tel quel. */
export const TITRE = "Journée IA : vos gains chiffrés, dans vos locaux · Axion-IA";

/** Description de la page, de l'aperçu social et de `WebPage.description` (décision 19). */
export const DESCRIPTION_META = `Une journée dans vos locaux pour voir ce que l’IA change chez vous, service par service. Gains chiffrés dans un rapport sous ${DELAI_RAPPORT_JOURS_OUVRES} jours ouvrés. {{PRIX}}.`;

/** Texte alternatif de l'image d'aperçu (Open Graph et Twitter). */
export const OG_IMAGE_ALT = "Journée IA d’Axion-IA : vos gains chiffrés, dans vos locaux, {{PRIX}}";

/** Début de la promesse, mis en gras dans `GARANTIE_PHRASE`. */
export const DEBUT_PROMESSE = "la journée vous est remboursée intégralement";

export const CONTENU = {
  accroche: {
    surtitre: "PME et TPE",
    titre:
      "La Journée IA, dans vos locaux : nous regardons comment vous travaillez, puis nous chiffrons vos gains.",
    // Mots mis en terracotta dans le titre.
    titreAccent: "puis nous chiffrons vos gains.",
    phrase: `La Journée IA est une journée sur place, dans vos locaux, partout en France, en français ou en anglais. Le matin, nous regardons comment votre entreprise tourne vraiment et repérons vos plus gros gains. L’après-midi, nous formons vos équipes sur leurs vraies tâches. Le rapport, sous ${DELAI_RAPPORT_JOURS_OUVRES} jours ouvrés, chiffre vos gains en heures et en euros.`,
    cta: LIBELLE_CTA,
    lienDecide: "Déjà décidé\u202f? Fixons la date ensemble",
    microTexte: "Diagnostic IA gratuit et facultatif · en visio ou par téléphone · sans engagement",
    tuiles: [
      { valeur: JETON_PRIX, legende: "une fois, tout compris" },
      // Tuile mise en valeur (filet terracotta) : l’attestation remise à chaque personne formée.
      {
        valeur: "L’après-midi",
        legende: "formation + attestation par personne",
        attestation: true,
      },
      {
        valeur: `Sous ${DELAI_RAPPORT_JOURS_OUVRES} jours ouvrés`,
        legende: "vos priorités, dans le rapport détaillé",
      },
      {
        valeur: `Moins de ${formatAmount(seuilGarantieEur(), "fr", { compact: true })} HT`,
        legende: "de gains identifiés par an dans le rapport : remboursé sur demande écrite →",
        ancre: "#garantie",
      },
    ],
    carteDesGains: {
      titre: "Votre entreprise, cartographiée",
      sousTitre:
        "Un exemple, pas le vôtre\u202f: vos chiffres sont relevés sur place avec vous, service par service.",
      lignes: [
        {
          libelle: "Ressaisies entre services",
          heures: "6\u00a0h",
          largeur: 100,
          plusGrosGain: "Plus gros gain",
        },
        { libelle: "Devis et relances", heures: "3\u00a0h", largeur: 50 },
        { libelle: "Comptes rendus", heures: "2\u00a0h", largeur: 33 },
        { libelle: "Réponses clients", heures: "1\u00a0h\u00a030", largeur: 25 },
      ],
      total: {
        phrase: "Ressaisies entre services\u202f: {{HEURES_EXEMPLE}} par semaine",
        montant: "{{GAIN_EXEMPLE}}",
        suite: "de temps payé par an",
      },
      prix: { avant: "La Journée IA\u202f:", montant: JETON_PRIX, apres: ", une fois." },
      // Le ruban de la carte des gains : audit le matin, formation l'après-midi, priorités dans le rapport détaillé.
      ruban: {
        audit: "Audit",
        formation: "Formation",
        heures: ["2 à 4\u00a0h", "", "13\u00a0h 30", "17\u00a0h 30"],
      },
      ariaLabelRuban: `Déroulé\u202f: audit de 2 à 4\u00a0h selon la structuration de l’entreprise, formation de 13\u00a0h 30 à 17\u00a0h 30, rapport détaillé avec vos priorités sous ${DELAI_RAPPORT_JOURS_OUVRES} jours ouvrés`,
    },
  },
  enBref: EN_BREF_JOURNEE_IA,
  pourQui: {
    surtitre: "Avant de réserver",
    titre: "La Journée IA, pour quelles PME et TPE\u202f?",
    titreOui: "C’est pour vous",
    titreNon: "Pas pour vous",
    pourVous: [
      "Entreprise, association ou collectivité, de 2 à 250 salariés",
      "Des heures perdues sur des tâches qui reviennent",
      "Chacun utilise l’IA dans son coin",
    ],
    pasPourVous: ["Un cours technique", "Une équipe indisponible ce jour-là"],
    lienAppel: "Pas sûr\u202f? Réserver un appel",
    titreExemples: "Exemples types, par secteur",
    exemples: [
      {
        secteur: "BTP et artisans",
        phrase: "Le devis tiré du chantier.",
        image: "btp_immobilier",
      },
      {
        secteur: "Commerce",
        phrase: "Questions clients triées, réponses prêtes.",
        image: "commerce_retail",
      },
      {
        secteur: "Santé et cabinets",
        phrase: "Les rappels de rendez-vous.",
        image: "sante_medecine",
      },
      {
        secteur: "Industrie et bureaux d’études",
        phrase: "La veille des appels d’offres.",
        image: "industrie_logistique",
      },
      {
        secteur: "Services et conseil",
        phrase: "Les comptes rendus rédigés.",
        image: "comptabilite_finance",
      },
    ],
    insee: {
      texte:
        "En 2025, 18\u00a0% des entreprises françaises de 10 salariés ou plus déclarent utiliser au moins une technologie d’IA, et 15\u00a0% de celles de 10 à 49 salariés. Source\u202f:",
      source: "Insee Première n°\u00a02120, juillet 2026",
      url: "https://www.insee.fr/fr/statistiques/9025878",
    },
  },
  deroule: {
    surtitre: "Le déroulé",
    titre: "Le déroulé\u202f: audit IA le matin, formation IA l’après-midi",
    etapes: [
      {
        icone: "fichier",
        jalons: [{ moment: "Avant", texte: "Un court questionnaire" }],
      },
      {
        icone: "audit",
        jalons: [
          {
            moment: "De 2 à 4\u00a0h",
            texte: "La cartographie, service par service, selon la structuration de l’entreprise",
          },
        ],
      },
      {
        icone: "formation",
        jalons: [{ moment: "13\u00a0h 30 – 17\u00a0h 30", texte: "La formation, sur vos tâches" }],
      },
      {
        icone: "plan",
        jalons: [
          { moment: "17\u00a0h 30", texte: "Fin de la journée\u202f: le point final avec vous" },
          {
            moment: `Sous ${DELAI_RAPPORT_JOURS_OUVRES} jours ouvrés`,
            texte: "Le rapport détaillé, avec vos 3 à 5 priorités",
          },
        ],
      },
    ],
  },
  recevez: {
    surtitre: "Compris dans le prix",
    titre: "Ce que vous recevez\u202f: rapport chiffré, plan à 90 jours, attestations",
    elements: [
      // En premier et pleine largeur : l’attestation nominative de chaque personne formée.
      {
        icone: "dossier",
        titre: "Une attestation de formation par personne",
        texte: "Chaque participant repart avec une attestation de formation nominative et datée.",
        vedette: true,
      },
      { icone: "audit", titre: "La carte de vos services\u202f: où partent vos heures" },
      {
        icone: "calcul",
        titre: "Vos 3 à 5 plus gros gains, repérés et classés par priorité pendant la journée",
      },
      { icone: "formation", titre: "Formation sur vos tâches" },
      { icone: "regles", titre: "Vos règles d’usage de l’IA" },
      {
        icone: "plan",
        titre: "Plan d’action à 90 jours",
        delai: `Rapport complet sous ${DELAI_RAPPORT_JOURS_OUVRES} jours ouvrés`,
      },
    ],
  },
  calcul: {
    surtitre: "Le calcul",
    titre: "Combien vous coûtent ces heures\u202f?",
    facteurs: ["{{HEURES_EXEMPLE}} par semaine", "45 semaines", "{{TAUX_HORAIRE}} de l’heure"],
    total: "{{GAIN_EXEMPLE}}",
    totalSuite: "de temps payé chaque année.",
    nuance: "Nous n’annonçons jamais un gain à l’avance.",
    lien: "Calculez le vôtre",
  },
  prix: {
    surtitre: "Un prix, un remboursement",
    titre: "Combien coûte la Journée IA\u202f?",
    montant: JETON_PRIX,
    unite: "la journée",
    lignes: ["Dans vos locaux", "Prix unique", "Devis écrit, rien à payer en ligne"],
    deduction: DEDUCTION_JOURNEE_IA,
    ancre: "Dans cet exemple type, la journée coûte moins de deux mois de ces heures.",
    titreGarantie: `Moins de ${SEUIL} de gains identifiés\u202f? Remboursement sur demande.`,
    garantie: GARANTIE_PHRASE,
    condition: CONDITION_GARANTIE,
    rapport: RAPPORT_COMPLET,
    lienDecide: "Déjà décidé\u202f? Fixons la date ensemble",
    mention: MENTION_DECLARATION_OF,
  },
  aiAct: {
    surtitre: "Règlement européen",
    titre: "Former ses équipes à l’IA\u202f: une mesure au titre de l’article 4",
    cartes: [
      {
        icone: "fichier",
        titre: "L’article 4",
        texte:
          "L’article 4 du règlement européen sur l’IA, applicable depuis le 2 février 2025 et réécrit en juillet 2026, demande aux entreprises qui utilisent des systèmes d’IA de prendre des mesures pour soutenir la maîtrise de l’IA de leur personnel, sans fixer de niveau à garantir pour chacun.",
      },
      {
        icone: "formation",
        titre: "La journée",
        texte: "4 heures de formation, une mesure concrète au titre de l’article 4.",
      },
      {
        icone: "dossier",
        titre: "Une attestation par personne formée",
        texte:
          "Nominative et datée, remise à chaque participant\u00a0: la trace écrite d’une mesure prise au titre de l’article 4 de l’AI Act.",
        attestation: true,
      },
    ],
    lienAiAct: {
      libelle: "Obligations de l’AI Act pour les entreprises",
    },
    source: {
      prefixe: "Source\u202f:",
      libelle: "Règlement (UE) 2024/1689, art. 4, modifié par le règlement (UE) 2026/1744",
      url: "https://eur-lex.europa.eu/eli/reg/2026/1744/oj",
    },
  },
  qui: {
    surtitre: "L’équipe",
    titre: "Qui est derrière la Journée IA\u202f?",
    phrase:
      "Les intervenants d’Axion-IA qui viennent chez vous sont nommés dans votre devis, avec leurs qualités.",
    citation: `«\u202fDans chaque entreprise, des heures se perdent sans bruit. Nous les trouvons, nous les chiffrons dans le rapport et nous les rendons à votre productivité, à votre rentabilité et à votre chiffre d’affaires. Nous trouvons ces heures perdues et nous les chiffrons dans le rapport\u202f; à vous de décider ce que vous en faites. Si le total chiffré n’atteint pas ${SEUIL} HT par an, la journée vous est remboursée sur demande écrite, selon nos CGV.\u202f»`,
    auteur: "Williams Jullin, fondateur d’Axion-IA",
    lien: "Le parcours de Williams Jullin",
    lienHref: "/equipe/williams",
    altPortrait: "Williams Jullin, fondateur d’Axion-IA",
  },
  faq: [
    {
      id: "faq-prix",
      question: "Combien coûte la Journée IA, et qu’est-ce qui est compris\u202f?",
      reponse: `{{PRIX}} la journée, dans vos locaux\u202f: un prix unique. Il comprend l’audit, la formation, les attestations, le rapport et le plan d’action. Rien ne se paie en ligne\u202f: les modalités figurent dans votre devis. ${DEDUCTION_JOURNEE_IA}`,
    },
    {
      id: "faq-audit-cout",
      question: "Combien coûte un audit IA pour une PME\u202f?",
      reponse: reponseReference("ref-audit-prix"),
      liens: [{ href: "/prix-audit-ia", libelle: "Le détail du prix" }],
    },
    {
      id: "faq-garantie",
      question: "Et si l’audit trouve peu de gains\u202f?",
      reponse: `${GARANTIE_PHRASE} ${CONDITION_GARANTIE}`,
    },
    {
      id: "faq-garantie-calcul",
      question: "Comment calculez-vous les gains identifiés\u202f?",
      reponse: `Dans votre rapport, remis sous ${DELAI_RAPPORT_JOURS_OUVRES} jours ouvrés après la journée, nous chiffrons ce que votre entreprise peut gagner sur une année pleine, une fois le plan appliqué, tel que chiffré dans le rapport\u202f: pour chaque tâche retenue, les heures gagnées par semaine × 45 semaines × le coût horaire charges comprises que vous nous indiquez, les dépenses évitées, et les erreurs, retards et pénalités évités. Ce coût n'est jamais retenu en dessous du salaire minimum horaire brut majoré de ${MAJORATION_PLANCHER_COUT_HORAIRE_PCT}\u00a0%. Nous retirons seulement le coût des abonnements et licences des outils nécessaires. Si le total n'atteint pas ${SEUIL} par an, vous nous demandez le remboursement par écrit dans les ${DELAI_DEMANDE_REMBOURSEMENT_JOURS} jours suivant la remise du rapport\u202f; nous vérifions et vous répondons par écrit sous ${DELAI_REPONSE_REMBOURSEMENT_JOURS} jours\u202f; si la demande est acceptée, le remboursement est fait par virement sous ${DELAI_VIREMENT_REMBOURSEMENT_JOURS} jours. Le remboursement n'a lieu qu'une seule fois par entreprise ou par groupe et ne se cumule pas avec la déduction du prix de la journée sur un devis de mise en place.`,
    },
    {
      id: "faq-preparer",
      question: "Que faut-il préparer\u202f?",
      reponse:
        "Presque rien\u202f: un court questionnaire avant la journée, et rien à installer. La date est fixée avec vous\u202f; les horaires sont indicatifs.",
    },
    {
      id: "faq-temps",
      question: "Combien de temps cela prend-il à nos équipes\u202f?",
      reponse:
        "Le matin, de 2 à 4\u00a0h selon la structuration de l’entreprise (les horaires et la date sont fixés avec vous), chaque service nous reçoit à son tour, puis le total et les 3 à 5 tâches prioritaires sont validés avec vous. L’après-midi, de 13\u00a0h 30 à 17\u00a0h 30, les personnes formées travaillent 4 heures sur leurs propres tâches.",
    },
    {
      id: "faq-rapport",
      question: "Quand recevons-nous le rapport\u202f?",
      reponse: `Vos priorités sont écrites dans le rapport détaillé, remis sous ${DELAI_RAPPORT_JOURS_OUVRES} jours ouvrés après la journée, avec le plan d’action sur 90 jours\u00a0: ce délai nous permet de vérifier chaque chiffre.`,
    },
    {
      id: "faq-personnes",
      liens: [{ href: "/formations", libelle: "Nos formations IA" }],
      question: "Combien de personnes peuvent être formées\u202f?",
      reponse:
        "L’audit du matin convient aux entreprises de 2 à 250 salariés\u00a0; la formation de l’après-midi accueille, du dirigeant aux collaborateurs, jusqu’à 15 personnes. Pour d’autres équipes, ou pour des formations par métier, nous vous proposons une suite sur devis\u00a0: nos formations IA.",
    },
    {
      id: "faq-apres",
      liens: [
        { href: "/implementation", libelle: "L’implémentation IA" },
        { href: "/audit", libelle: "L’audit IA" },
      ],
      question: "Et après la journée\u202f?",
      reponse:
        "Rien ne vous oblige à continuer\u00a0: le plan d’action est à vous. Si vous souhaitez que nous mettions en place les automatisations, vous recevez un devis écrit et forfaitaire, sans heures qui tournent\u00a0: l’implémentation IA. Pour un audit plus poussé, sur plusieurs sites ou plusieurs services\u00a0: l’audit IA.",
    },
    {
      id: "faq-donnees",
      question: "Et nos données\u202f?",
      reponse:
        "Rien ne part sans votre accord. Pendant la formation, nous écrivons avec vous vos règles d’usage\u00a0: ce que l’on confie à l’IA, et ce que l’on ne lui confie jamais (données clients, informations confidentielles).",
    },
    {
      id: "faq-chatgpt",
      question: "Nous utilisons déjà ChatGPT\u00a0: qu’est-ce que la journée change\u202f?",
      reponse:
        "ChatGPT est utile, et chacun s’en sert à sa façon\u00a0: ni règles communes, ni chiffre sur vos tâches. La journée donne à vos équipes des règles communes et une méthode sur leurs propres tâches, et vous dit lesquelles valent la peine d’être automatisées, pour qu’elles se préparent sans que quelqu’un fasse tourner l’outil.",
    },
    {
      id: "faq-secteur",
      liens: [{ href: "/secteurs", libelle: "L’IA par secteur" }],
      question: "Est-ce que ça marche dans notre secteur\u202f?",
      reponse:
        "Nous intervenons dans tous les secteurs. Nous partons de vos tâches, pas d’un métier\u00a0: un atelier ne vit pas la même journée qu’un cabinet, et l’audit le montre dès le matin. Il y a toujours des heures à récupérer : l’audit les repère, le rapport les chiffre, et la garantie porte dessus. Voir l’IA par secteur.",
    },
    {
      id: "faq-connaitre",
      question: "Faut-il connaître l’IA\u202f?",
      reponse:
        "Non. Nous parlons de votre quotidien, pas de technique\u202f: la formation part des tâches de vos équipes, sur leurs propres tâches. Ceux qui n’ont jamais utilisé l’IA démarrent à leur rythme\u202f; ceux qui l’utilisent déjà repartent avec une méthode et des règles communes. Aucun prérequis, aucun logiciel à apprendre avant la journée.",
    },
    {
      id: "faq-bras-droit-ia",
      question: "Qu’est-ce que le Bras droit IA d’Axion-IA.com\u202f?",
      reponse:
        "Le Bras droit IA, votre assistant intelligent, est mis à votre disposition dès que vous êtes client\u202f: les personnes que nous formons, Journée IA comprise, et les équipes des organisations clientes, chacune avec son accès personnel. Il vous fait gagner des heures chaque semaine, dans tous les métiers\u202f: plus de productivité, plus de rentabilité.",
    },
    {
      id: "faq-france",
      liens: [{ href: "/implantations", libelle: "Voir où nous intervenons" }],
      question: "Où intervenez-vous\u202f?",
      reponse:
        "Oui. La Journée IA se déroule dans vos locaux, partout en France, en français ou en anglais\u202f: l’audit du matin, service par service, puis la formation de l’après-midi sur vos propres tâches. La date est fixée avec vous pendant l’appel. Voir où nous intervenons.",
    },
  ],
  rendezVous: {
    surtitre: "Prochaine étape",
    titre: "Diagnostic IA gratuit et facultatif\u202f: pour commencer",
    etapes: [
      "Diagnostic IA gratuit et facultatif\u202f: une première tâche chiffrée",
      "Journée IA, chez vous",
      "Mise en place, seulement si vous le décidez",
    ],
    plusieurs: "Vous décidez à plusieurs\u202f? Venez à plusieurs.",
    cta: LIBELLE_CTA,
    rassurances: [
      "Chaque semaine sans rien changer, ces heures repartent.",
      "En visio ou par téléphone · sans engagement",
    ],
  },
} as const;

/**
 * Textes visibles qui ne sont pas des « sections » : titre du « En bref », en-tête de la FAQ,
 * libellés d'accessibilité, date de mise à jour.
 * Gardés hors de `CONTENU` pour que celui-ci reste à onze sections, dans l'ordre de la page.
 */
export const TEXTES_ANNEXES = {
  enBrefTitre: "En bref",
  filAriane: "La Journée IA",
  ariaTuiles: "La Journée IA en chiffres",
  ariaExemples: "Exemples types par secteur",
  nouvelOnglet: " (nouvel onglet)",
  miseAJour: "Page mise à jour le",
  faqEntete: {
    surtitre: "Questions fréquentes",
    titre: "Questions fréquentes\u202f: audit et formation IA en PME",
    lienTous: "Toutes les questions sur l’IA en entreprise",
    lienTousHref: "/faq",
  },
} as const;
