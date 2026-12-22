/**
 * Audit IA, version 2027 : TOUT le texte des quatre pages (hub, niveau ×3, demande) en un seul endroit.
 *
 * Source : maquettes `19-audit/maquette-audit-{hub,niveau,demande}.html` + `FICHE-SEO.md` (dépôt des plans).
 * Ce fichier ne lit PAS les anciens contenus (`audit-detail-configs.ts`, composants `Audit*`). Les faits sont LUS :
 *   · prix de la Journée IA → `pricing.ts` (`JOURNEE_IA_TIER`, `formatTierPrice`), jamais tapé ;
 *   · premier échange        → `PREMIER_CONTACT` (`offre.ts`), jamais une durée ni « Diagnostic IA ».
 * Les audits approfondis sont « sur devis » : aucun montant, aucune durée, aucun nombre de pages.
 * Correctifs des défauts de la maquette : phrase répétée de la dernière réponse du hub retirée ; « PME » seul retiré
 * des libellés publics ; la limite de 15 personnes est toujours rattachée à la FORMATION (test de la décision du 20/11).
 */
import { PREMIER_CONTACT } from "@/content/offre";
import { JOURNEE_IA_TIER, formatTierPrice } from "@/content/pricing";

export type QR = { q: string; r: string };

/** « 1 490 € HT », lu dans `pricing.ts`. */
export const PRIX_HT: string = formatTierPrice(JOURNEE_IA_TIER, "fr");
/** Première lettre en capitale : « Un échange, en visio ou par téléphone, gratuit, sans engagement. » */
export const PREMIER_ECHANGE = `${PREMIER_CONTACT.charAt(0).toUpperCase()}${PREMIER_CONTACT.slice(1)}.`;

export const DATE_MAJ_ISO = "2026-12-19";
export const DATE_MAJ_LISIBLE = "19 décembre 2026";

export const CLE_HUB = "audit" as const;
export const CLE_NIVEAU = "audit-niveau" as const;
export const CLE_DEMANDE = "audit-demande" as const;

export const CHEMIN_HUB = "/audit";
export const CHEMIN_DEMANDE = "/audit/demande";

// ── Hub : /fr/audit ─────────────────────────────────────────────────────────────────────────────────────────────────

