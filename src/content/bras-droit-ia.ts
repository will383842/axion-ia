// Décision de Williams du 13/12/2026 : seul endroit où s'écrit le texte public du Bras droit IA ;
// présenté comme un outil existant, aucune date ni mot d'ouverture.
// Les textes sont ceux du plan du 13/12/2026, mot pour mot : ne pas les reformuler ailleurs.

export const NOM_BRAS_DROIT_IA = "Le Bras droit IA";

export const NOM_COMPLET_BRAS_DROIT_IA = "Le Bras droit IA, votre assistant intelligent";

export const BRAS_DROIT_IA = {
  ligne:
    "Le Bras droit IA, votre assistant intelligent : l'outil qu'Axion-IA.com met à la disposition de ses clients, gratuit pour eux, pour gagner du temps chaque jour.",
  paragraphe:
    "Axion-IA.com met à la disposition de ses clients Le Bras droit IA, votre assistant intelligent. L'accès est gratuit pour nos clients : toute personne qui suit une de nos formations, Journée IA comprise, et les équipes des entreprises, associations et collectivités clientes. Chacun s'y connecte avec son identifiant, une fois son accès autorisé. Il est conçu pour faire gagner des heures de travail chaque jour, chaque semaine, chaque mois, et pour vous aider à gagner en productivité, en rentabilité et en chiffre d'affaires. Il sert à tous les métiers et à tous les secteurs, et s'enrichit semaine après semaine des dernières avancées de l'IA ; d'autres services s'y ajoutent au fur et à mesure.",
  limite:
    "Avec la Journée IA, l'accès gratuit comprend un micro-forfait de crédits d'IA pendant la première année ; au-delà, des paliers payants sont proposés, jamais facturés sans votre accord écrit.",
  benefices: [
    "Du temps gagné chaque jour sur les tâches qui reviennent : courriers, comptes rendus, relances, synthèses.",
    "Les consignes de votre métier, prêtes à l'emploi, pour toute l'équipe : fini la page blanche.",
    "Un outil qui grandit avec vous : enrichi chaque semaine, de nouveaux services au fur et à mesure, des accès que vous gérez.",
  ],
  faq: {
    question: "Qu'est-ce que le Bras droit IA d'Axion-IA.com ?",
    reponse:
      "Le Bras droit IA, votre assistant intelligent, est l'outil qu'Axion-IA.com met à la disposition de ses clients : les personnes que nous formons, Journée IA comprise, et les équipes des organisations clientes, chacune avec son accès personnel. L'accès est gratuit pour nos clients ; avec la Journée IA, un micro-forfait de crédits d'IA est compris la première année, puis des paliers payants, jamais sans votre accord écrit. Il est conçu pour faire gagner du temps chaque jour, dans tous les métiers.",
  },
} as const;

/** Exemples d'usage par métier. */
export const EXEMPLES_METIERS_BRAS_DROIT_IA = [
  {
    metier: "Dirigeant",
    exemples: ["e-mail client délicat", "devis relu avant envoi", "liste du jour dictée"],
  },
  {
    metier: "Assistante de direction",
    exemples: ["courrier depuis consigne orale", "compte rendu de réunion"],
  },
  { metier: "Commercial", exemples: ["compte rendu dicté + e-mail de suivi", "relances"] },
  { metier: "RH/DRH", exemples: ["offre d'emploi en trois formats", "note de service"] },
  { metier: "DSI", exemples: ["documenter un script hérité", "demande métier → spécification"] },
  {
    metier: "Comptable/DAF",
    exemples: ["formule de tableur", "commentaire de gestion du mois", "relances de paiement"],
  },
  { metier: "Artisan", exemples: ["compte rendu dicté au téléphone", "courrier de retard"] },
  {
    metier: "Avocat",
    exemples: ["grille des clauses d'un contrat", "questionnaire client depuis vos documents"],
  },
  { metier: "Accueil", exemples: ["réponse depuis vos réponses types"] },
  { metier: "Marketing", exemples: ["une idée en 4 publications"] },
] as const;

/** Exemples d'usage par type d'organisation (pas de données sensibles par défaut). */
export const EXEMPLES_ORGANISATIONS_BRAS_DROIT_IA = [
  {
    organisation: "Collectivité",
    exemples: ["réponse à un usager", "procès-verbal", "résumé de circulaire"],
  },
  {
    organisation: "Association",
    exemples: ["dossier de subvention", "bilan au financeur", "message aux bénévoles"],
  },
  { organisation: "Santé", exemples: ["réponses types pratiques, sans données de patients"] },
  { organisation: "Industrie", exemples: ["passation de poste"] },
  { organisation: "Transport", exemples: ["courrier d'avarie"] },
] as const;

/** Ce qui ne doit jamais apparaître dans un texte du Bras droit IA (décision du 13/12/2026). */
export const INTERDITS_BRAS_DROIT_IA: RegExp[] = [
  /\boffert/i,
  /\bjetons?\b/i,
  /cadeau/i,
  /illimit/i,
  /garanti/i,
  /gratuit 1 an/i,
  /[ÉE]tabli IA/i,
  /bient[ôo]t/i,
  /en pr[ée]paration/i,
  /lancement|\blanc[ée]e?s?(?![\p{L}])/iu,
  /ouverture|ouvert(?:e)? (?:le|en|à)/i,
  /disponible (?:d[èe]s|à partir|prochainement)/i,
  /prochainement|à venir|janvier/i,
  /faire exploser/i,
  /vous met en conformité/i,
  /remplace vos salariés/i,
  /pour toutes les entreprises/i,
  // Une date : « décembre 2026 », « 13/12/2026 ».
  /(?:janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre)\s+\d{4}|\d{1,2}\/\d{1,2}\/\d{2,4}/i,
];
