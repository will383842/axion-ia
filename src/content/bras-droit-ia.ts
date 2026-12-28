// Décision de Williams du 13/12/2026 : seul endroit où s'écrit le texte public du Bras droit IA ;
// présenté comme un outil existant, aucune date ni mot d'ouverture.
// Décision de Williams du 28/12/2026 : « dès la fin de votre Journée IA », jamais « dès que vous êtes client »
// (le lecteur croirait ne pas y avoir accès).
// Les textes sont ceux du plan du 13/12/2026 (bénéfices et FAQ revus le 16/12/2026) : ne pas les reformuler ailleurs.

export const NOM_BRAS_DROIT_IA = "Le Bras droit IA";

export const NOM_COMPLET_BRAS_DROIT_IA = "Le Bras droit IA, votre assistant intelligent";

export const BRAS_DROIT_IA = {
  ligne:
    "Le Bras droit IA, votre assistant intelligent : mis à votre disposition dès la fin de votre Journée IA, pour vous faire gagner des heures chaque semaine. Objectif : plus de productivité, plus de rentabilité.",
  paragraphe:
    "Le Bras droit IA, votre assistant intelligent, est mis à votre disposition dès la fin de votre Journée IA. Toute personne qui suit une de nos formations y a accès, comme les équipes des entreprises, associations et collectivités clientes. Chacun s'y connecte avec son identifiant, une fois son accès autorisé. Son but : vous faire gagner des heures de travail chaque semaine, avec plus de productivité et de rentabilité. Il sert à tous les métiers et à tous les secteurs, et s'enrichit semaine après semaine des dernières avancées de l'IA ; d'autres services s'y ajoutent au fur et à mesure.",
  benefices: [
    "Des heures à gagner chaque semaine, dans tous les métiers.",
    "Une base mise à disposition de tous nos clients, qui s'enrichit de nouveaux outils au fil du temps.",
    "Un outil qui grandit avec vous, avec des accès que vous gérez.",
  ],
  faq: {
    question: "Qu'est-ce que le Bras droit IA d'Axion-IA.com ?",
    reponse:
      "Le Bras droit IA, votre assistant intelligent, est mis à votre disposition dès la fin de votre Journée IA. Les personnes que nous formons et les équipes des organisations clientes ont chacune leur accès personnel. Son but : vous faire gagner des heures chaque semaine, dans tous les métiers, pour la productivité et la rentabilité.",
  },
} as const;

/** Ce qui ne doit jamais apparaître dans un texte du Bras droit IA (décision du 13/12/2026). */
export const INTERDITS_BRAS_DROIT_IA: RegExp[] = [
  /il vous fait gagner/i,
  /\boffert/i,
  /gratuit/i,
  /payant/i,
  /sans frais/i,
  /\bjetons?\b/i,
  /cadeau/i,
  /illimit/i,
  /garanti/i,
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
  // Aucune fonction précise prêtée à l'outil (Williams, 16/12/2026) : il est évolutif, rien n'est listé.
  /devis/i,
  /relances?\b/i,
  /comptes?[ -]rendus?/i,
  /courriers?/i,
  /synth[eè]ses?/i,
  /poste par poste/i,
  // Une date : « décembre 2026 », « 13/12/2026 ».
  /(?:janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre)\s+\d{4}|\d{1,2}\/\d{1,2}\/\d{2,4}/i,
];