export const HUB = {
  titreMeta: "Audit IA PME : où gagner du temps avec l’IA",
  descriptionMeta:
    "Audit IA en entreprise : nous repérons les tâches que l’IA peut prendre et les chiffrons en heures et en euros. Ciblé, stratégique ou multi-sites, sur devis.",
  ogAlt:
    "Audit IA en entreprise : les tâches que l’IA peut prendre, chiffrées en heures et en euros.",
  h1: { avant: "Audit IA en entreprise : où ", accent: "gagner", apres: " du temps." },
  appui: "Pour les PME : les tâches que l’IA peut prendre, chiffrées.",
  enBrefTitre: "L’audit en bref",
  enBref:
    "L’audit IA d’Axion-IA.com repère les tâches que l’IA peut prendre dans votre entreprise, association ou collectivité, les classe et les chiffre en heures et en euros. La plupart commencent par la Journée IA, dans vos locaux ; l’audit approfondi se chiffre sur devis écrit.",
  fiche: {
    k: "Fiche d’opportunité",
    titre: "Une tâche de votre service",
    lignes: [
      { i: "Gain estimé", barre: 78, orange: false },
      { i: "Complexité", barre: 34, orange: true },
    ],
    tags: [
      { i: "Outil pressenti", t: "à choisir avec vous", ok: false },
      { i: "Cadre RGPD", t: "vérifié", ok: true },
    ],
    legende:
      "Exemple de fiche d’opportunité : tâche, gain estimé, complexité, outil pressenti, cadre RGPD",
  },
  portes: {
    titre: { avant: "Deux façons de ", accent: "commencer", apres: " à gagner" },
    journee: {
      titre: "La Journée IA",
      texte: "Audit et formation, chez vous.",
      href: "/fr/journee-ia",
    },
    approfondi: { titre: "L’audit approfondi", texte: "Après un échange.", href: "#niveaux" },
    sur_devis: "Sur devis",
  },
  methode: {
    titre: { avant: "Vos gains, ", accent: "repérés et chiffrés" },
    lead: "Trois gestes, dans cet ordre.",
    gestes: ["Service par service", "Par rentabilité", "En heures et en euros"],
    legendeSchema:
      "Schéma : les tâches repérées sont classées du plus au moins rentable ; les trois premières sont les priorités à lancer.",
    cle: [
      "Les trois priorités à lancer",
      "Les suivantes",
      "De haut en bas : du plus au moins rentable",
    ],
  },
  niveaux: {
    titre: { avant: "Un audit à la mesure de ", accent: "vos enjeux" },
    cartes: [
      {
        pill: "Un service",
        nom: "Audit ciblé",
        texte: "Un service passé au crible.",
        href: "/fr/audit/cible",
        hauteur: 1,
      },
      {
        pill: "Plusieurs services",
        nom: "Audit stratégique",
        texte: "Plusieurs services, un plan.",
        href: "/fr/audit/strategique-pme",
        hauteur: 2,
      },
      {
        pill: "Toute l’organisation",
        nom: "Audit multi-sites",
        texte: "Plusieurs sites, des règles communes.",
        href: "/fr/audit/strategique-eti",
        hauteur: 3,
      },
    ],
  },
  remis: {
    titre: { avant: "Ce que vous ", accent: "recevez" },
    pieces: ["La carte des tâches", "Le classement", "Le plan chiffré"],
  },
  deroule: {
    titre: { avant: "Du premier échange à ", accent: "votre plan chiffré" },
    etapes: ["Un échange", "Un devis écrit", "L’audit, puis le plan"],
    note: "Vous réglez sur devis écrit.",
  },
  france: {
    titre: { avant: "Partout en ", accent: "France" },
    lead: "Sur site ou à distance, partout en France.",
    lien: { texte: "Voir les villes", href: "/fr/implantations" },
  },
  faqTitre: { avant: "Avant de ", accent: "demander", apres: " un audit" },
  faq: [
    {
      q: "Qu’est-ce qu’un audit IA en entreprise ?",
      r: "Un audit IA passe votre entreprise en revue, service par service, pour repérer les tâches répétitives que l’IA peut préparer. Elles sont classées par rentabilité, puis chiffrées en heures et en euros. Vous repartez avec 3 à 5 priorités et un plan d’action écrit, pas avec un discours sur l’IA.",
    },
    {
      q: "Quelle différence entre un audit IA et un audit informatique ?",
      r: "L’audit informatique examine le parc, la sécurité et les licences. L’audit IA regarde les tâches et le temps de vos équipes pour repérer ce que l’IA peut préparer, le chiffre en heures et en euros et fixe 3 à 5 priorités. Les deux se complètent et ne se remplacent pas.",
    },
    {
      q: "Qui réalise l’audit chez moi ?",
      r: "Des spécialistes de l’équipe Axion-IA.com. Ils partent de vos dossiers et de vos outils, observent les tâches là où elles se font, puis remettent le plan. Vous n’avez pas besoin de connaître l’IA pour commencer : nous partons de ce que vous faites déjà.",
    },
    {
      q: "Audit IA approfondi ou Journée IA : lequel choisir ?",
      r: `Pour la plupart des organisations, commencez par la Journée IA : l’audit du matin fixe vos priorités, la formation de l’après-midi met vos équipes au travail. Un audit approfondi convient quand un service, plusieurs services ou plusieurs sites demandent une analyse plus poussée. Un échange gratuit aide à trancher.`,
    },
    {
      q: "Un audit IA se fait-il sur site ou à distance ?",
      r: "Selon le niveau et votre besoin : à distance par visioconférence sécurisée, ou sur site pour observer le travail et réunir les équipes concernées. La Journée IA, elle, se déroule toujours dans vos locaux, partout en France, pour voir les tâches là où elles se font.",
    },
    {
      q: "Quelles informations faut-il fournir pour commencer ?",
      r: "Très peu : la taille de l’organisation, le secteur, les outils utilisés et le périmètre souhaité, pour établir le devis. Nous demandons l’accès à vos systèmes de production après la signature. Les données sont hébergées dans l’Union européenne, dans le respect du RGPD.",
    },
    {
      q: "Que se passe-t-il après l’audit ?",
      r: "Vous repartez avec un plan d’action chiffré et classé par priorité. Sa mise en place par Axion-IA.com se chiffre sur devis écrit. La suite, c’est vous qui la décidez.",
    },
  ] satisfies QR[],
  fin: {
    titre: { avant: "Du temps rendu, des coûts ", accent: "mieux pilotés", apres: "\u202f?" },
    liens: [
      { nom: "La Journée IA", href: "/fr/journee-ia" },
      { nom: "Le prix d’un audit", href: "/fr/prix-audit-ia" },
      { nom: "La mise en place de l’IA", href: "/fr/implementation" },
      { nom: "Demander un audit", href: "/fr/audit/demande" },
    ],
  },
} as const;

