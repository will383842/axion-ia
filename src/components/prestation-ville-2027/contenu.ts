/**
 * Textes du gabarit unique « prestation × ville » v2027 (5 familles). Source : maquette `maquette-prestation-ville.html`
 * (dépôt des plans, 37-implantations, 19/12/2026). Chaque famille a ses propres étapes, tâches et questions : un seul
 * gabarit, jamais un texte unique recopié pour les cinq (effet « doorway »).
 *
 * RÈGLES. Aucun prix ici (« sur devis écrit » ; le seul montant, celui de la Journée IA, est lu de `journee-ia-commun`
 * par le corps). Aucun chiffre inventé. Aucune présence locale affirmée : « nous venons chez vous », jamais « notre
 * agence ». Espace insécable (`\u00a0`) devant « : », « ? » et « ! » : jamais un signe seul en début de ligne. `{a}` = la ville avec sa préposition (« à Rennes », « au Havre »).
 */

export type FamillePrestation =
  "interventions" | "audit" | "implementation" | "un-a-un" | "sites-web-augmentes";

export interface ContenuFamille {
  /** Nom court affiché (celui du menu). */
  nom: string;
  /** Chemin de la page prestation, sans préfixe de langue. */
  chemin: string;
  /** Chemin des pages par ville, sans préfixe de langue. */
  cheminVille: string;
  /** Pictogramme (voir `Pictos`). */
  picto: "formation" | "audit" | "mise-en-place" | "coaching" | "site";
  h1: { avant: string; apres?: string };
  /** Fins possibles du titre de page, « <Nom> {a} : <accroche> », de la plus parlante à la plus courte. */
  accroches: ReadonlyArray<string>;
  appui: string;
  etapesSousTitre: string;
  etapes: ReadonlyArray<{ titre: string; texte: string }>;
  taches: ReadonlyArray<string>;
  enBref: string;
  faq: ReadonlyArray<{ q: string; r: string }>;
}