// ── Niveau : gabarit partagé par /audit/cible, /audit/strategique-pme, /audit/strategique-eti ───────────────────────

export type CleNiveau = "cible" | "strategique-pme" | "strategique-eti";

export interface Niveau {
  cle: CleNiveau;
  chemin: string;
  /** Adresse du formulaire de demande avec l'objet pré-rempli (valeur de `auditContactPath`). */
  hrefDemande: string;
  nomCourt: string;
  titreMeta: string;
  descriptionMeta: string;
  ogAlt: string;
  h1: { avant: string; accent: string; apres: string };
  appui: string;
  pastilles: string[];
  enBref: string;
  choix: { titre: { avant: string; accent: string }; elements: string[] };
  remis: { pieces: string[]; detail: { terme: string; def: string }[] };
  profondeur?: {
    titre: { avant: string; accent: string };
    lead: string;
    marches: { nom: string; texte: string }[];
  };
  etapes: { titre: { avant: string; accent: string }; liste: string[] };
  faqTitre: { avant: string; accent: string };
  faq: QR[];
  pourQui: { terme: string; def: string }[];
  fin: { avant: string; accent: string; apres?: string };
  serviceType: string;
  serviceDescription: string;
  /** V3b : formats de l'ancienne page, un bouton chacun vers `/audit/demande?objet=…` (objet de la configuration d'origine). */
  formats: { nom: string; libelle: string; objet: string }[];
  /** Famille de termes du glossaire (`termesPourOffre("audit", …)`). */
  glossaire: "cible" | "strategique-pme" | "strategique-eti";
}

const FICHE_NIVEAU = {
  k: "Fiche d’opportunité",
  titre: "Une tâche du service",
  legende:
    "Exemple de fiche d’opportunité : tâche, gain estimé, complexité, outil pressenti, cadre RGPD",
} as const;
export { FICHE_NIVEAU };

export const NIVEAUX: Record<CleNiveau, Niveau> = {
  cible: {
    cle: "cible",
    glossaire: "cible",
    formats: [
      { nom: "Ciblé Solo", libelle: "Écrire un message", objet: "audit-cible-solo" },
      { nom: "Ciblé Standard", libelle: "Écrire un message", objet: "audit-cible-standard" },
      { nom: "Ciblé Avancé", libelle: "Écrire un message", objet: "audit-cible-avance" },
    ],
    chemin: "/audit/cible",
    hrefDemande: "/fr/audit/demande?objet=audit-cible",
    nomCourt: "Audit ciblé",
    titreMeta: "Audit IA d’un service : plan chiffré en main · Axion-IA.com",
    descriptionMeta:
      "Un service perd des heures ? L’audit IA repère les tâches que l’IA peut prendre, les compare et chiffre le plan pour votre budget. Sur devis écrit.",
    ogAlt: "Audit IA d’un service : un plan chiffré en main, sur devis.",
    h1: {
      avant: "Où gagner en ",
      accent: "marge",
      apres: " ? L’audit IA d’un service le chiffre.",
    },
    appui: "Un service passé au crible, un plan chiffré à la clé.",
    pastilles: ["Un service", "Sur site ou à distance", "Sur devis"],
    enBref:
      "L’audit IA d’un service, chez Axion-IA.com : un seul service de votre entreprise passé au crible, sur site ou à distance, partout en France : marketing, RH, finance, juridique, opérations ou support. Nous cartographions ses tâches, repérons celles que l’IA peut prendre et remettons un plan chiffré. Sur devis écrit.",
    choix: {
      titre: { avant: "Un service, au ", accent: "choix" },
      elements: [
        "Marketing",
        "Ressources humaines",
        "Opérations",
        "Finance",
        "Juridique",
        "Support",
      ],
    },
    remis: {
      pieces: ["La carte des processus", "Les fiches et le classement", "Le plan chiffré"],
      detail: [
        {
          terme: "La carte des processus",
          def: "Tous les processus du service, avec le volume traité, le temps passé estimé, l’outil en place et la friction constatée : votre photo de départ.",
        },
        {
          terme: "Les fiches et le classement",
          def: "Une fiche par opportunité IA (gain estimé, complexité, outil pressenti, cadre RGPD) et le tableau qui les compare : vous décidez ligne par ligne ce que vous lancez.",
        },
        {
          terme: "Le plan chiffré",
          def: "Phases, charges, dépendances et points de décision, avec le coût de mise en œuvre en face de chaque chantier : un dossier de budget prêt à présenter à la direction.",
        },
      ],
    },
    profondeur: {
      titre: { avant: "Un niveau d’audit pour ", accent: "chaque enjeu" },
      lead: "Du plus simple au plus complet.",
      marches: [
        { nom: "Solo", texte: "À distance, un périmètre simple." },
        { nom: "Standard", texte: "Un service complet, site et visio." },
        { nom: "Avancé", texte: "Un service complexe, plusieurs acteurs." },
      ],
    },
    etapes: {
      titre: { avant: "Trois étapes vers ", accent: "votre plan chiffré" },
      liste: ["Cadrage et échanges sur le terrain", "Carte et classement", "Restitution et plan"],
    },
    faqTitre: { avant: "Questions sur l’audit ", accent: "ciblé" },
    faq: [
      {
        q: "Quelle différence entre Solo, Standard et Avancé ?",
        r: "Solo : à distance, un périmètre simple, une sous-fonction d’un service. Standard : un service complet, avec des échanges sur site et en visio. Avancé : un service complexe, avec plusieurs acteurs et des liens techniques à approfondir. Chaque niveau est chiffré sur devis, après un échange gratuit qui permet de choisir ensemble.",
      },
      {
        q: "Que contient exactement ce que vous remettez ?",
        r: "Trois pièces : la carte des processus du service (volumes, temps passé estimé, outils, frictions), une fiche par opportunité IA (gain estimé, complexité, outil pressenti, cadre RGPD) avec le tableau qui les compare, et le plan d’exécution chiffré, phase par phase. Le tout est présenté en atelier de restitution.",
      },
      {
        q: "Qui faut-il mobiliser dans le service ?",
        r: "Un membre de la direction, quelques responsables et des personnes qui font le travail au quotidien : leurs échanges alimentent la carte. Vous nous donnez aussi vos procédures, vos volumes et vos indicateurs actuels. La charge exacte est précisée dans le devis écrit.",
      },
      {
        q: "Quels services peut-on auditer ?",
        r: "Un seul service par audit ciblé : marketing, ressources humaines, opérations, finance, juridique ou support. Si plusieurs services sont concernés, l’audit stratégique les couvre ensemble, avec une feuille de route commune pour la direction. Un échange gratuit permet de choisir le bon périmètre.",
      },
    ],
    pourQui: [
      {
        terme: "Directions concernées",
        def: "Marketing, ressources humaines, opérations, finance, juridique ou support, dans une entreprise, une association ou une collectivité dont un service concentre beaucoup de tâches répétitives : veille, factures fournisseurs, tri des e-mails, planning, tableaux de bord.",
      },
      {
        terme: "Ce que la direction y gagne",
        def: "Un plan chiffré à présenter avant d’engager un budget IA.",
      },
    ],
    fin: { avant: "Un service plus ", accent: "productif", apres: ", chiffres en main\u202f?" },
    serviceType: "Audit IA d’un service",
    serviceDescription:
      "Audit IA d’un seul service d’une entreprise, d’une association ou d’une collectivité, sur site ou à distance, partout en France : carte des processus, fiches d’opportunité classées, plan d’exécution chiffré. Sur devis écrit.",
  },
  "strategique-pme": {
    cle: "strategique-pme",
    glossaire: "strategique-pme",
    formats: [
      {
        nom: "De 20 à 50 salariés",
        libelle: "Écrire un message",
        objet: "audit-strategique-pme-20-50",
      },
      {
        nom: "De 50 à 250 salariés",
        libelle: "Écrire un message",
        objet: "audit-strategique-pme-50-250",
      },
    ],
    chemin: "/audit/strategique-pme",
    hrefDemande: "/fr/audit/demande?objet=audit-strategique-pme",
    nomCourt: "Audit stratégique",
    titreMeta: "Audit stratégique IA : décidez sur chiffres · Axion-IA.com",
    descriptionMeta:
      "Plusieurs services pourraient gagner du temps avec l’IA : par où commencer ? Nous les auditons et chiffrons un plan d’action pour votre direction. Sur devis.",
    ogAlt: "Audit stratégique IA : un plan chiffré pour la direction, sur devis.",
    h1: {
      avant: "Décidez où investir, ",
      accent: "chiffres en main",
      apres: " : l’audit stratégique IA.",
    },
    appui: "Plusieurs services regardés ensemble, une feuille de route commune.",
    pastilles: ["Plusieurs services", "Sur site ou à distance", "Sur devis"],
    enBref:
      "L’audit stratégique IA couvre plusieurs services de votre organisation. Nous repérons les opportunités, les classons et remettons une feuille de route chiffrée, phase par phase, présentée à votre direction. Sur devis écrit.",
    choix: {
      titre: { avant: "Plusieurs services, ", accent: "un plan" },
      elements: [
        "Marketing et ventes",
        "Ressources humaines",
        "Opérations",
        "Finance",
        "Juridique",
        "Support",
      ],
    },
    remis: {
      pieces: ["La carte par service", "Le classement commun", "La feuille de route"],
      detail: [
        {
          terme: "La carte par service",
          def: "Pour chaque service concerné, les processus, les volumes, les outils en place et les frictions : une même grille de lecture pour tous.",
        },
        {
          terme: "Le classement commun",
          def: "Les opportunités de tous les services comparées sur les mêmes critères (gain estimé, complexité, cadre RGPD) : la direction voit où commencer.",
        },
        {
          terme: "La feuille de route",
          def: "Les chantiers dans l’ordre, avec leur coût de mise en œuvre et leurs points de décision, présentée à la direction.",
        },
      ],
    },
    etapes: {
      titre: { avant: "Trois étapes vers ", accent: "votre feuille de route" },
      liste: [
        "Cadrage avec la direction",
        "Cartes par service et classement commun",
        "Restitution et feuille de route",
      ],
    },
    faqTitre: { avant: "Questions sur l’audit ", accent: "stratégique" },
    faq: [
      {
        q: "Quelle différence avec l’audit ciblé ?",
        r: "L’audit ciblé passe un seul service au crible. L’audit stratégique en couvre plusieurs et les compare sur les mêmes critères, pour que la direction arbitre entre eux. Si un seul service vous préoccupe, commencez par l’audit ciblé ; sinon, un échange gratuit permet de choisir.",
      },
      {
        q: "Combien de services peut-on regarder ensemble ?",
        r: "Autant que le périmètre l’exige : le devis écrit fixe la liste des services retenus. Plus la liste est longue, plus l’audit est approfondi, et plus il est utile de commencer par ceux qui concentrent le plus de tâches répétitives.",
      },
      {
        q: "Qu’est-ce que la direction reçoit à la fin ?",
        r: "Une feuille de route chiffrée, phase par phase : les chantiers classés par rentabilité, leur coût de mise en œuvre et les points de décision. Elle est présentée à la direction en atelier de restitution, pour décider ligne par ligne ce que vous lancez.",
      },
      {
        q: "L’audit stratégique engage-t-il à poursuivre ?",
        r: "Non. Le plan est le vôtre : vous pouvez le mettre en œuvre seul, avec Axion-IA.com ou avec un autre prestataire. La mise en place par Axion-IA.com, si vous la souhaitez, se chiffre sur devis écrit distinct.",
      },
    ],
    pourQui: [
      {
        terme: "Organisations concernées",
        def: "Entreprises, associations et collectivités dont plusieurs services pourraient gagner du temps avec l’IA et qui veulent un plan commun avant d’engager un budget.",
      },
      {
        terme: "Ce que la direction y gagne",
        def: "Une vue d’ensemble chiffrée et un ordre de lancement, plutôt que des essais dispersés service par service.",
      },
    ],
    fin: { avant: "Des services plus ", accent: "productifs", apres: ", chiffres en main\u202f?" },
    serviceType: "Audit stratégique IA",
    serviceDescription:
      "Audit IA de plusieurs services d’une entreprise, d’une association ou d’une collectivité, sur site ou à distance, partout en France : cartes par service, classement commun, feuille de route chiffrée présentée à la direction. Sur devis écrit.",
  },
  "strategique-eti": {
    cle: "strategique-eti",
    glossaire: "strategique-eti",
    formats: [
      {
        nom: "Un ou deux sites, une ou deux activités",
        libelle: "Écrire un message",
        objet: "audit-strategique-eti-base",
      },
      {
        nom: "Plusieurs activités, plusieurs sites",
        libelle: "Demander un cadrage",
        objet: "audit-strategique-eti-bespoke",
      },
    ],
    chemin: "/audit/strategique-eti",
    hrefDemande: "/fr/audit/demande?objet=audit-strategique-eti",
    nomCourt: "Audit multi-sites",
    titreMeta: "Audit IA multi-sites : plan et règles communes · Axion-IA.com",
    descriptionMeta:
      "Plusieurs métiers, plusieurs sites : où lancer l’IA ? Un audit chiffré par activité, un plan d’investissement et une charte d’usage. Sur devis écrit.",
    ogAlt: "Audit IA multi-sites : décider avec un plan chiffré, sur devis.",
    h1: {
      avant: "Un même ",
      accent: "cap",
      apres: " pour tous vos sites : l’audit IA multi-sites.",
    },
    appui: "Plusieurs métiers, plusieurs sites : un cadre commun pour arbitrer.",
    pastilles: ["Plusieurs sites", "Sur site ou à distance", "Sur devis"],
    enBref:
      "L’audit IA multi-sites aide votre direction à arbitrer : où engager l’IA, dans quel ordre, avec quel budget. Cartographie par activité, dossier par opportunité, plan d’investissement et charte d’usage. Sur devis.",
    choix: {
      titre: { avant: "Plusieurs sites, une ", accent: "gouvernance" },
      elements: [
        "Un audit par activité",
        "Une comparaison entre sites",
        "Un dossier par opportunité",
        "Un plan d’investissement",
        "Une charte d’usage de l’IA",
        "Un comité de pilotage",
      ],
    },
    remis: {
      pieces: [
        "La cartographie par activité",
        "Les dossiers d’opportunité",
        "Le plan d’investissement",
      ],
      detail: [
        {
          terme: "La cartographie par activité",
          def: "Chaque activité et chaque site regardés avec la même grille, pour comparer ce qui se ressemble et repérer ce qui se répète d’un site à l’autre.",
        },
        {
          terme: "Les dossiers d’opportunité",
          def: "Un dossier par opportunité : gain estimé, complexité, outil pressenti, cadre RGPD, risques. Chacun peut être présenté seul à une instance de décision.",
        },
        {
          terme: "Le plan d’investissement",
          def: "Les chantiers dans l’ordre, leur coût de mise en œuvre, la charte d’usage de l’IA et l’organisation de pilotage proposée à la direction.",
        },
      ],
    },
    etapes: {
      titre: { avant: "Trois étapes vers ", accent: "votre plan d’investissement" },
      liste: [
        "Cadrage avec la direction générale",
        "Cartographie par activité et classement",
        "Plan d’investissement et restitution",
      ],
    },
    faqTitre: { avant: "Questions sur l’audit ", accent: "multi-sites" },
    faq: [
      {
        q: "À qui s’adresse l’audit multi-sites ?",
        r: "Aux organisations qui comptent plusieurs métiers ou plusieurs sites et dont la direction doit arbitrer : où engager l’IA, dans quel ordre, avec quel budget. Il se distingue de l’audit stratégique par la comparaison entre activités et par la gouvernance proposée.",
      },
      {
        q: "Que contient la charte d’usage de l’IA ?",
        r: "Les règles que la direction fixe pour tous : outils autorisés, données qui ne sortent pas, validation humaine des résultats, personnes à prévenir. Elle est rédigée avec vous à partir de vos pratiques, puis remise avec le plan d’investissement.",
      },
      {
        q: "Peut-on commencer par un seul site ?",
        r: "Oui. Le devis écrit fixe le périmètre : un premier site ou une première activité peut servir de modèle, puis le même cadre s’étend aux autres. Un échange gratuit permet de choisir le point de départ.",
      },
      {
        q: "Qui présente le plan à la direction ?",
        r: "Un spécialiste de l’équipe Axion-IA.com présente le plan en atelier de restitution, avec les dossiers d’opportunité et le plan d’investissement. Vous gardez la décision, ligne par ligne.",
      },
    ],
    pourQui: [
      {
        terme: "Organisations concernées",
        def: "Entreprises, groupements, fédérations, associations et collectivités qui comptent plusieurs métiers ou plusieurs sites, avec une direction qui doit arbitrer.",
      },
      {
        terme: "Ce que la direction y gagne",
        def: "Un cadre commun, des dossiers prêts à décider et une charte d’usage, avant d’engager un budget.",
      },
    ],
    fin: { avant: "Un plan pour ", accent: "décider", apres: ", chiffres en main\u202f?" },
    serviceType: "Audit IA multi-sites",
    serviceDescription:
      "Audit IA pour les organisations à plusieurs métiers ou plusieurs sites (entreprises, groupements, associations, collectivités), sur site ou à distance, partout en France : cartographie par activité, dossier par opportunité, plan d’investissement et charte d’usage. Sur devis écrit.",
  },
};