export const FAMILLES: Readonly<Record<FamillePrestation, ContenuFamille>> = {
  interventions: {
    nom: "Formations IA",
    chemin: "/formations",
    cheminVille: "/formations/par-ville",
    picto: "formation",
    h1: { avant: "Formations IA pour vos équipes " },
    accroches: ["vos équipes formées"],
    appui: "Des équipes plus efficaces, formées sur leurs propres tâches, {a}.",
    etapesSousTitre: "Dans vos locaux ou à distance.",
    etapes: [
      { titre: "Vos tâches", texte: "Nous partons de ce que vos équipes font chaque semaine." },
      { titre: "Le groupe", texte: "Des petits groupes, des cas qui leur ressemblent." },
      { titre: "L’attestation", texte: "Une attestation nominative par personne formée." },
    ],
    taches: [
      "Tri et réponses aux e-mails",
      "Préparation des réunions et synthèses",
      "Notes de frais",
      "Recrutement\u00a0: offres d’emploi et réponses aux candidats",
    ],
    enBref: "Formations IA {a}\u00a0: vos équipes formées sur leurs tâches.",
    faq: [
      {
        q: "Où se déroule la formation\u00a0?",
        r: "Dans vos locaux, {a} ou ailleurs, ou à distance. Le format se choisit avec vous.",
      },
      {
        q: "Combien coûte-t-elle\u00a0?",
        r: "Sur devis écrit, après un premier échange gratuit. Pour commencer, la Journée IA reste le point de départ.",
      },
      {
        q: "Qui peut la suivre\u00a0?",
        r: "Toute équipe\u00a0: dirigeants, encadrants, salariés, agents, bénévoles.",
      },
    ],
  },
  audit: {
    nom: "Audit IA",
    chemin: "/audit",
    cheminVille: "/audit/par-ville",
    picto: "audit",
    h1: { avant: "Audit IA en entreprise " },
    accroches: ["où l’IA vous fait gagner du temps", "où gagner du temps"],
    appui: "Où l’IA vous fait gagner du temps, tâche par tâche, {a}.",
    etapesSousTitre: "Un audit sur mesure.",
    etapes: [
      { titre: "Vos services", texte: "Nous passons vos services en revue, un à un." },
      { titre: "Vos gains", texte: "Chaque gain est chiffré en heures et en euros." },
      { titre: "Vos priorités", texte: "Un classement clair\u00a0: par où commencer." },
    ],
    taches: [
      "Factures fournisseurs et rapprochements",
      "Suivi des stocks et commandes",
      "Tableaux de bord et reporting",
      "Planning des équipes",
    ],
    enBref: "Audit IA {a}\u00a0: où l’IA vous fait gagner du temps, tâche par tâche.",
    faq: [
      {
        q: "En quoi diffère-t-il de la Journée IA\u00a0?",
        r: "La Journée IA est l’audit d’une journée, avec la formation de vos équipes. Un audit sur mesure va plus loin, sur le périmètre que vous choisissez.",
      },
      {
        q: "Que reçois-je à la fin\u00a0?",
        r: "Un rapport chiffré et des priorités classées. Le prix est donné sur devis écrit.",
      },
      {
        q: "Comment démarrer\u00a0?",
        r: "Par un échange, en visio ou par téléphone, gratuit et sans engagement.",
      },
    ],
  },
  implementation: {
    nom: "Mise en place de l’IA",
    chemin: "/implementation",
    cheminVille: "/implementation/par-ville",
    picto: "mise-en-place",
    h1: { avant: "Mise en place de l’IA " },
    accroches: ["sur vos tâches"],
    appui:
      "Les tâches répétitives se préparent sans vous\u00a0: l’IA branchée sur vos outils, {a}.",
    etapesSousTitre: "Du plus simple au plus complexe.",
    etapes: [
      { titre: "Le choix", texte: "Nous retenons ce qui vous fait gagner le plus." },
      {
        titre: "La mise en route",
        texte: "L’outil est branché sur vos tâches, avec votre équipe.",
      },
      { titre: "La prise en main", texte: "Vos équipes savent s’en servir au quotidien." },
    ],
    taches: [
      "Réponse aux appels d’offres",
      "Service client et réclamations",
      "Fiches produits et catalogue",
      "Suivi de chantier ou d’intervention",
    ],
    enBref: "Mise en place de l’IA {a}\u00a0: l’IA branchée sur vos tâches de tous les jours.",
    faq: [
      {
        q: "Combien de temps faut-il\u00a0?",
        r: "De quelques jours pour un projet simple à plusieurs mois pour une intégration complexe ; le délai est précisé au devis.",
      },
      { q: "Quel est le prix\u00a0?", r: "Le prix se fixe au cas par cas, sur devis écrit." },
      {
        q: "Faut-il d’abord une Journée IA\u00a0?",
        r: "C’est le meilleur point de départ\u00a0: elle classe vos priorités. Vous pouvez aussi commencer directement par la mise en place.",
      },
    ],
  },
  "un-a-un": {
    nom: "Coaching IA",
    chemin: "/un-a-un",
    cheminVille: "/un-a-un/par-ville",
    picto: "coaching",
    h1: { avant: "Coaching IA ", apres: "\u00a0: une journée à deux, sur vos vraies tâches" },
    accroches: ["une journée à deux", "à deux"],
    appui: "Une journée en tête-à-tête, pour un dirigeant ou un collaborateur, {a}.",
    etapesSousTitre: "Dans vos locaux ou à distance.",
    etapes: [
      { titre: "Votre sujet", texte: "Nous partons de vos questions, pas d’un programme." },
      { titre: "Votre journée", texte: "Sur vos dossiers, sur place ou à distance." },
      { titre: "Vos acquis", texte: "Vous repartez avec des gestes que vous refaites seul." },
    ],
    taches: [
      "Veille concurrentielle et réglementaire",
      "Prospection et préparation des rendez-vous",
      "Analyse des comptes et de la marge",
      "Traduction et documents",
    ],
    enBref: "Coaching IA {a}\u00a0: une journée en tête-à-tête, sur vos dossiers.",
    faq: [
      {
        q: "Où se passe le coaching\u00a0?",
        r: "Sur place, {a} ou ailleurs, ou à distance\u00a0: selon ce qui vous convient.",
      },
      {
        q: "À qui s’adresse-t-il\u00a0?",
        r: "Aux dirigeants et encadrants qui veulent avancer vite sur l’IA, à leur rythme.",
      },
      { q: "Quel prix\u00a0?", r: "Sur devis écrit, après un premier échange gratuit." },
    ],
  },
  "sites-web-augmentes": {
    nom: "Sites web IA",
    chemin: "/sites-web-augmentes",
    cheminVille: "/sites-web-augmentes/par-ville",
    picto: "site",
    h1: { avant: "Sites web IA " },
    accroches: ["un site qui travaille pour vous", "un site qui travaille"],
    appui: "Des demandes clients qui ne restent plus sans réponse, même le soir, {a}.",
    etapesSousTitre: "Du site vitrine au site de service.",
    etapes: [
      { titre: "Votre besoin", texte: "Nous partons de ce que votre site doit faire." },
      { titre: "La création", texte: "Un site rapide, clair, en français." },
      { titre: "La mise en ligne", texte: "Votre site en ligne, simple à faire évoluer." },
    ],
    taches: [
      "Catalogue en ligne",
      "Prise de rendez-vous en ligne",
      "Réponses aux demandes des clients, même le soir",
      "Documents à l’international",
    ],
    enBref: "Sites web IA {a}\u00a0: un site qui travaille pour vous.",
    faq: [
      {
        q: "Faut-il refaire tout mon site\u00a0?",
        r: "Non, pas forcément\u00a0: nous regardons d’abord ce qui existe et ce qui vous sert.",
      },
      {
        q: "Combien coûte un site\u00a0?",
        r: "Sur devis écrit, selon votre besoin, après un premier échange gratuit.",
      },
      {
        q: "Intervenez-vous {a}\u00a0?",
        r: "Nous intervenons {a} comme partout en France\u00a0: à distance ou sur place, selon votre projet.",
      },
    ],
  },
};

/** Mots et formules que le registre refuse : un texte local qui en porte un n'est jamais rendu. */
export const FORMULES_REFUSEES = new RegExp(
  [
    "garan" + "ti",
    "offe" + "rt",
    "qualio" + "pi",
    "certi" + "fi",
    "diagnostic\\s?ia",
    "45[\\s\\u00a0\\u202f]?min",
    "gren" + "oble",
    "axion-ia(?!\\.com)",
    "prix\\sferme",
    "sans\\sremise",
    "tout\\scompris",
    "satisfait\\sou\\srembours",
    "cade" + "au",
    "à\\spartir\\sde\\s+\\d",
    "outre" + "-mer",
    "étran" + "ger",
    "france\\smétro" + "politaine",
    "pat" + "rons?\\b",
    "heures\\sperdues|temps\\sperdu",
    "\\d[\\d\\s\\u00a0\\u202f.,]*\\s?(?:€|eur)",
  ].join("|"),
  "i",
);

export const texteSur = (s: string): boolean => !FORMULES_REFUSEES.test(s);

/** Remplace `{a}` par la ville avec sa préposition. */
export const avecVille = (modele: string, a: string): string => modele.replaceAll("{a}", a);