export const ORDRE_NIVEAUX: CleNiveau[] = ["cible", "strategique-pme", "strategique-eti"];

export const NIVEAU_COMMUN = {
  profondeurLabel: "Les marches du niveau",
  renvoi: {
    titre: { avant: "Pas encore ", accent: "commencé" },
    k: "Le bon point de départ",
    carte: "La Journée IA",
    texte: "Audit le matin, formation l’après-midi.",
    href: "/fr/journee-ia",
  },
  voisinesTitre: { avant: "Les autres ", accent: "niveaux" },
  voisinesGlossaire: { nom: "Glossaire de l’IA", href: "/fr/glossaire" },
  tousLesAudits: { nom: "Tous les audits", href: "/fr/audit" },
  pourQuiResume: "Pour qui",
  detailResume: "Le détail des pièces remises",
  remisTitre: { avant: "Ce que vous ", accent: "recevez" },
  enBrefTitre: "En bref",
} as const;

// ── Demande : /fr/audit/demande ─────────────────────────────────────────────────────────────────────────────────────

export const DEMANDE = {
  titreMeta: "Demander un audit IA : six questions",
  descriptionMeta:
    "Demandez un audit IA : six questions sur votre organisation. Un spécialiste d’Axion-IA.com vous répond et propose le niveau adapté. Sur devis écrit.",
  ogAlt: "Demander un audit IA : six questions, un devis écrit en retour.",
  h1: { avant: "Votre audit IA : ", accent: "dites-nous ce que vous voulez gagner" },
  appui: "Six questions, et un spécialiste vous répond.",
  enBref:
    "Pour demander un audit IA, répondez à six questions sur votre organisation : le niveau d’audit, la taille, le secteur, le lieu, le périmètre et vos coordonnées. Un spécialiste de l’équipe Axion-IA.com vous répond et vous propose le niveau d’audit adapté. Vous réglez sur devis écrit.",
  carte: "Votre demande, en six questions",
  alternative: {
    titre: { avant: "Plutôt en ", accent: "parler" },
    k: "Au téléphone ou en visio",
    carte: "Réserver un appel",
    href: "/fr/appel?depuis=audit-demande-alternative",
  },
  faqTitre: { avant: "Avant ", accent: "d’envoyer" },
  faq: [
    {
      q: "Que se passe-t-il après l’envoi de ma demande ?",
      r: "Un spécialiste de l’équipe Axion-IA.com lit votre demande, puis vous répond avec un devis écrit. L’envoi de ce formulaire est sans engagement ; rien à payer en ligne. Si votre situation relève plutôt de la Journée IA, nous vous le disons.",
    },
    {
      q: "Dois-je connaître le niveau d’audit à choisir ?",
      r: "Non. Choisissez « Je ne sais pas » : nous déterminons ensemble le bon niveau d’après votre taille, votre secteur et le périmètre que vous décrivez. Vous pouvez aussi réserver un appel, un échange gratuit et sans engagement, pour en parler de vive voix.",
    },
    {
      q: "Une association ou une collectivité peut-elle demander un audit ?",
      r: "Oui. L’audit s’adresse aux entreprises, associations, collectivités et organisations, de la plus petite à la plus grande. Indiquez votre secteur et ce que vous aimeriez regarder en priorité : nous adaptons le niveau d’audit et le devis à votre situation, sans engagement de votre part.",
    },
    {
      q: "Que deviennent les informations que j’indique ?",
      r: "Elles servent uniquement à répondre à votre demande et à établir le devis. Elles sont traitées dans le respect du RGPD, avec un hébergement dans l’Union européenne. Les détails, dont vos droits d’accès et de suppression, figurent dans la politique de confidentialité, liée sous le formulaire.",
    },
  ] satisfies QR[],
  fin: {
    titre: { avant: "Savoir où l’IA vous fait ", accent: "gagner", apres: "\u202f?" },
    liens: [
      { nom: "La Journée IA", href: "/fr/journee-ia" },
      { nom: "Le prix d’un audit IA", href: "/fr/prix-audit-ia" },
    ],
  },
} as const;

export const FIL_HUB = [
  { nom: "Accueil", href: "/" },
  { nom: "Audit IA", href: CHEMIN_HUB },
] as const;
