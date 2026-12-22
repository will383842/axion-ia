/**
 * Surcouche « contenu-2027 » de la FAQ (PC-D14) : les 87 questions éditoriales et les 8 thèmes, tels que les
 * maquettes du 16/12/2026 les montrent (dépôt des plans, 24-faq/outils/donnees.py : formules du registre appliquées,
 * retraits listés dans CORRECTIONS-REGISTRE.md). Lue SEULEMENT par le nouveau corps v2027 ; l'ancienne page lit
 * toujours `FAQ_GLOBAL` et la base. Aucune réponse n'est perdue : le test d'écart compare les identifiants.
 * Le prix de la Journée IA n'est jamais écrit ici : le jeton `{journee-ia}` est résolu à l'affichage depuis `pricing.ts`.
 */
export interface ThemeFaq2027 {
  slug: string;
  label: string;
  appui: string;
  titre: string;
  meta: string;
  h1: string;
  bref: string;
}
export interface QuestionFaq2027 {
  id: string;
  cat: string;
  q: string;
  reponse: string[];
  points: string[];
  chiffres: { valeur: string; legende: string }[];
  etapes: { titre: string; detail: string }[];
  nuances: { titre: string; detail: string }[];
  liees: string[];
  metaTitre?: string;
  metaDescription?: string;
}

/** Date de la dernière relecture éditoriale de la surcouche (visible sur chaque fiche). */
export const DATE_RELECTURE_ISO = "2026-12-16";

export const THEMES_FAQ: ThemeFaq2027[] = [
  {
    slug: "general",
    label: "Général",
    appui: "Qui nous sommes, où nous intervenons, comment ça marche.",
    titre: "FAQ : qui nous sommes, comment ça marche · Axion-IA.com",
    meta: "Qui est Axion-IA.com, où intervient-on, comment se passe une collaboration ? Les réponses aux questions générales sur l’IA en entreprise, en mots simples.",
    h1: "Questions générales : qui est Axion-IA.com, comment ça marche",
    bref: "Axion-IA.com est une start-up française. Axion-IA.com répond aux questions générales : qui nous sommes, où nos collaborateurs interviennent (partout en France) et comment se déroule une collaboration, de la première prise de contact à la remise du rapport. Chaque réponse tient en quelques lignes.",
  },
  {
    slug: "interventions",
    label: "Formations IA",
    appui: "Comment vos équipes sont formées, et ce qu’elles savent faire ensuite.",
    titre: "FAQ formation IA : former vos équipes · Axion-IA.com",
    meta: "Comment vos équipes sont formées à l’IA, sur quels outils, que préparer avant ? Les réponses aux questions fréquentes sur la formation IA de vos équipes.",
    h1: "Questions sur la formation IA de vos équipes",
    bref: "Axion-IA.com répond aux questions sur la formation de vos équipes à l’IA : comment elle se passe, ce qu’il faut préparer, ce que vos équipes savent faire ensuite. La Journée IA, elle, se passe toujours dans vos locaux : voyez sa page.",
  },
  {
    slug: "implementation",
    label: "Mise en place de l’IA",
    appui: "Comment l’IA se branche sur vos outils, étape par étape.",
    titre: "FAQ mise en place de l’IA : outils, étapes · Axion-IA.com",
    meta: "Comment une automatisation est mise en place, à quels outils elle se relie, quelles étapes suivre ? Les réponses sur la mise en place de l’IA.",
    h1: "Questions sur la mise en place de l’IA en entreprise",
    bref: "Axion-IA.com répond aux questions sur la mise en place de l’IA : comment on automatise une tâche, comment l’IA se relie à vos outils existants, quelles étapes suivre et ce qui se passe après la livraison.",
  },
  {
    slug: "audit",
    label: "Audit IA",
    appui: "Ce que contient l’audit, et comment les gains sont chiffrés.",
    titre: "FAQ audit IA : ce que vous recevez · Axion-IA.com",
    meta: "En quoi consiste un audit IA, que contient le rapport, comment les gains sont chiffrés ? Les réponses sur l’audit IA en entreprise.",
    h1: "Questions sur l’audit IA : ce que vous recevez",
    bref: "Axion-IA.com répond aux questions sur l’audit IA : en quoi il consiste, comment les gains sont chiffrés, ce que contient le rapport et comment il se déroule. Pour le détail de l’offre, voyez la page Audit. Chaque réponse tient en quelques lignes.",
  },
  {
    slug: "pricing",
    label: "Tarifs & facturation",
    appui: "Comment le prix est établi, et comment on paie.",
    titre: "FAQ tarifs : devis, TVA, paiement · Axion-IA.com",
    meta: "Combien ça coûte, comment se passe le paiement, que dit le devis, que se passe-t-il en cas d’annulation ? Les réponses aux questions sur les tarifs.",
    h1: "Questions sur les tarifs et la facturation",
    bref: "Axion-IA.com répond aux questions sur les tarifs et la facturation : comment le prix est établi, ce que contient le devis, comment se fait le paiement et ce qui se passe en cas d’annulation. Les prix à jour sont toujours sur la page Tarifs.",
  },
  {
    slug: "process",
    label: "Méthode et déroulé",
    appui: "Comment une mission se déroule, et ce que deviennent vos données.",
    titre: "FAQ déroulé d’une mission IA : de A à Z · Axion-IA.com",
    meta: "Comment se passe une mission, de la prise de contact à la remise du rapport ? Les réponses aux questions sur le déroulé et sur vos données personnelles.",
    h1: "Questions sur le déroulé d’une mission et vos données",
    bref: "Axion-IA.com répond aux questions sur la façon dont une mission se déroule : le premier contact, ce que font nos collaborateurs, la remise du rapport, et ce qui concerne vos données personnelles. Chaque réponse est courte et écrite sans jargon.",
  },
  {
    slug: "sites-web",
    label: "Sites web & SaaS augmentés à l'IA",
    appui: "Un chatbot, une recherche plus fine, avec ou sans refonte.",
    titre: "FAQ site web avec IA : chatbot, recherche · Axion-IA.com",
    meta: "Un chatbot sur votre site, une recherche plus intelligente, sans refonte ? Les réponses aux questions fréquentes sur l’ajout de l’IA à un site web.",
    h1: "Questions sur l’IA sur votre site web",
    bref: "Axion-IA.com répond aux questions sur l’ajout de l’IA à un site web : un chatbot qui répond avec vos contenus, une recherche plus intelligente, des recommandations, avec ou sans refonte du site. Chaque réponse est courte et écrite pour un dirigeant, pas pour un développeur.",
  },
  {
    slug: "un-a-un",
    label: "Coaching IA",
    appui: "À qui s’adresse le coaching, et ce qu’il apporte.",
    titre: "FAQ coaching IA : dirigeants, cadres · Axion-IA.com",
    meta: "Un coaching IA est-il fait pour vous ? Les réponses aux questions fréquentes sur le coaching IA pour dirigeants, cadres et managers.",
    h1: "Questions sur le coaching IA",
    bref: "Axion-IA.com répond aux questions sur le coaching IA : à qui il s’adresse, comment se passe une séance, ce qu’il apporte à un dirigeant, un cadre ou un manager. Chaque réponse est courte et sans jargon.",
  },
];

export const QUESTIONS_FAQ: QuestionFaq2027[] = [
  {
    id: "geo-france",
    cat: "general",
    q: "Intervenez-vous partout en France\u00a0?",
    reponse: [
      "Oui. Nous intervenons dans vos locaux, partout en France.",
      "Axion-IA.com ne fonctionne pas en réseau d’agences : ce sont les intervenants qui se déplacent, ou la mission se tient à distance quand c’est plus efficace. Vous savez ce que vous payez avant de signer.",
      "Les 5 prestations sont accessibles sur tout le territoire — audit IA, formations collectives, coaching IA, mise en place de l’IA, sites web IA.",
    ],
    points: [
      "Sur site ou à distance, selon ce que la mission exige vraiment",
      "Les 5 prestations disponibles sur l’ensemble du territoire",
    ],
    chiffres: [],
    etapes: [],
    nuances: [
      {
        titre: "Le sur-site n’est pas obligatoire",
        detail:
          "Beaucoup de missions se tiennent très bien à distance, et c’est souvent plus rentable pour une petite structure. Le format se décide au cadrage, pas d’après la géographie.",
      },
      {
        titre: "Une intervention partout en France",
        detail:
          "Les tarifs ne varient pas d’une région à l’autre : l’intervention a lieu dans vos locaux, partout en France, et le devis indique le total avant tout engagement.",
      },
    ],
    liees: ["geo-metropoles", "geo-tpe-rural", "geo-distance-international"],
  },
  {
    id: "geo-metropoles",
    cat: "general",
    q: "Intervenez-vous dans les métropoles régionales\u00a0?",
    reponse: [
      "Oui, dans toutes. Nos intervenants se déplacent à Lyon, Marseille, Toulouse, Bordeaux, Lille, Nantes, Strasbourg, Montpellier, Rennes, Nice, Reims, Saint-Étienne, Le Havre, Dijon, Angers — et plus généralement dans toute ville française, métropole ou non.",
      "Vous connaissez le montant total avant de vous engager.",
      "Sur place, l’intervention prend la forme qui sert votre besoin : formation collective en intra, de 4 h à 2 journées, pour un groupe de 2 à 15 participants ; journée de coaching IA de 7 à 8 heures sur le poste réel d’une seule personne ; ou phase de terrain d’un audit IA. Et si le déplacement n’apporte rien à votre cas, la mission se tient à distance.",
    ],
    points: [
      "Toutes les capitales régionales, et plus largement toute ville française",
      "Intervention dans vos locaux, partout en France",
      "Formation collective, coaching IA ou phase terrain d’audit",
      "Le format à distance reste possible quand le déplacement n’apporte rien",
    ],
    chiffres: [
      {
        valeur: "2-15",
        legende: "participants en intra",
      },
      {
        valeur: "7-8 h",
        legende: "journée de coaching IA",
      },
    ],
    etapes: [],
    nuances: [
      {
        titre: "Ce n’est pas une antenne locale",
        detail:
          "Il n’y a pas de bureau Axion-IA.com à Lyon ou à Nantes. Ce sont les intervenants qui viennent chez vous, à la date convenue, avec leur propre équipement.",
      },
      {
        titre: "Le prix ne dépend pas de la ville",
        detail:
          "Les tarifs sont les mêmes de Paris à Perpignan. Le devis indique le total avant tout engagement.",
      },
    ],
    liees: ["geo-france", "geo-tpe-rural", "geo-distance-international"],
  },
  {
    id: "geo-tpe-rural",
    cat: "general",
    q: "Et pour les artisans, TPE, PME, associations et collectivités en zone rurale\u00a0?",
    reponse: [
      "Oui, sans réserve. Artisans, commerçants, TPE, PME, associations et collectivités sont accompagnés partout en France, y compris en zone rurale et dans les petites villes. La taille de votre commune ne change ni l’accès aux prestations, ni les conditions tarifaires : elles sont identiques d’un bout à l’autre du territoire.",
      "Quand le terrain est indispensable, parce qu’il faut voir un atelier, un poste de production ou réunir toute l’équipe, l’intervention sur site reste évidemment possible.",
      "Concrètement, un artisan ou un commerçant ne démarre pas par un chantier lourd.",
    ],
    points: [
      "Artisans, commerçants, TPE, PME, associations et collectivités, partout en France",
      "Zones rurales et petites villes incluses, sans condition de taille",
      "Le distanciel fait gagner du temps, à qualité égale",
      "Sur site quand le terrain l’exige : atelier, production, équipe entière",
    ],
    chiffres: [
      {
        valeur: "4 h",
        legende: "format de formation le plus court",
      },
      {
        valeur: "2-15",
        legende: "participants par groupe",
      },
      {
        valeur: "7-8 h",
        legende: "journée de coaching IA",
      },
    ],
    etapes: [],
    nuances: [
      {
        titre: "Le distanciel n’est pas un pis-aller",
        detail:
          "Pour une petite structure, c’est souvent le format le plus rentable : pas de demi-journée perdue sur la route, et on travaille sur vos vrais dossiers.",
      },
      {
        titre: "Ce n’est pas réservé aux entreprises déjà équipées",
        detail:
          "Aucun prérequis technique. On part de vos outils actuels, même s’ils se résument à une boîte mail, un tableur et un logiciel de facturation.",
      },
    ],
    liees: ["geo-france", "geo-metropoles", "tpe-ia"],
  },
  {
    id: "geo-distance-international",
    cat: "interventions",
    q: "Pouvez-vous intervenir à distance\u00a0?",
    reponse: [
      "Oui, les deux sont possibles. À distance, la session se tient en visioconférence sécurisée avec partage d’écran : le contenu, la durée et les ateliers sont identiques à ceux du présentiel, et les accès aux outils sont préparés avec vous en amont si besoin. C’est le format le plus simple quand vos équipes sont réparties sur plusieurs sites.",
      "Sur site, nous intervenons dans vos locaux, partout en France. Les interventions se déroulent en français ou en anglais.",
      "Le format hybride existe aussi (sur place et à distance).",
    ],
    points: [
      "Distanciel en visioconférence sécurisée : même contenu, même durée, mêmes ateliers",
      "Sessions en français ou en anglais, format hybride possible",
    ],
    chiffres: [],
    etapes: [],
    nuances: [
      {
        titre: "À distance ne veut pas dire au rabais",
        detail:
          "Même programme, même durée, même niveau d’interactivité : les ateliers portent dans les deux cas sur les tâches réelles apportées par les participants. Seule la salle change.",
      },
      {
        titre: "Ce n’est pas un webinaire",
        detail:
          "Le groupe reste restreint, chacun pratique sur son propre poste et le formateur passe d’un participant à l’autre. Une session à distance n’est pas une diffusion descendante.",
      },
    ],
    liees: ["geo-france", "presentiel-distance", "formation-ia-entreprise"],
  },
  {
    id: "definition-axion-ia",
    cat: "general",
    q: "Qu’est-ce qu’Axion-IA.com\u00a0?",
    reponse: [
      "Axion-IA.com accompagne les TPE, PME, associations, fédérations, collectivités et administrations en France. Concrètement : des intervenants seniors qui viennent travailler sur vos outils, vos données et vos dossiers réels, plutôt que de livrer une présentation sur l’intelligence artificielle.",
      "L’offre tient en cinq prestations. Les Formations IA, en intra, de 4 heures à 2 journées, pour un groupe de 2 à 15 participants. Le Coaching IA, une journée de 7 à 8 heures avec une seule personne, sur son poste. L’Audit IA, qui cartographie vos process et chiffre les opportunités, sur quatre niveaux. La Mise en place de l’IA, qui met en production les automatisations retenues. Et les Sites web IA, pour greffer chatbot, recherche sémantique ou agents sur votre plateforme.",
      "Nous intervenons dans vos locaux, partout en France, ou à distance pour les formations et le coaching. Le premier échange, gratuit, se fait en visio ou par téléphone.",
    ],
    points: [
      "Accompagnement basé en France, intervenants seniors",
      "Cinq prestations : formations, coaching IA, audit, mise en place de l’IA, sites web IA",
      "On travaille sur vos outils et vos données réelles, pas sur des cas d’école",
    ],
    chiffres: [
      {
        valeur: "5",
        legende: "prestations au catalogue",
      },
    ],
    etapes: [],
    nuances: [
      {
        titre: "Ce n’est pas un éditeur de logiciel",
        detail:
          "Axion-IA.com ne vend aucune licence et n’impose aucun outil. Le choix des modèles est justifié dans chaque devis, et il n’y a aucun lock-in technologique.",
      },
      {
        titre: "Ce n’est pas une prestation de slides",
        detail:
          "Les journées se déroulent sur vos comptes et vos documents. Les équipes repartent avec des méthodes applicables dès le lendemain, pas avec un support de présentation.",
      },
    ],
    liees: ["les-3-modules-axion-ia", "comment-commencer", "choisir-cabinet-ia"],
  },
  {
    id: "les-3-modules-axion-ia",
    cat: "general",
    q: "Quelles sont les prestations d’Axion-IA.com\u202f?",
    reponse: [
      "Le découpage historique en trois modules — interventions, audit, implémentation — a été élargi : l’offre Axion-IA.com compte aujourd’hui cinq prestations, et c’est cette liste qui fait foi.",
      "Les Formations IA se déroulent en intra, de 4 heures à 2 journées, pour un groupe de 2 à 15 participants, dans vos locaux ou à distance. Le Coaching IA est une journée de 7 à 8 heures avec une seule personne, sur son poste réel. L’Audit IA cartographie vos process et chiffre les opportunités, sur quatre niveaux selon la taille de l’entreprise et le périmètre. La Mise en place de l’IA met en production les automatisations retenues, à la livraison. Les Sites web IA greffent chatbot, recherche sémantique ou agents sur votre site existant, ou construisent une plateforme IA-native.",
      "Ces cinq prestations sont indépendantes : rien n’oblige à les enchaîner dans cet ordre.",
    ],
    points: [
      "Cinq prestations aujourd’hui, et non plus trois modules",
      "Formations IA : 4 heures à 2 journées, en intra, 2 à 15 participants",
      "Coaching IA : une journée, une seule personne, sur son poste",
      "Audit IA sur quatre niveaux ; Mise en place de l’IA livrée en production",
      "Sites web IA : chatbot, recherche sémantique, agents, plateforme sur mesure",
    ],
    chiffres: [
      {
        valeur: "5",
        legende: "prestations au catalogue",
      },
      {
        valeur: "4",
        legende: "niveaux d’audit IA",
      },
      {
        valeur: "2-15",
        legende: "participants par formation",
      },
    ],
    etapes: [],
    nuances: [
      {
        titre: "Trois modules, cinq prestations",
        detail:
          "Le mot « modules » vient du lancement, quand l’offre en comptait trois. La liste officielle en compte cinq : formations, coaching IA, audit, mise en place de l’IA, sites web IA.",
      },
    ],
    liees: ["definition-axion-ia", "tarifs-publics-transparents", "comment-commencer"],
  },
  {
    id: "securite-donnees-ia",
    cat: "process",
    q: "Mes données sont-elles partagées\u00a0?",
    reponse: [
      "Non. Vos données ne sont ni revendues, ni partagées à des fins publicitaires, et aucune donnée sensible n’est transmise à un tiers sans votre accord explicite. L’hébergement par défaut des solutions déployées est européen (Hetzner, Francfort), et les services edge privilégient les points de présence situés dans l’Union européenne.",
      "Le cadre est contractuel avant d’être technique. L’engagement de confidentialité couvre toute la durée de la mission et les trois années qui suivent. Lorsque Axion-IA.com traite des données personnelles pour votre compte, un accord de sous-traitance au sens de l’article 28 du RGPD précise la nature du traitement, les mesures de sécurité et le sort des données en fin de prestation. La liste complète des sous-traitants, avec leur localisation et leur cadre de transfert, est publiée sur la page sous-processeurs, et toute évolution est notifiée trente jours avant.",
      "Selon la sensibilité, la stack peut être open-source et auto-hébergée chez vous plutôt que confiée à un service tiers. C’est un arbitrage posé au cadrage technique, pas une option de dernière minute.",
    ],
    points: [
      "Aucune donnée revendue, aucun usage publicitaire",
      "Hébergement par défaut dans l’Union européenne (Hetzner, Francfort)",
      "Confidentialité engagée pendant la mission et 3 ans après",
      "Liste des sous-traitants publique, préavis de 30 jours avant tout changement",
      "Option open-source auto-hébergée chez vous pour les cas sensibles",
    ],
    chiffres: [
      {
        valeur: "3 ans",
        legende: "de confidentialité après la mission",
      },
      {
        valeur: "art. 28",
        legende: "le cadre RGPD applicable",
      },
      {
        valeur: "UE",
        legende: "hébergement par défaut",
      },
    ],
    etapes: [],
    nuances: [
      {
        titre: "Ce n’est pas une certification",
        detail:
          "Axion-IA.com applique un cadre contractuel et technique documenté, mais n’affiche aucun label de sécurité. Ce que vous obtenez, ce sont des engagements écrits et une liste de sous-traitants vérifiable.",
      },
      {
        titre: "Hébergement européen ne veut pas dire zéro tiers",
        detail:
          "Certains outils utilisés restent établis hors UE. Leur localisation et leur cadre de transfert sont indiqués un par un sur la page sous-processeurs, plutôt que résumés par une formule générale.",
      },
      {
        titre: "La conformité de vos traitements reste la vôtre",
        detail:
          "Sur vos propres données, c’est vous qui êtes responsable de traitement. Axion-IA.com intervient comme sous-traitant et documente ce qu’il fait, sans se substituer à votre analyse ni à votre conseil.",
      },
    ],
    liees: [
      "confidentialite-projet-ia",
      "ia-on-premise",
      "ia-donnees-entrainement-confidentialite",
    ],
  },
  {
    id: "outils-ia",
    cat: "general",
    q: "Quels outils IA utilisez-vous\u00a0?",
    reponse: [
      "Un mix, choisi cas par cas : des modèles open-source (Llama, Mistral) et des modèles propriétaires (GPT-4, Claude). Le choix est justifié dans chaque devis et il n’y a aucun lock-in technologique — vous n’êtes lié ni à un éditeur, ni à nous.",
      "En formation et en coaching, on prend en main les assistants réellement utilisés en entreprise — ChatGPT, Claude et Gemini — ainsi que les extensions de navigateur et les transcripteurs de réunion. La page Stack IA détaille les 11 outils que nous utilisons au quotidien, répartis en cinq usages : réfléchir, produire, capter, construire, orchestrer.",
      "En implémentation, nous livrons du code sur mesure (Node.js, Python, TypeScript) dans vos systèmes plutôt que des workflows montés sur une plateforme tierce ; Make ou Zapier ne sont mobilisés que sur demande explicite. Pour les données sensibles, les modèles open-source peuvent tourner dans votre propre infrastructure ou sur une infrastructure dédiée hébergée dans l’Union européenne.",
    ],
    points: [
      "Open-source (Llama, Mistral) et propriétaire (GPT-4, Claude), selon le cas",
      "Choix du modèle justifié dans chaque devis, aucun lock-in technologique",
      "En formation : ChatGPT, Claude, Gemini, extensions et transcripteurs de réunion",
      "En implémentation : code sur mesure dans vos systèmes, pas de no-code par défaut",
      "Modèles open-source déployables chez vous ou sur infrastructure dédiée en UE",
    ],
    chiffres: [
      {
        valeur: "11",
        legende: "outils sur la page Stack IA",
      },
      {
        valeur: "5",
        legende: "usages couverts",
      },
      {
        valeur: "3",
        legende: "assistants pris en main en formation",
      },
    ],
    etapes: [],
    nuances: [
      {
        titre: "Nous ne revendons aucun outil",
        detail:
          "Axion-IA.com n’est le distributeur d’aucun éditeur. Un modèle est retenu parce qu’il convient à votre cas, et le devis explique pourquoi.",
      },
      {
        titre: "Le no-code n’est pas la position par défaut",
        detail:
          "Zapier, Make et les plateformes équivalentes restent possibles si vos équipes les utilisent déjà en production. Sinon, nous livrons du code que vous possédez.",
      },
      {
        titre: "Le cloud n’est pas obligatoire",
        detail:
          "Un déploiement local (on-premise) est possible pour des données médicales ou confidentielles. Par défaut, l’hébergement est européen.",
      },
    ],
    liees: ["chatgpt-vs-claude", "no-code-position", "ia-on-premise"],
  },
  {
    id: "no-code-position",
    cat: "implementation",
    q: "Utilisez-vous Zapier, Make ou des plateformes no-code\u00a0?",
    reponse: [
      "Non, pas par défaut. Axion-IA.com livre du code custom de qualité production — Node.js, Python, TypeScript, infrastructures cloud-native — directement dans VOS systèmes, jamais dans des plateformes tierces qui louent l’accès à vos données.",
      "Les raisons sont simples : souveraineté RGPD (vos données restent chez vous), zéro lock-in éditeur (vous possédez le code, les workflows et la documentation), performances 10× supérieures grâce aux appels API directs sans saut d’entrée-sortie entre les étapes, et conformité AI Act native — traçabilité des actions, versioning git, tests automatisés.",
      "Make, Zapier, n8n, Bubble ou Airtable restent possibles sur demande client explicite, typiquement quand votre équipe ops les pilote déjà en production et veut les conserver. Nous y greffons alors les briques IA proprement : garde-fous, gestion des erreurs, quotas surveillés, et logique documentée pour qu’une bascule vers du custom reste faisable. C’est notre différence avec ceux qui assemblent des workflows préfabriqués : nous construisons, nous ne collons pas des briques.",
    ],
    points: [
      "Par défaut : du code custom livré dans vos systèmes, pas dans une plateforme louée",
      "Vous possédez le code, les workflows et la documentation",
      "Appels API directs, sans saut d’entrée-sortie entre chaque étape",
      "Conformité AI Act native : traçabilité, versioning git, tests automatisés",
      "n8n, Make, Zapier, Bubble, Airtable : uniquement sur demande explicite",
    ],
    chiffres: [
      {
        valeur: "10×",
        legende: "de performances en plus",
      },
      {
        valeur: "5",
        legende: "plateformes no-code couvertes",
      },
      {
        valeur: "0",
        legende: "dépendance verrouillée",
      },
    ],
    etapes: [],
    nuances: [
      {
        titre: "Ce n’est pas un rejet du no-code",
        detail:
          "n8n, Make, Zapier, Bubble et Airtable sont pris en charge quand votre équipe les utilise déjà en production. Ce que nous refusons, c’est d’en faire la réponse par défaut à un besoin qui mérite du code.",
      },
      {
        titre: "Ce n’est pas un aller sans retour",
        detail:
          "Si vous partez d’une stack no-code, nous documentons la logique de vos scénarios dès la conception, pour qu’une migration ultérieure vers du custom se fasse sans tout reconstruire.",
      },
    ],
    liees: ["outils-ia", "ia-souveraine-europe", "implementation-ia-sur-mesure"],
  },
  {
    id: "facturation",
    cat: "pricing",
    q: "Comment se passe la facturation\u00a0?",
    reponse: [
      "Chaque prestation est chiffrée dans un devis détaillé, valable 30 jours ; la commande devient ferme à réception de ce devis signé, accompagné le cas échéant de l’acompte convenu. Le règlement s’effectue par virement, à la commande pour les prestations courantes ; au-delà d’un certain montant, un échelonnement — acompte au démarrage, solde à la livraison — peut être convenu et figure alors au devis.",
      "Tous nos devis sont établis hors taxes : la TVA française à 20 % s’ajoute sur la facture. Le montant validé avant démarrage est celui qui apparaît sur la facture — pas de régie, pas de facturation à l’heure passée, pas de dépassement de périmètre décidé en cours de route. Et si un imprévu tombe côté client, la prestation est reportable une fois sans frais, à une date convenue entre les parties.",
    ],
    points: [
      "Devis détaillé valable 30 jours : la commande est ferme à la signature",
      "Règlement par virement bancaire, aucun contrat récurrent ni engagement de durée",
      "Devis établis hors taxes — la TVA française à 20 % s’ajoute sur la facture",
      "Prestation reportable une fois sans frais en cas d’imprévu",
    ],
    chiffres: [
      {
        valeur: "20 %",
        legende: "de TVA en sus",
      },
      {
        valeur: "1",
        legende: "report sans frais possible",
      },
    ],
    etapes: [
      {
        titre: "Signature et règlement",
        detail:
          "La commande devient ferme au retour du devis signé, avec l’acompte convenu s’il y en a un. Virement bancaire ; l’échéancier éventuel figure au devis.",
      },
      {
        titre: "Livraison puis facture",
        detail:
          "La facture reprend exactement le montant validé, hors taxes, avec la TVA applicable. Aucun ajustement à la hausse en fin de mission.",
      },
    ],
    nuances: [
      {
        titre: "Ce n’est pas un contrat récurrent",
        detail:
          "Chaque prestation est un livrable autonome, sans engagement de durée. Seuls les formats explicitement récurrents — coaching régulier, maintenance — reposent sur un contrat, et c’est écrit au devis.",
      },
      {
        titre: "Ce n’est pas de la régie",
        detail:
          "On ne facture pas les heures passées mais un forfait sur un périmètre écrit. Si le périmètre change, cela fait l’objet d’un avenant discuté, jamais d’une ligne supplémentaire découverte sur la facture.",
      },
      {
        titre: "Les devis ne sont pas TTC",
        detail:
          "Tous les montants de nos devis sont hors taxes. La TVA s’ajoute sur la facture selon le régime applicable au client : à budgéter dès le départ.",
      },
    ],
    liees: ["tarifs-publics-transparents", "cout-projet-ia-pme", "budget-demarrer-ia"],
  },
  {
    id: "comment-commencer",
    cat: "general",
    q: "Par où commencer avec l’IA dans mon entreprise\u00a0?",
    reponse: [
      "Par un cas réel, pas par un plan stratégique. La première étape recommandée est une intervention de découverte — une demi-journée ou une journée — qui identifie 3 à 5 process candidats à l’IA dans votre contexte. L’intervenant arrive avec ses modèles, travaille sur vos données et démontre des gains concrets avant tout engagement.",
      "Si vous voulez faire monter une équipe, ce sera une formation en intra. Si le sujet est votre propre poste, ce sera le coaching IA. Si vous cherchez une cartographie chiffrée de l’entreprise, ce sera l’audit IA.",
      "Aucune compétence technique n’est requise, et aucune installation logicielle n’est demandée de votre côté, ni sur place ni à distance : la visioconférence se fait sur Zoom, depuis le navigateur.",
    ],
    points: [
      "Commencer par un cas réel, pas par une stratégie IA",
      "Journée de découverte : 3 à 5 process candidats identifiés sur vos données",
      "Aucune compétence technique requise, rien à installer, ni sur place ni à distance",
    ],
    chiffres: [
      {
        valeur: "3-5",
        legende: "process identifiés",
      },
      {
        valeur: "J+1",
        legende: "équipes opérationnelles",
      },
    ],
    etapes: [
      {
        titre: "Journée de découverte",
        detail:
          "Une demi-journée ou une journée sur vos données réelles : 3 à 5 process candidats à l’IA sont identifiés et les gains sont démontrés en direct.",
      },
      {
        titre: "Mise en pratique",
        detail:
          "Les équipes appliquent dès le lendemain. Ce qui mérite d’être automatisé passe ensuite en implémentation.",
      },
    ],
    nuances: [
      {
        titre: "Ce n’est pas un projet informatique",
        detail:
          "La première étape ne demande ni budget IT, ni installation, ni compétence technique : l’intervenant vient avec son propre équipement.",
      },
      {
        titre: "Ce n’est pas un audit",
        detail:
          "La journée de découverte porte sur 3 à 5 process. La cartographie complète de l’entreprise, avec scoring et chiffrage des opportunités, c’est l’audit IA — une prestation distincte.",
      },
      {
        titre: "Il n’y a pas d’ordre imposé",
        detail:
          "Rien n’oblige à passer par la découverte avant une formation ou une implémentation. C’est un point d’entrée recommandé, pas un préalable.",
      },
    ],
    liees: ["definition-axion-ia", "budget-demarrer-ia", "premier-diagnostic-ia"],
  },
  {
    id: "delai-implementation",
    cat: "implementation",
    q: "Quel est le délai pour mettre en place l’IA en entreprise\u202f?",
    reponse: [
      "La mission se termine à la mise en production : aucun suivi n’est prévu après la livraison.",
      "Le périmètre fait varier ce délai dans les deux sens.",
      "Rien n’oblige à attendre la fin pour voir quelque chose : on travaille par sprints courts avec des démos régulières, donc vous validez à chaque étape au lieu de découvrir le résultat au dernier jour. Et si votre besoin est d’abord de faire monter vos équipes, une formation collective les rend opérationnelles dès le lendemain.",
    ],
    points: ["Livraison à la mise en production, sans suivi après la livraison"],
    chiffres: [],
    etapes: [],
    nuances: [
      {
        titre: "Une formation ne suit pas ce calendrier",
        detail:
          "Une formation collective n’a pas de phase de développement. Les équipes sont opérationnelles dès le lendemain de la session, sur leurs propres cas.",
      },
    ],
    liees: [
      "implementation-ia-sur-mesure",
      "accompagnement-post-implementation",
      "integration-ia-entreprise-concrete",
    ],
  },
  {
    id: "ia-remplace-salaries",
    cat: "general",
    q: "L’IA va-t-elle remplacer mes salariés\u00a0?",
    reponse: [
      "Non : l’IA automatise des tâches, pas des métiers. Elle prend en charge le répétitif à faible valeur — saisie, classement, rédaction d’e-mails standards, comptes-rendus de réunion, recherche d’informations — et libère du temps sur les missions à forte valeur ajoutée.",
      "En pratique, cela donne des équipes qui produisent davantage à effectif constant, une masse salariale qui n’augmente plus au rythme de la croissance, et certains postes qui évoluent vers des missions plus stratégiques.",
      "C’est un levier de productivité, et l’arbitrage sur l’organisation reste le vôtre. Axion-IA.com intervient sur le diagnostic technique et la transformation des process ; nous ne conseillons ni sur l’organisation RH interne, ni sur les décisions d’effectif.",
    ],
    points: [
      "L’IA automatise des tâches répétitives, pas des métiers",
      "Saisie, classement, e-mails standards, comptes-rendus, recherche d’informations",
      "Plus de production à effectif constant, certains postes évoluent",
      "L’organisation RH reste votre décision : nous intervenons sur les process",
    ],
    chiffres: [],
    etapes: [],
    nuances: [
      {
        titre: "Ce n’est pas un plan de réduction d’effectifs",
        detail:
          "Axion-IA.com n’intervient ni sur l’organisation RH, ni sur les décisions d’effectif. Notre périmètre s’arrête au diagnostic technique et à la transformation des process.",
      },
      {
        titre: "Toutes les tâches ne s’automatisent pas",
        detail:
          "L’IA générative excelle sur le langage, la recherche et l’analyse. Les tâches qui demandent une relation client, un arbitrage ou une responsabilité engagée restent humaines.",
      },
      {
        titre: "Le gain n’est pas automatique",
        detail:
          "Sans prise en main, les outils restent inutilisés. C’est exactement ce que traitent la formation et le coaching IA : rendre les équipes autonomes sur leurs propres cas.",
      },
    ],
    liees: ["heures-semaine-pme", "pme-ia", "automatiser-taches-ia"],
  },
  {
    id: "competences-techniques",
    cat: "interventions",
    q: "Faut-il avoir des compétences techniques pour bénéficier d’une intervention IA\u00a0?",
    reponse: [
      "Non, aucune. Les formations Axion-IA.com s’adressent à des équipes non techniques : la seule qui suppose une aisance en développement ou en administration système est celle destinée aux profils IT. Partout ailleurs, on part du principe que certains participants n’ont jamais ouvert un outil d’IA, et chaque notion est démontrée en direct avant d’être pratiquée immédiatement.",
      "Côté matériel, rien à installer, ni sur place ni à distance. Sur place, un smartphone ou un ordinateur et une connexion internet suffisent (un ordinateur pour IA pour l’IT et IA pour l’automatisation, qui font construire sur poste ; un ordinateur est recommandé pour les exercices sur tableur). À distance, il faut un ordinateur avec caméra et micro et une connexion internet : la visioconférence se fait sur Zoom, depuis le navigateur, sans rien installer, et se teste avant la session. Les accès aux outils sont préparés avec vous en amont si besoin.",
      "Ce qui compte n’est donc pas le niveau technique, mais le fait d’arriver avec de vraies tâches à traiter. Les participants qui utilisent déjà l’IA de temps en temps ne perdent rien pour autant : ils y gagnent une méthode et des réflexes de vérification qu’ils n’ont généralement pas.",
    ],
    points: [
      "Aucun prérequis technique : les formations sont conçues pour des équipes non techniques",
      "Seule exception, la formation destinée aux profils IT suppose une aisance en développement",
      "Rien à installer : sur place, un smartphone ou un ordinateur et une connexion internet suffisent (un ordinateur pour IA pour l’IT et IA pour l’automatisation, recommandé pour les exercices sur tableur) ; à distance, un ordinateur avec caméra et micro, une connexion internet et Zoom dans le navigateur",
      "Les accès aux outils sont préparés avec vous en amont si besoin",
      "Chaque notion est démontrée en direct, puis pratiquée sur vos propres tâches",
    ],
    chiffres: [
      {
        valeur: "0",
        legende: "prérequis technique",
      },
      {
        valeur: "3",
        legende: "assistants pratiqués",
      },
      {
        valeur: "2-15",
        legende: "participants par groupe",
      },
      {
        valeur: "4 h",
        legende: "format le plus court",
      },
    ],
    etapes: [],
    nuances: [
      {
        titre: "Ce n’est pas un cours d’informatique",
        detail:
          "On n’écrit pas de code et on ne configure rien. On apprend à formuler une demande, à choisir le bon assistant et à relire ce qui en sort avant de le diffuser.",
      },
      {
        titre: "Ce n’est pas une démonstration à regarder",
        detail:
          "Chaque notion est suivie d’une pratique immédiate sur une tâche réelle du participant. Les exercices sont différenciés par profil et une partie se fait en binômes.",
      },
      {
        titre: "Débuter ne veut pas dire être seul dans son cas",
        detail:
          "Le groupe compte 2 à 15 personnes et mélange les niveaux : ceux qui n’ont jamais essayé et ceux qui utilisent déjà l’IA. C’est ce mélange qui fait avancer la salle.",
      },
    ],
    liees: ["formation-ia-entreprise", "equipes-operationnelles", "outils-ia"],
  },
  {
    id: "roi-mesurer",
    cat: "audit",
    q: "Comment mesurer ce qu’un projet IA vous rapporte\u202f?",
    reponse: [
      "On mesure le ROI d’un projet IA en partant du temps, jamais de l’argent.",
      "Le calcul s’enchaîne toujours dans le même ordre. Vous estimez les heures quotidiennes passées sur les tâches répétitives, vous les multipliez par l’effectif concerné et par une hypothèse d’adoption assumée : notre modèle retient de 40 % d’efficacité pour une adoption prudente à 75 % pour des workflows réellement outillés et pratiqués tous les jours. Vous obtenez des heures rendues, converties en jours libérés puis en équivalents temps plein. La conversion en euros n’arrive qu’en dernier : heures annuelles rendues multipliées par votre coût horaire chargé.",
      "Le simulateur /roi enchaîne ces étapes avant toute intervention et publie chacune de ses hypothèses.",
    ],
    points: [
      "Trois dimensions : temps gagné, coût des tâches automatisées, qualité des livrables",
      "On part des heures, jamais des euros — la conversion financière vient en dernier",
      "Heures rendues, puis jours libérés, puis équivalents temps plein",
      "Le simulateur /roi chiffre l’estimation avant toute intervention",
    ],
    chiffres: [
      {
        valeur: "3",
        legende: "dimensions mesurées",
      },
      {
        valeur: "40-75 %",
        legende: "efficacité selon l’adoption",
      },
    ],
    etapes: [
      {
        titre: "Comptez les heures répétitives",
        detail:
          "Par personne et par jour, le temps passé à rédiger, chercher, résumer et reporter. Une estimation à la louche suffit pour démarrer.",
      },
      {
        titre: "Choisissez votre hypothèse d’adoption",
        detail:
          "De 40 % d’efficacité pour une adoption prudente à 75 % pour des workflows réellement reconstruits et pratiqués au quotidien.",
      },
      {
        titre: "Convertissez en heures rendues",
        detail:
          "Multipliez par l’effectif concerné : vous obtenez des heures rendues, puis des jours libérés, puis des équivalents temps plein sur l’année.",
      },
      {
        titre: "Passez en euros en dernier",
        detail:
          "Heures annuelles rendues multipliées par votre coût horaire chargé. C’est une conclusion du calcul, jamais son point de départ.",
      },
    ],
    nuances: [
      {
        titre: "Ce n’est pas un engagement de résultat",
        detail:
          "Le simulateur produit des ordres de grandeur à partir d’hypothèses publiées sur la page. Pour un chiffrage sur vos process réels, avec mesure avant/après, c’est l’objet de l’audit IA.",
      },
      {
        titre: "Ce n’est pas qu’une histoire d’euros",
        detail:
          "Les erreurs évitées et les délais tenus pèsent autant que les heures gagnées. Ils ne se convertissent pas en euros : ils se constatent sur la qualité des livrables.",
      },
    ],
    liees: ["budget-demarrer-ia", "audit-ia-definition", "cout-projet-ia-pme"],
  },
  {
    id: "ai-act-2026",
    cat: "general",
    q: "AI Act\u00a0: quelles obligations pour les entreprises qui utilisent l’IA\u00a0?",
    reponse: [
      "L’AI Act européen est entré en vigueur en 2024 et son application est échelonnée de 2025 à 2027. Il classe les systèmes d’IA par niveau de risque et fait porter des exigences différentes selon cette classification.",
      "Pour une entreprise qui utilise de l’IA générative sans la développer, trois articles reviennent le plus souvent. L’article 4 porte sur la maîtrise de l’IA par les équipes (applicable depuis février 2025, réécrit en juillet 2026 par le règlement (UE) 2026/1744) : il vise des mesures adaptées au contexte, la formation étant l’une d’elles, pas une formation imposée à chacun. L’article 5 : ne pas recourir aux pratiques interdites (depuis février 2025). L’article 50 : selon votre rôle (fournisseur ou déployeur, c’est-à-dire utilisateur), informer de l’interaction avec une IA, signaler les hypertrucages et certains textes d’intérêt public générés (en principe depuis le 2 août 2026). Les exigences « haut risque » (recrutement, suivi des salariés…) sont reportées au 2 décembre 2027 (annexe III). S’y ajoutent les obligations RGPD, qui continuent de s’appliquer pleinement aux données traitées.",
      "Axion-IA.com peut aider à mettre en place des dispositifs techniques : étiquetage des contenus générés, traçabilité des traitements, versionnage. C’est un travail technique, pas une prestation juridique — la qualification exacte de vos systèmes et l’analyse de vos obligations relèvent de votre conseil.",
    ],
    points: [
      "Entré en vigueur en 2024, application échelonnée de 2025 à 2027",
      "Les systèmes d’IA sont classés par niveau de risque",
      "Article 4 : maîtrise de l’IA par les équipes (réécrit en 2026)",
      "Article 50 : selon votre rôle (fournisseur ou déployeur, c’est-à-dire utilisateur), informer de l’interaction avec une IA, signaler hypertrucages et certains textes d’intérêt public générés",
      "Haut risque : reporté au 2 décembre 2027 (annexe III)",
      "Le RGPD continue de s’appliquer en parallèle",
    ],
    chiffres: [
      {
        valeur: "2024",
        legende: "entrée en vigueur",
      },
      {
        valeur: "02/02/2025",
        legende: "maîtrise de l’IA et pratiques interdites",
      },
      {
        valeur: "02/08/2026",
        legende: "transparence (art. 50)",
      },
      {
        valeur: "02/12/2027",
        legende: "haut risque, après report",
      },
    ],
    etapes: [],
    nuances: [
      {
        titre: "Ce n’est pas une prestation juridique",
        detail:
          "Axion-IA.com met en place les dispositifs techniques : étiquetage, traçabilité, versionnage. La qualification de vos systèmes et l’analyse de vos obligations relèvent de votre conseil juridique.",
      },
      {
        titre: "Toutes les obligations ne visent pas tout le monde",
        detail:
          "Le règlement gradue les obligations selon le rôle tenu — fournisseur du système ou entreprise qui l’utilise — et selon le niveau de risque. Utiliser un assistant du marché n’emporte pas les mêmes exigences que publier un système à haut risque.",
      },
      {
        titre: "L’échéance n’est pas unique",
        detail:
          "L’application est échelonnée de 2025 à 2027, étape par étape. Il n’y a pas une date unique à laquelle tout devient exigible d’un coup.",
      },
    ],
    liees: ["rgpd-ia", "ia-droit-auteur-contenu", "risques-ia-entreprise"],
  },
  {
    id: "pme-ia",
    cat: "general",
    q: "Comment l’IA aide-t-elle une TPE, une PME, une association ou une collectivité concrètement\u00a0?",
    reponse: [
      "Par des gains de temps sur des tâches quotidiennes, obtenus sans projet informatique. Dans une PME, les usages qui rapportent le plus vite sont toujours les mêmes : la rédaction d’e-mails et de propositions commerciales, les comptes-rendus de réunion générés automatiquement, la recherche d’informations et la veille, la qualification de prospects par scoring automatisé et la génération de rapports internes.",
      "Ce sont des usages transversaux : ils concernent le commercial comme la comptabilité, les RH comme la direction. Une PME n’a donc pas besoin de lancer un chantier data pour en profiter — un assistant bien configuré sur les bons cas suffit à démarrer.",
      "Les automatisations plus lourdes, quand elles se justifient, passent ensuite en implémentation.",
    ],
    points: [
      "Rédaction d’e-mails et de propositions commerciales",
      "Comptes-rendus de réunion générés automatiquement",
      "Recherche d’informations et veille",
      "Qualification de prospects et rapports internes automatisés",
    ],
    chiffres: [
      {
        valeur: "5",
        legende: "usages à gain rapide",
      },
    ],
    etapes: [],
    nuances: [
      {
        titre: "Pas besoin d’un chantier data",
        detail:
          "Ces gains s’obtiennent avec des assistants du marché correctement configurés sur vos cas. Le chantier data, s’il se justifie, vient bien plus tard.",
      },
      {
        titre: "Ce n’est pas réservé aux profils techniques",
        detail:
          "Les formations sont conçues pour des équipes non techniques : aucune installation n’est requise, ni sur place ni à distance (Zoom s’ouvre dans le navigateur), et les exemples sont pris dans vos métiers réels.",
      },
      {
        titre: "L’outil seul ne suffit pas",
        detail:
          "Une licence d'assistant ne produit aucun gain s’il n’est pas pris en main sur des dossiers concrets. C’est ce que fait la journée de formation ou de coaching.",
      },
    ],
    liees: ["heures-semaine-pme", "tpe-ia", "automatiser-taches-ia"],
  },
  {
    id: "chatgpt-vs-claude",
    cat: "general",
    q: "Quelle est la différence entre ChatGPT et Claude\u00a0?",
    reponse: [
      "Ce sont deux assistants conversationnels concurrents, très proches dans l’usage quotidien, qui se distinguent surtout par leur tempérament. ChatGPT, édité par OpenAI, est le plus répandu et le plus riche en fonctions annexes : génération d’images, exécution de code, écosystème d’extensions. Claude, édité par Anthropic, est réputé pour l’analyse de documents longs, la finesse rédactionnelle et une approche prudente sur les sujets sensibles.",
      "Dans les faits, un dirigeant qui teste les deux sur ses propres tâches constatera des écarts bien moins spectaculaires que ne le laissent croire les comparatifs en ligne. Les deux rédigent, résument, traduisent et raisonnent correctement. Ce qui fait vraiment la différence en entreprise, c’est le paramétrage de la confidentialité, l’intégration à vos outils existants et la qualité de vos consignes — pas la marque inscrite sur l’onglet.",
      "Axion-IA.com est indépendant des éditeurs. Sur une journée de coaching IA de 7 à 8 heures, en tête-à-tête, on prend en main les 3 assistants les plus utilisés en entreprise — ChatGPT, Claude et Gemini — sur vos vrais dossiers. Vous tranchez ensuite en connaissance de cause.",
    ],
    points: [
      "Deux assistants concurrents, très proches dans l’usage courant",
      "ChatGPT : le plus répandu, l’écosystème de fonctions le plus large",
      "Claude : documents longs, rédaction, prudence sur les sujets sensibles",
      "En entreprise, confidentialité et intégration pèsent plus que la marque",
      "Le seul test valable : vos propres dossiers, avec les deux outils",
    ],
    chiffres: [
      {
        valeur: "3",
        legende: "assistants pris en main",
      },
      {
        valeur: "7-8 h",
        legende: "en tête-à-tête",
      },
      {
        valeur: "1",
        legende: "seule personne accompagnée",
      },
    ],
    etapes: [],
    nuances: [
      {
        titre: "Ce n’est pas un match à trancher pour dix ans",
        detail:
          "Les deux éditeurs se dépassent tour à tour, à quelques mois d’intervalle. Savoir changer d’outil compte davantage que choisir le bon une fois pour toutes.",
      },
      {
        titre: "Le meilleur modèle ne rattrape pas une mauvaise consigne",
        detail:
          "L’écart de résultat entre deux utilisateurs du même assistant est presque toujours plus grand que l’écart entre deux assistants concurrents.",
      },
    ],
    liees: ["chatgpt-copilot-gemini-choisir", "ia-gratuite-vs-payante", "outils-ia"],
  },
  {
    id: "audit-ia-definition",
    cat: "audit",
    q: "Qu’est-ce qu’un audit IA d’entreprise\u00a0?",
    reponse: [
      "Un audit IA d’entreprise est un diagnostic qui cartographie vos processus existants, identifie les opportunités d’automatisation ou d’assistance par l’IA, les scores sur deux axes — ROI estimé et complexité technique —, chiffre chacune en effort, coût et délai, puis livre un plan d’implémentation priorisé.",
      "Il existe quatre niveaux, calibrés sur la taille et le périmètre.",
      "Le livrable est toujours un document écrit — de 8 à 15 pages pour l’audit sur place, jusqu’à 60 à 80 pages pour l’audit multi-sites — accompagné d’une restitution orale. Chaque recommandation est cadrée RGPD (où sont les données, qui y accède, sur quelle base juridique) et vérifiée au regard de l’AI Act 2026.",
    ],
    points: [
      "Cartographie des processus, puis scoring ROI et complexité de chaque opportunité",
      "Quatre niveaux : sur place (TPE), Ciblé, Stratégique PME, Stratégique multi-sites",
      "Livrable écrit de 8-15 à 60-80 pages selon le niveau, plus une restitution",
      "Chaque recommandation cadrée RGPD et vérifiée au regard de l’AI Act 2026",
    ],
    chiffres: [
      {
        valeur: "8-15",
        legende: "opportunités IA identifiées",
      },
      {
        valeur: "4",
        legende: "niveaux d’audit",
      },
    ],
    etapes: [
      {
        titre: "Cadrage du périmètre",
        detail:
          "Un échange, en visio ou par téléphone, gratuit, fixe le niveau et le périmètre : une TPE entière, un département, plusieurs services ou un groupe multi-BU.",
      },
      {
        titre: "Cartographie des processus",
        detail:
          "Entretiens terrain et collecte documentaire : quels chronophages, quelle volumétrie, quels outils en place, quelles frictions réelles.",
      },
      {
        titre: "Scoring et chiffrage",
        detail:
          "Chaque opportunité IA reçoit un score ROI et complexité, puis un chiffrage en effort, coût et délai d’implémentation.",
      },
      {
        titre: "Plan priorisé et restitution",
        detail:
          "Rapport écrit et atelier de restitution : ce qu’il faut lancer en premier, ce qui peut attendre, ce qu’il vaut mieux abandonner.",
      },
    ],
    nuances: [
      {
        titre: "Ce n’est pas un rapport théorique",
        detail:
          "Chaque opportunité est chiffrée en effort, coût et délai, et cadrée RGPD. Le document sert à arbitrer un investissement, pas à documenter un état de l’art.",
      },
      {
        titre: "Ce n’est pas un état des lieux d’un poste",
        detail:
          "L’audit porte sur des processus et des services. Pour faire monter une personne sur ses propres outils, sur son poste réel, c’est le coaching IA.",
      },
    ],
    liees: ["livrables-audit-ia", "duree-audit-ia", "cout-audit-ia-entreprise"],
  },
  {
    id: "equipes-operationnelles",
    cat: "interventions",
    q: "Quand les équipes sont-elles opérationnelles après une formation IA\u00a0?",
    reponse: [
      "Dès le lendemain. Les formations Axion-IA.com sont construites pour cela : chaque notion fait l’objet d’une démonstration courte, suivie d’une pratique immédiate sur les tâches réelles apportées par les participants. Personne ne repart avec des notes à retranscrire — on repart avec ce qu’on a produit en séance.",
      "À l’issue d’une journée, chacun dispose de consignes construits sur ses propres cas, de trames réutilisables et d’une liste de 5 premières actions à mener dans son poste. L’acquisition est vérifiée pendant la session par les exercices, puis en fin de parcours par une grille d’évaluation individuelle, renseignée et commentée en salle ; une attestation individuelle mentionnant les compétences acquises est remise à l’issue du parcours.",
      "La vitesse d’installation dépend ensuite du format retenu. Une demi-journée de 4 heures lève les blocages et pose les premiers usages ; une journée de 7 heures installe une pratique commune ; les formats de 2 journées vont jusqu’à la construction d’automatisations. Les formations de 2 jours sont scindables en deux journées espacées, ce qui laisse le temps de pratiquer entre les deux.",
    ],
    points: [
      "Opérationnel dès le lendemain : la pratique se fait en séance, sur vos vraies tâches",
      "Chacun repart avec ses consignes, des trames réutilisables et 5 premières actions",
      "Grille d’évaluation individuelle, renseignée et commentée en salle",
      "Attestation individuelle mentionnant les compétences acquises",
      "Les formations de 2 jours sont scindables en deux journées espacées",
    ],
    chiffres: [
      {
        valeur: "J+1",
        legende: "premiers usages en autonomie",
      },
      {
        valeur: "5",
        legende: "premières actions listées",
      },
      {
        valeur: "1",
        legende: "grille d’évaluation individuelle, commentée en salle",
      },
    ],
    etapes: [
      {
        titre: "Démonstration courte",
        detail:
          "Le formateur montre la notion en direct, sur un cas transversal, avant toute théorie. Rien à recopier : la salle regarde faire, puis fait.",
      },
      {
        titre: "Pratique immédiate",
        detail:
          "Chacun applique la notion à une tâche réelle de son poste, apportée le matin même. Exercices différenciés par profil et travail en binômes.",
      },
      {
        titre: "Vérification avant diffusion",
        detail:
          "On relit la production avec une grille et on repère ce qui est faux ou invérifiable. C’est ce réflexe qui rend l’autonomie utilisable dès le lendemain.",
      },
      {
        titre: "Ce que je fais lundi",
        detail:
          "Chacun écrit ses 5 premières actions et conserve ses consignes. Grille d’évaluation individuelle commentée en salle, puis attestation individuelle des compétences acquises.",
      },
    ],
    nuances: [
      {
        titre: "Ce n’est pas une montée en compétence théorique",
        detail:
          "L’objectif est explicitement l’inverse des slides oubliés : ce qui n’a pas été pratiqué en séance sur un cas réel n’est pas considéré comme acquis.",
      },
      {
        titre: "Opérationnel ne veut pas dire expert",
        detail:
          "Au bout d’une journée, on maîtrise quelques usages solides et les réflexes de vérification — pas l’ensemble du paysage IA. C’est ce qui rend le résultat tenable.",
      },
    ],
    liees: ["formation-ia-entreprise", "former-equipes-ia", "formation-ia-difference"],
  },
  {
    id: "secteurs-ia",
    cat: "general",
    q: "Quels secteurs sont concernés par l’IA générative\u00a0?",
    reponse: [
      "Tous les secteurs économiques, parce que l’IA générative agit sur des tâches — écrire, chercher, résumer, classer, analyser — qui existent dans n’importe quelle activité. Ce qui change d’un secteur à l’autre, ce sont les cas d’usage prioritaires et les contraintes de confidentialité.",
      "Dix secteurs disposent d’une page dédiée sur le site : comptabilité et finance, BTP et immobilier, restauration et hôtellerie, santé et médecine, juridique, commerce et retail, industrie et logistique, artisanat et services, RH et recrutement, collectivités et secteur public. Huit formations sectorielles complètent le catalogue, avec des cas d’usage propres au métier.",
      "Les cinq prestations Axion-IA.com sont disponibles quel que soit votre secteur. Pour les activités qui manipulent des données sensibles — santé, juridique, finance —, les modèles open-source peuvent être déployés dans votre propre infrastructure ou sur une infrastructure dédiée hébergée dans l’Union européenne.",
    ],
    points: [
      "L’IA générative agit sur des tâches présentes dans tous les secteurs",
      "10 secteurs disposent d’une page dédiée sur le site",
      "8 formations sectorielles au catalogue, avec cas d’usage métier",
      "Les cinq prestations sont disponibles quel que soit le secteur",
      "Données sensibles : déploiement possible en local ou sur infrastructure UE dédiée",
    ],
    chiffres: [
      {
        valeur: "10",
        legende: "secteurs avec page dédiée",
      },
      {
        valeur: "8",
        legende: "formations sectorielles",
      },
      {
        valeur: "5",
        legende: "prestations, tous secteurs",
      },
    ],
    etapes: [],
    nuances: [
      {
        titre: "Ce n’est pas réservé à la tech",
        detail:
          "Les pages secteur couvrent aussi bien l’artisanat, le BTP ou la restauration que le juridique et la finance. Le critère n’est pas la maturité technique de l’entreprise, mais le volume de tâches répétitives à traiter.",
      },
      {
        titre: "Un secteur n’est pas un cas d’usage",
        detail:
          "Deux entreprises du même secteur n’ont pas les mêmes priorités. Les cas travaillés sont toujours les vôtres, pris dans vos dossiers réels.",
      },
      {
        titre: "Les secteurs régulés demandent un cadrage en plus",
        detail:
          "Santé, juridique ou finance imposent des exigences de confidentialité fortes. Elles se traitent par le choix du modèle et du mode d’hébergement, à cadrer dès le devis.",
      },
    ],
    liees: ["pme-ia", "formation-ia-entreprise"],
  },
  {
    id: "choisir-cabinet-ia",
    cat: "audit",
    q: "Comment choisir son accompagnement en IA\u00a0?",
    reponse: [
      "Quatre critères suffisent à trancher. Premièrement, le cabinet intervient-il sur site, avec vos données réelles et vos vrais dossiers, ou se contente-t-il de slides ? Deuxièmement, livre-t-il un ROI chiffré et mesurable, ou des promesses qualitatives ? Troisièmement, maîtrise-t-il plusieurs modèles — ChatGPT, Claude, Gemini, et des modèles ouverts comme Llama ou Mistral déployables chez vous — ou n’est-il que le revendeur d’un seul outil ? Quatrièmement, livre-t-il une solution documentée, que vos équipes peuvent exploiter seules ?",
      "Axion-IA.com répond positivement aux quatre. Deux vérifications supplémentaires font la différence à l’usage. Demandez enfin ce qui reste chez vous à la fin — le rapport, les consignes testés et les méthodes doivent vous appartenir.",
    ],
    points: [
      "Sur site avec vos données réelles, pas une démonstration générique",
      "Un ROI chiffré et mesurable, pas des promesses qualitatives",
      "Plusieurs modèles maîtrisés — pas le revendeur d’un seul outil",
      "Une solution documentée, exploitable en autonomie par vos équipes",
    ],
    chiffres: [
      {
        valeur: "4",
        legende: "critères de sélection",
      },
    ],
    etapes: [],
    nuances: [
      {
        titre: "Un revendeur d’outil n’est pas un accompagnement",
        detail:
          "Beaucoup d’acteurs sont adossés à une seule plateforme et recommandent ce qu’ils vendent. La bonne question : quels modèles avez-vous écartés pour mon cas, et pourquoi ?",
      },
      {
        titre: "Un devis n’est pas un diagnostic",
        detail:
          "Le chiffrage d’une implémentation n’a de sens qu’après cartographie des processus. Un budget annoncé avant tout diagnostic mérite une explication.",
      },
    ],
    liees: ["deroule-mission-axion", "tarifs-publics-transparents", "audit-ia-definition"],
  },
  {
    id: "ia-on-premise",
    cat: "implementation",
    q: "L’IA sans envoyer ses données dans le cloud, est-ce possible\u00a0?",
    reponse: [
      "Oui. Trois niveaux de confinement existent, et le bon dépend de la sensibilité de vos données. Par défaut, tout est hébergé dans l’Union européenne (Hetzner, Francfort), sous RGPD, sans transfert hors UE non encadré contractuellement.",
      "Pour les sujets plus sensibles — données de santé, dossiers clients confidentiels, R&D, RH — on passe sur une infrastructure dédiée, ou carrément sur du on-premise : des modèles open-source comme Llama ou Mistral tournent alors dans votre propre infrastructure, et aucune donnée ne sort de chez vous. La contrepartie est réelle : il faut du matériel, et les modèles ouverts restent en retrait des meilleurs modèles propriétaires sur certaines tâches.",
      "C’est pourquoi on ne tranche pas à l’aveugle. L’architecture est choisie en fonction de vos données, pas d’une posture, et les choix techniques sont justifiés par écrit dans le devis avant toute signature. Un accord de confidentialité est signé avant l’intervention, et les échantillons utilisés pour les démonstrations sont systématiquement anonymisés.",
    ],
    points: [
      "Hébergement dans l’UE par défaut (Hetzner, Francfort), conforme RGPD",
      "Infrastructure dédiée ou déploiement on-premise pour les données sensibles",
      "Modèles open-source Llama et Mistral hébergés dans votre propre infrastructure",
      "Choix techniques justifiés par écrit dans le devis, avant signature",
      "Accord de confidentialité signé avant l’intervention, échantillons anonymisés",
    ],
    chiffres: [
      {
        valeur: "3",
        legende: "niveaux de confinement",
      },
      {
        valeur: "UE",
        legende: "hébergement par défaut",
      },
      {
        valeur: "2",
        legende: "modèles ouverts déployables chez vous",
      },
      {
        valeur: "0",
        legende: "transfert hors UE non encadré",
      },
    ],
    etapes: [],
    nuances: [
      {
        titre: "On-premise et hébergement UE ne sont pas la même chose",
        detail:
          "L’hébergement dans l’Union européenne est le réglage par défaut ; l’on-premise va plus loin, avec les modèles installés sur vos propres serveurs. Les deux répondent au RGPD, mais pas au même niveau d’exigence.",
      },
      {
        titre: "Ce n’est pas sans contrepartie technique",
        detail:
          "Les modèles ouverts hébergés chez vous demandent du matériel et restent en retrait des meilleurs modèles propriétaires sur certaines tâches. On mesure l’écart sur vos cas réels avant de trancher.",
      },
      {
        titre: "Ce n’est pas une question de taille",
        detail:
          "Le critère n’est pas votre taille mais la sensibilité de vos données. Un cabinet de quelques personnes qui manipule des dossiers médicaux ou juridiques est concerné avant une PME industrielle.",
      },
    ],
    liees: ["securite-donnees-ia", "ia-souveraine-europe", "confidentialite-projet-ia"],
  },
  {
    id: "ia-vs-automatisation",
    cat: "general",
    q: "Quelle différence entre l’IA et un logiciel qui suit des règles fixes\u202f?",
    reponse: [
      "La différence tient en un mot : l’automatisation traditionnelle applique des règles, l’IA générative interprète. Un script ou un robot RPA exécute une suite d’instructions écrites à l’avance ; si le cas ne rentre pas dans la règle, il s’arrête ou se trompe. Un modèle d’IA générative comprend une consigne en langage naturel, s’accommode des variations et produit du texte, une synthèse ou une analyse.",
      "Les deux n’ont donc pas le même terrain. Pour un flux structuré, régulier et sans ambiguïté — recopier des lignes d’un fichier vers un logiciel, déclencher une relance à date fixe — l’automatisation classique reste plus rapide, moins coûteuse et parfaitement prévisible. Dès qu’il faut lire un document mal formaté, trier des demandes clients rédigées à la main ou écrire une réponse, c’est l’IA qui prend le relais.",
      "En pratique, les chaînes qui tiennent dans la durée combinent les deux : des règles pour le squelette du processus, un modèle d’IA aux endroits précis où il faut comprendre. Axion-IA.com choisit la brique adaptée à chaque étape plutôt que de tout confier à l’IA parce que c’est le mot du moment.",
    ],
    points: [
      "L’automatisation applique des règles ; l’IA interprète une consigne",
      "RPA et scripts : rapides, prévisibles, imbattables sur les flux structurés",
      "IA : documents mal formatés, langage libre, rédaction, analyse",
      "Une règle qui sort de son cadre s’arrête ; l’IA, elle, s’adapte",
      "Les chaînes efficaces combinent les deux, étape par étape",
    ],
    chiffres: [],
    etapes: [],
    nuances: [
      {
        titre: "L’IA ne remplace pas l’automatisation",
        detail:
          "Confier à un modèle une tâche que trois lignes de code exécutent parfaitement, c’est payer plus cher pour un résultat moins prévisible.",
      },
      {
        titre: "Ce n’est pas une question de modernité",
        detail:
          "Le RPA n’est pas dépassé. Il reste le bon outil chaque fois que le processus est stable, répétitif et sans exception à gérer.",
      },
      {
        titre: "L’IA n’est pas déterministe",
        detail:
          "Deux exécutions d’une même consigne peuvent donner deux formulations différentes. Sur un flux comptable, c’est un défaut ; sur une rédaction commerciale, c’est une qualité.",
      },
    ],
    liees: ["automatiser-taches-ia", "automatisation-ia-workflow-metier", "no-code-position"],
  },
  {
    id: "presentiel-distance",
    cat: "interventions",
    q: "Axion-IA.com intervient-il à distance ou sur site\u00a0?",
    reponse: [
      "Les deux, au choix, et avec le même programme. Le format par défaut est le présentiel en intra, dans vos locaux : c’est celui qui permet de travailler directement sur vos outils, vos documents et vos données, et de capter les vraies questions au moment où elles se posent. Le distanciel est possible sur l’ensemble du catalogue, avec le même contenu et le même niveau d’interactivité.",
      "Il s’impose surtout quand l’équipe est répartie sur plusieurs sites, quand les déplacements pèseraient plus lourd que la session elle-même. Un format hybride est également possible (sur place et à distance).",
      "Le matériel, lui, dépend du format. Sur place, un smartphone ou un ordinateur et une connexion internet suffisent ; un ordinateur pour IA pour l’IT et IA pour l’automatisation, recommandé pour les exercices sur tableur (finance, achats, commerce, équipes). À distance, il faut un ordinateur avec caméra et micro et une connexion internet : un smartphone ne permet pas de suivre la visioconférence et de pratiquer en même temps. La visioconférence se fait sur Zoom, depuis le navigateur, sans rien installer ; on la teste avant la session. Pendant la session, le formateur répond dans la conversation de la visioconférence ; en dehors, contact@axion-ia.com répond sous 1 jour ouvré. Dans les deux formats, les accès aux outils sont préparés avec vous en amont si besoin.",
    ],
    points: [
      "Présentiel en intra par défaut, distanciel possible sur tout le catalogue",
      "Même programme, même durée, même niveau d’interactivité dans les deux cas",
      "Le distanciel convient aux équipes multi-sites",
      "À distance, un ordinateur avec caméra et micro est nécessaire",
      "Format hybride possible : sur place et à distance",
    ],
    chiffres: [
      {
        valeur: "2",
        legende: "formats : sur site ou à distance",
      },
      {
        valeur: "2-15",
        legende: "participants par groupe",
      },
    ],
    etapes: [],
    nuances: [
      {
        titre: "Le distanciel n’est pas un webinaire",
        detail:
          "Le groupe reste restreint, chacun pratique sur son poste et le formateur passe d’un participant à l’autre. Ce n’est pas une diffusion que l’on suit en spectateur.",
      },
      {
        titre: "Le format ne fait pas varier le prix",
        detail:
          "Le tarif dépend de la formation choisie et de sa durée, pas du lieu ni du nombre de participants : il est fixé par groupe de 2 à 15 personnes.",
      },
    ],
    liees: ["geo-distance-international", "geo-france", "formation-ia-entreprise"],
  },
  {
    id: "heures-semaine-pme",
    cat: "general",
    q: "Combien d’heures par semaine l’IA libère-t-elle de la TPE à la PME\u00a0?",
    reponse: [
      "Cela dépend du poste : on ne peut pas l’annoncer sans regarder votre entreprise.",
      "Plus un poste comporte d’écrit et de recherche d’informations, plus il y a de temps à récupérer.",
      "Ce gain n’est pas automatique : il vient de la prise en main sur des cas réels, pas de la licence d’un outil. C’est la raison pour laquelle les journées se déroulent sur vos propres dossiers.",
    ],
    points: [
      "Le gain dépend du poste, pas d’une moyenne",
      "Il est chiffré en heures et en euros dans le rapport de la Journée IA",
      "L’écart s’explique par le poste : plus d’écrit, plus de gain",
      "Commercial, RH, comptabilité, direction : les gains ne portent pas sur les mêmes tâches",
      "Le gain vient de la prise en main sur des cas réels, pas de l’outil seul",
    ],
    chiffres: [],
    etapes: [],
    nuances: [
      {
        titre: "Chaque entreprise est différente",
        detail:
          "Le gain réel dépend du poste, des outils déjà en place et de l’usage effectif après la journée.",
      },
      {
        titre: "Le temps libéré n’est pas du temps supprimé",
        detail:
          "Ces heures se reportent sur des missions à plus forte valeur ajoutée. C’est un levier de productivité, pas une mesure d’effectif.",
      },
      {
        titre: "Toutes les tâches ne comptent pas pareil",
        detail:
          "Le gain se concentre sur l’écrit, la recherche et la synthèse. Une journée passée en clientèle ou en atelier bouge peu.",
      },
    ],
    liees: ["pme-ia", "roi-mesurer", "ia-remplace-salaries"],
  },
  {
    id: "tpe-ia",
    cat: "implementation",
    q: "La mise en place de l’IA est-elle adaptée aux TPE, PME, associations et collectivités\u202f?",
    reponse: [
      "Oui, et c’est souvent plus simple dans une structure à plusieurs niveaux de validation : moins de couches de validation, un dirigeant qui décide vite, des processus qu’on tient encore en tête. Le seul vrai prérequis, c’est d’avoir une tâche répétitive ou un agacement quotidien à traiter.",
      "Trois formats servent de porte d’entrée. La formation collective, sur une journée sur site, fait monter l’équipe en compétence sur ses propres cas. L’audit sur place cartographie l’entreprise en une journée et priorise ce qui rapporte le plus vite. Le Pilote IA, lui, teste l’IA sur un seul processus ciblé et prouve la valeur avant tout déploiement large.",
      "Aucune compétence technique n’est requise pour démarrer, et il n’y a ni équipe data ni culture IA préalable à constituer : on part de vos outils actuels et de vos vraies tâches.",
    ],
    points: [
      "Trois portes d’entrée : formation collective, audit sur place, Pilote IA",
      "Le Pilote IA teste un seul processus avant tout déploiement large",
      "Aucune compétence technique ni équipe data requise pour démarrer",
      "L’audit sur place cartographie l’entreprise en une journée",
    ],
    chiffres: [
      {
        valeur: "3",
        legende: "formats d’entrée",
      },
      {
        valeur: "1",
        legende: "processus ciblé au pilote",
      },
    ],
    etapes: [],
    nuances: [
      {
        titre: "Ce n’est pas réservé aux entreprises structurées",
        detail:
          "On couvre l’artisan qui veut fluidifier ses devis et son suivi client comme l'organisation à plusieurs sites. Le critère n’est pas la taille, mais l’existence d’une tâche répétitive à absorber.",
      },
      {
        titre: "Un pilote n’est pas un déploiement",
        detail:
          "Le Pilote IA porte sur un processus ciblé, pour prouver la valeur vite et à moindre risque. L’extension aux autres processus se décide après, au vu des résultats mesurés.",
      },
    ],
    liees: ["audit-ia-tpe-pme", "comment-commencer", "budget-demarrer-ia"],
  },
  {
    id: "confidentialite-projet-ia",
    cat: "process",
    q: "Comment protéger la confidentialité des données lors d’un projet IA\u00a0?",
    reponse: [
      "Par un cadre posé avant la première ligne de code, pas après. Un engagement de confidentialité contractuel précède toute intervention : il couvre les informations non publiques échangées et vaut pendant toute la mission et les trois ans qui suivent.",
      "En pratique, trois règles tiennent l’essentiel. Les démonstrations se font sur des échantillons anonymisés, jamais sur des dossiers nominatifs. Vos données ne quittent pas votre infrastructure sans accord explicite. Et l’hébergement des solutions déployées est européen par défaut (Hetzner, Francfort), avec la possibilité d’une stack open-source auto-hébergée chez vous quand la sensibilité l’exige.",
      "Quand Axion-IA.com traite des données personnelles pour votre compte, un accord de sous-traitance conforme à l’article 28 du RGPD encadre l’objet, la durée, les mesures de sécurité et le sort des données. En fin de mission, vos données et configurations vous sont restituées dans un format exploitable, et les copies de travail sont supprimées.",
    ],
    points: [
      "Engagement de confidentialité signé avant l’intervention, valable 3 ans après",
      "Démonstrations sur échantillons anonymisés, jamais sur dossiers nominatifs",
      "Aucune sortie de données hors de votre infrastructure sans accord explicite",
      "Accord de sous-traitance RGPD dès qu’il y a des données personnelles",
      "Restitution en format exploitable et suppression des copies de travail",
    ],
    chiffres: [
      {
        valeur: "3 ans",
        legende: "de confidentialité après la mission",
      },
      {
        valeur: "art. 28",
        legende: "le cadre RGPD de sous-traitance",
      },
      {
        valeur: "UE",
        legende: "hébergement par défaut",
      },
    ],
    etapes: [
      {
        titre: "Cadrer avant de commencer",
        detail:
          "L’engagement de confidentialité est signé avant l’intervention, et le périmètre des données accessibles est écrit noir sur blanc plutôt que supposé.",
      },
      {
        titre: "Travailler sur des échantillons anonymisés",
        detail:
          "Les démonstrations et les tests portent sur des données anonymisées. Les dossiers nominatifs restent chez vous, dans vos outils.",
      },
      {
        titre: "Arbitrer l’hébergement au cadrage technique",
        detail:
          "Service hébergé en Union européenne ou stack open-source installée chez vous : le choix se fait selon la sensibilité réelle du cas, avant le développement.",
      },
      {
        titre: "Restituer puis supprimer",
        detail:
          "En fin de prestation, vos données et configurations sont restituées dans un format exploitable et les copies de travail sont supprimées, sous réserve des obligations légales de conservation.",
      },
    ],
    nuances: [
      {
        titre: "Ce n’est pas un simple paragraphe de devis",
        detail:
          "L’engagement de confidentialité est contractuel, et il se double d’un accord de sous-traitance dès que des données personnelles sont traitées pour votre compte.",
      },
      {
        titre: "Anonymiser n’est pas appauvrir",
        detail:
          "Les démonstrations portent sur vos vrais formats de documents : seules les données identifiantes sont retirées, le cas d’usage reste réaliste.",
      },
    ],
    liees: ["securite-donnees-ia", "rgpd-ia", "ia-souveraine-europe"],
  },
  {
    id: "accompagnement-post-implementation",
    cat: "implementation",
    q: "Que se passe-t-il après la mise en place de l’IA\u202f?",
    reponse: [
      "Une fois la mise en place livrée, le code, les workflows et la documentation sont à vous. La livraison a lieu à la mise en production.",
      "Rien n’est imposé ensuite. Le code, les workflows et la documentation vous sont livrés, tout continue de tourner sans nous. Un contrat de maintenance optionnel existe sur devis, pour ceux qui le souhaitent. Un besoin nouveau est chiffré comme une mission complémentaire — pas absorbé dans un contrat flou.",
    ],
    points: [
      "Livraison à la mise en production : le code et la documentation sont à vous",
      "Maintenance mensuelle facultative, sur devis",
      "Contrat de maintenance optionnel, sur devis",
    ],
    chiffres: [
      {
        valeur: "0",
        legende: "contrat récurrent obligatoire",
      },
    ],
    etapes: [],
    nuances: [
      {
        titre: "Ce n’est pas un contrat récurrent déguisé",
        detail:
          "Le contrat de maintenance est optionnel et se souscrit sur devis. Si vous ne le prenez pas, rien ne s’arrête : la solution vous appartient et continue de fonctionner.",
      },
      {
        titre: "Ce n’est pas de la maintenance d’infrastructure",
        detail:
          "Le forfait couvre les corrections, les montées de version et les optimisations de ce qui a été livré. L’hébergement et les licences des modèles restent à votre nom.",
      },
      {
        titre: "Une évolution n’est pas une correction",
        detail:
          "Une nouvelle automatisation ou un périmètre élargi fait l’objet d’un devis complémentaire, en forfait fixe comme le projet initial. Vous savez ce que vous payez avant de lancer.",
      },
    ],
    liees: [
      "delai-implementation",
      "implementation-ia-sur-mesure",
      "integration-ia-entreprise-concrete",
    ],
  },
  {
    id: "cout-projet-ia-pme",
    cat: "pricing",
    q: "Combien coûte un projet IA de la TPE à la PME\u00a0?",
    reponse: [
      "Une journée de coaching IA, avec un collaborateur ou avec le dirigeant ; une journée collective en intra, pour un groupe de 2 à 15 participants — un prix par groupe, jamais par personne ; un audit IA d’une journée sur site, calibré pour une PME, ou les niveaux ciblé et stratégique : le montant dépend de l’effectif, du périmètre et du format. Seule la Journée IA a un prix fixe : {journee-ia}.",
      "L’implémentation se chiffre au périmètre. Le pilote se concentre sur un seul cas d’usage prioritaire ; les déploiements multi-cas en PME passent par un devis détaillé, parce que le nombre d’intégrations et de connexions à vos outils change tout. Une PME démarre presque toujours par une seule journée, pas par un programme.",
    ],
    points: [
      "Cinq prestations, chacune chiffrée sur devis ; la Journée IA à prix fixe",
      "Formats collectifs facturés par groupe de 2 à 15 participants, jamais par personne",
      "Coaching IA et audit sur site : le ticket d’entrée d’une PME",
      "Implémentation chiffrée au périmètre, après cadrage écrit",
    ],
    chiffres: [
      {
        valeur: "5",
        legende: "prestations au catalogue",
      },
      {
        valeur: "2-15",
        legende: "participants par groupe",
      },
    ],
    etapes: [],
    nuances: [
      {
        titre: "Ce n’est pas un prix par personne",
        detail:
          "Les journées collectives se facturent au groupe : le coût par participant baisse mécaniquement quand l’effectif monte, dans la limite du format retenu.",
      },
      {
        titre: "« Sur devis » n’est pas un prix caché",
        detail:
          "Les formats dont le périmètre varie vraiment — déploiement multi-cas, plateforme sur mesure — sont chiffrés après cadrage plutôt qu’annoncés derrière une fourchette qui ne voudrait rien dire.",
      },
      {
        titre: "Le coût du projet n’est pas seulement le devis",
        detail:
          "Comptez aussi le temps de vos équipes, les licences des outils IA retenus et, éventuellement, une maintenance optionnelle. Tout cela s’anticipe au cadrage.",
      },
    ],
    liees: ["tarifs-publics-transparents", "budget-demarrer-ia", "cout-audit-ia-entreprise"],
  },
  {
    id: "rgpd-ia",
    cat: "process",
    q: "Qu’est-ce que le RGPD implique pour les projets IA\u00a0?",
    reponse: [
      "Le RGPD ne crée pas de régime spécial pour l’IA : il applique aux projets IA les mêmes obligations qu’à tout traitement de données personnelles. Cinq points reviennent systématiquement — une base légale pour chaque traitement, l’information des personnes concernées, le respect de leurs droits (accès, rectification, effacement), des durées de conservation définies, et des mesures de sécurité proportionnées au risque.",
      "Deux réflexes propres à l’IA s’y ajoutent. D’abord, savoir où partent les données : un assistant en ligne est un traitement comme un autre, avec un hébergeur, un sous-traitant et parfois un transfert hors UE à encadrer. Ensuite, ne pas confondre RGPD et AI Act : le second ajoute ses propres obligations, notamment l’information du public sur les contenus générés par IA (article 50).",
      "Axion-IA.com intègre ces exigences dans ses implémentations et conclut, le cas échéant, un accord de sous-traitance au titre de l’article 28. La qualification de vos traitements, elle, relève de votre responsable de traitement et se valide avec votre conseil. La CNIL reste l’autorité de contrôle compétente.",
    ],
    points: [
      "Mêmes obligations que pour tout traitement : pas de régime spécial IA",
      "Base légale, information, droits, durées de conservation, sécurité",
      "Un assistant en ligne est un traitement : hébergeur et transferts à encadrer",
      "RGPD et AI Act sont deux textes distincts, à traiter en parallèle",
      "Accord de sous-traitance RGPD quand Axion-IA.com traite pour votre compte",
    ],
    chiffres: [
      {
        valeur: "5",
        legende: "obligations de base",
      },
      {
        valeur: "art. 28",
        legende: "le contrat de sous-traitance",
      },
      {
        valeur: "art. 50",
        legende: "transparence AI Act",
      },
      {
        valeur: "CNIL",
        legende: "autorité de contrôle",
      },
    ],
    etapes: [],
    nuances: [
      {
        titre: "Le RGPD n’interdit pas l’IA",
        detail:
          "Il encadre la donnée personnelle, pas la technologie. Beaucoup d’usages courants — synthèse de documents internes, rédaction, veille — n’en manipulent quasiment pas.",
      },
      {
        titre: "RGPD et AI Act ne se recouvrent pas",
        detail:
          "L’un protège les personnes sur leurs données, l’autre encadre les systèmes d’IA eux-mêmes. Les deux se traitent en parallèle, pas l’un à la place de l’autre.",
      },
      {
        titre: "Cette page n’est pas un avis juridique",
        detail:
          "Elle décrit un cadre général. La conformité de vos traitements s’apprécie cas par cas, avec votre responsable de traitement et votre conseil.",
      },
    ],
    liees: ["ai-act-2026", "securite-donnees-ia", "confidentialite-projet-ia"],
  },
  {
    id: "formation-ia-difference",
    cat: "interventions",
    q: "Formation IA générale ou intervention Axion-IA.com\u00a0: quelle différence\u00a0?",
    reponse: [
      "La différence tient en un mot : la matière travaillée. Une formation IA générale illustre les outils sur des exemples fabriqués pour la salle. Chez Axion-IA.com, la matière première, ce sont vos propres tâches : les participants arrivent avec de vrais dossiers, de vrais courriers, de vrais comptes rendus, et repartent avec ce qu’ils ont produit dessus.",
      "Trois choix de conception en découlent. Les sessions sont en intra, en groupe de 2 à 15 personnes : pas de session inter-entreprises où l’on n’ose pas sortir ses dossiers. Le catalogue est découpé par métier — RH, marketing, commercial, finance, juridique, achats, relation client, production, IT — et par secteur d’activité, plutôt qu’en un tronc commun unique. Et chaque notion est démontrée en direct puis pratiquée immédiatement, au lieu d’être exposée puis illustrée.",
      "Enfin, on n’apprend pas un outil, on apprend à choisir : les trois assistants les plus utilisés en entreprise — ChatGPT, Claude et Gemini — sont pratiqués côte à côte, et le reste du paysage est situé en panorama pour que chacun sache à quoi sert quoi.",
    ],
    points: [
      "Les exercices portent sur vos vrais dossiers, pas sur des cas fabriqués",
      "Sessions en intra uniquement, en groupe de 2 à 15 personnes",
      "Catalogue découpé par métier et par secteur d’activité, pas un tronc commun unique",
      "Démonstration courte puis pratique immédiate, notion par notion",
      "ChatGPT, Claude et Gemini pratiqués côte à côte — on apprend à choisir",
    ],
    chiffres: [
      {
        valeur: "2-15",
        legende: "participants par groupe",
      },
      {
        valeur: "3",
        legende: "assistants pratiqués",
      },
      {
        valeur: "1",
        legende: "grille d’évaluation individuelle, commentée en salle",
      },
    ],
    etapes: [],
    nuances: [
      {
        titre: "Ce n’est pas une session inter-entreprises",
        detail:
          "Chaque session est montée pour une seule entreprise. C’est ce qui permet de travailler sur des dossiers que personne ne sortirait devant des concurrents.",
      },
      {
        titre: "Ce n’est pas un cours sur un outil",
        detail:
          "On ne fait pas le tour des menus d’un produit. On installe une méthode de formulation et de vérification, qui reste valable quand le modèle change.",
      },
      {
        titre: "Sur mesure ne veut pas dire improvisé",
        detail:
          "Chaque formation a un programme écrit, des objectifs pédagogiques et une évaluation. Ce qui varie, ce sont les cas travaillés, pas la structure de la journée.",
      },
    ],
    liees: ["formation-ia-entreprise", "competences-techniques", "equipes-operationnelles"],
  },
  {
    id: "site-web-augmente-ia",
    cat: "implementation",
    q: "Qu’est-ce qu’un site web IA\u202f?",
    reponse: [
      "C’est un site qui ne se contente plus d’afficher des pages : il comprend, répond et agit. Concrètement, on y greffe des fonctions d’intelligence artificielle — recherche sémantique, chatbot métier ancré sur vos contenus, génération de contenu, recommandation de produits ou de services, analyse du comportement des visiteurs.",
      "La différence avec un chatbot générique tient à l’ancrage. Vos pages, documents et fiches produit sont indexés dans une base vectorielle hébergée dans l’Union européenne ; l’assistant répond à partir de cette base et cite ses sources, 24 h/24. Il ne brode pas sur votre périmètre, parce qu’il n’a rien d’autre à lire que vous.",
      "Dans la grande majorité des cas, aucune refonte n’est nécessaire : les briques se greffent sur l’existant via une API, un widget JavaScript ou un plugin, sans toucher au design ni à la structure — WordPress, Webflow, Shopify, Next.js et la plupart des stacks exposant une API.",
    ],
    points: [
      "Recherche sémantique, chatbot ancré, génération de contenu, recommandation, analyse des visiteurs",
      "L’assistant répond à partir de vos seuls contenus et cite ses sources",
      "Base vectorielle hébergée dans l’UE, conforme RGPD",
      "Greffe sur l’existant via API, widget JavaScript ou plugin, sans refonte",
      "WordPress, Webflow, Shopify, Next.js et toute stack exposant une API",
    ],
    chiffres: [
      {
        valeur: "24 h/24",
        legende: "de disponibilité",
      },
      {
        valeur: "0",
        legende: "refonte nécessaire",
      },
    ],
    etapes: [],
    nuances: [
      {
        titre: "Ce n’est pas une refonte de site",
        detail:
          "Dans la grande majorité des cas, le design et la structure ne bougent pas : on ajoute des briques par-dessus. La question de la refonte ne se pose que si la plateforme n’expose aucune API.",
      },
      {
        titre: "Ce n’est pas un chatbot générique posé sur une page",
        detail:
          "L’assistant est indexé sur vos pages et vos documents, et répond en citant ses sources. Un widget branché sur un modèle générique, lui, se met à inventer dès qu’il sort de ce qu’il connaît.",
      },
    ],
    liees: [
      "creation-site-web-augmente-ia",
      "integration-ia-site-existant",
      "site-internet-intelligent-definition",
    ],
  },
  {
    id: "coaching-1-to-1-dirigeant",
    cat: "un-a-un",
    q: "À quoi sert le coaching IA pour les dirigeants\u202f?",
    reponse: [
      "À prendre de la hauteur sur l’IA sans y passer vos soirées. Le coaching IA dirigeant est une journée de 7 à 8 heures en tête-à-tête avec un intervenant senior, préparée en amont sur votre secteur, sur devis. Elle ne porte pas sur l’entreprise entière mais sur vous — votre temps, vos décisions, votre charge personnelle. On déroule le panorama IA de votre secteur, préparé avant la journée, on hiérarchise 5 à 10 leviers par impact et par urgence, et on regarde ce que cela donne à trois ans.",
      "Les usages travaillés sont ceux de votre quotidien : préparation de réunions, lecture rapide de dossiers, rédaction stratégique, veille sectorielle automatisée.",
    ],
    points: [
      "Une journée de 7 à 8 h en tête-à-tête, préparée en amont sur votre secteur",
      "Le périmètre, c’est vous : votre temps, vos décisions, votre charge",
      "Panorama IA sectoriel puis 5 à 10 leviers hiérarchisés par impact et urgence",
      "Sur site, à distance ou en hybride, partout en France",
    ],
    chiffres: [
      {
        valeur: "7-8 h",
        legende: "en tête-à-tête",
      },
      {
        valeur: "5-10",
        legende: "leviers hiérarchisés",
      },
      {
        valeur: "3 ans",
        legende: "d’horizon travaillé",
      },
    ],
    etapes: [
      {
        titre: "Préparation en amont",
        detail:
          "Votre secteur, vos concurrents, vos contraintes. Le panorama IA est constitué avant la journée pour ne pas la passer à s’informer.",
      },
      {
        titre: "Panorama et mise à niveau",
        detail:
          "Ce qui existe réellement dans votre métier, ce qui marche, ce qui relève encore de la démonstration. Sourcé, sans jargon et sans effet de mode.",
      },
      {
        titre: "Hiérarchisation des leviers",
        detail:
          "5 à 10 leviers classés par impact et par urgence, avec l’effort associé. On travaille aussi vos usages personnels : réunions, dossiers, rédaction, veille.",
      },
    ],
    nuances: [
      {
        titre: "Ce n’est pas un audit d’entreprise",
        detail:
          "La journée porte sur le dirigeant et ses arbitrages. La cartographie chiffrée de toute l’entreprise, avec scoring des opportunités, c’est l’audit IA — une prestation distincte.",
      },
      {
        titre: "Ce n’est pas une séance collective",
        detail:
          "Une seule personne, un seul intervenant. Pour embarquer un comité de direction ou une équipe, ce sont les journées collectives, en groupe de 2 à 15 participants.",
      },
    ],
    liees: [
      "accompagnement-ia-individuel-dirigeant",
      "mentorat-ia-dirigeant",
      "coaching-ia-prise-en-main-outils",
    ],
  },
  {
    id: "tarifs-publics-transparents",
    cat: "pricing",
    q: "Comment sont fixés les tarifs d’Axion-IA.com\u00a0?",
    reponse: [
      "Sur devis, prestation par prestation. Coaching IA, formation collective pour 2 à 15 participants, audit IA, implémentation, plateforme web ou SaaS : le montant dépend de l’effectif, du périmètre et du format, et il est établi après un premier échange. Une seule prestation a un prix fixe affiché : la Journée IA, {journee-ia}.",
      "Tous les montants sont hors taxes, la TVA s’ajoutant sur la facture, et les formats collectifs se lisent par groupe et non par personne. Le montant validé avant démarrage est celui que vous réglez.",
    ],
    points: [
      "Chaque prestation chiffrée sur devis, après un premier échange",
      "Formats collectifs facturés par groupe de 2 à 15 participants",
      "Seule la Journée IA a un prix fixe affiché",
      "Montants hors taxes : la TVA s’ajoute sur la facture",
    ],
    chiffres: [
      {
        valeur: "5",
        legende: "prestations chiffrées sur devis",
      },
      {
        valeur: "2-15",
        legende: "participants par groupe",
      },
    ],
    etapes: [],
    nuances: [
      {
        titre: "Sur devis ne veut pas dire uniforme",
        detail:
          "Le tarif dépend du profil accompagné et du format : une journée de coaching IA avec un collaborateur et une journée avec le dirigeant n’ont ni le même contenu ni le même prix.",
      },
      {
        titre: "Sur devis n’est pas un prix opaque",
        detail:
          "Un devis Axion-IA.com est détaillé et ferme : périmètre écrit, livrables, délais. Il vaut 30 jours et ne bouge pas en cours de mission.",
      },
      {
        titre: "Les montants sont hors taxes",
        detail:
          "Aucun montant de devis n’inclut la TVA. Elle s’ajoute sur la facture selon le régime applicable : à intégrer au budget dès la comparaison des offres.",
      },
    ],
    liees: ["facturation", "cout-projet-ia-pme", "budget-demarrer-ia"],
  },
  {
    id: "aides-subventions-ia",
    cat: "pricing",
    q: "Existe-t-il des aides ou subventions pour un projet IA\u00a0?",
    reponse: [
      "Des dispositifs publics existent, mais aucun n’est automatique et aucun n’est porté par Axion-IA.com. Selon votre taille, votre secteur et votre région, un projet de transformation numérique peut relever d’un programme national ou d’un dispositif régional ; les développements réellement innovants peuvent, eux, entrer dans le champ des crédits d’impôt recherche et innovation. Chacun de ces mécanismes a ses propres critères, révisés régulièrement : l’éligibilité se vérifie auprès de l’organisme qui accorde l’aide, et votre expert-comptable reste le mieux placé pour trancher le volet fiscal.",
      "Ce que nous pouvons faire, c’est vous remettre un dossier propre : un périmètre écrit, un devis détaillé, des livrables datés et un chiffrage des gains attendus — exactement les pièces qu’un financeur réclame. En revanche, aucune prestation n’est vendue comme financée ou subventionnée : le devis est un montant net que vous engagez, et un éventuel financement public se règle ensuite entre vous et l’organisme concerné. Si ce point conditionne votre décision, le plus simple est de l’aborder dès l’échange gratuit, avant même le devis.",
    ],
    points: [
      "Des dispositifs nationaux, régionaux et fiscaux existent — aucun n’est automatique",
      "L’éligibilité dépend de votre taille, de votre secteur et de votre région",
      "Elle se vérifie auprès de l’organisme qui accorde l’aide, pas auprès du prestataire",
      "Axion-IA.com ne porte aucun dispositif et ne conditionne aucun devis à une aide publique",
      "Périmètre écrit, devis détaillé et gains chiffrés : les pièces utiles à un dossier",
    ],
    chiffres: [],
    etapes: [],
    nuances: [
      {
        titre: "Une aide ne change pas le prix",
        detail:
          "Le devis reste un montant net, dû dans les conditions prévues. Une aide éventuelle intervient après coup, entre vous et l’organisme, sans effet rétroactif sur la facture.",
      },
      {
        titre: "Ce n’est pas un conseil fiscal",
        detail:
          "Nous ne sommes ni financeur ni cabinet fiscal. Sur les crédits d’impôt comme sur les dispositifs régionaux, l’analyse revient à votre expert-comptable et à l’organisme instructeur.",
      },
    ],
    liees: ["cout-projet-ia-pme", "facturation", "budget-demarrer-ia"],
  },
  {
    id: "budget-demarrer-ia",
    cat: "pricing",
    q: "Quel budget prévoir pour démarrer l’IA dans mon entreprise\u00a0?",
    reponse: [
      "Le ticket d’entrée est celui d’une journée, pas celui d’un programme. Plusieurs portes existent. La Journée IA, à prix fixe ({journee-ia}), met l’IA au travail avec votre équipe dans vos locaux. La journée de coaching IA, sur le poste réel d’un collaborateur ou avec le dirigeant, allège tout de suite des tâches concrètes. La journée d’audit sur site cartographie l’entreprise et hiérarchise les opportunités avant d’investir. Pour faire monter une équipe entière, la journée collective réunit de 2 à 15 personnes, avec un prix par groupe.",
      "La méthode compte plus que le montant : commencer petit sur un cas à fort impact, mesurer le temps réellement gagné, puis étendre. Un pilote d’implémentation sur un seul cas d’usage vient ensuite, sur devis. Le déploiement multi-cas, lui, se chiffre au périmètre — et seulement une fois la valeur constatée. Prévoyez aussi le budget non financier : une journée bloquée sans réunion parallèle, un échantillon de données anonymisées, et quelqu’un en interne pour porter le sujet après notre départ.",
    ],
    points: [
      "Une journée suffit pour démarrer — coaching IA ou audit sur site",
      "Journée collective facturée au groupe, de 2 à 15 participants",
      "Commencer petit, mesurer le temps gagné, puis étendre",
      "Le pilote d’implémentation ne vient qu’après la preuve de valeur",
      "Prévoir aussi du temps interne et un porteur du sujet",
    ],
    chiffres: [
      {
        valeur: "2-15",
        legende: "participants par groupe",
      },
    ],
    etapes: [
      {
        titre: "Une première journée",
        detail:
          "Coaching IA sur un poste, ou audit sur site pour cartographier l’entreprise. Dans les deux cas, on travaille sur vos vrais dossiers, pas sur un cas d’école.",
      },
      {
        titre: "Un pilote sur un seul cas",
        detail:
          "On industrialise l’usage qui a le mieux tenu, sur un périmètre volontairement étroit. C’est le premier vrai investissement, et il reste réversible.",
      },
      {
        titre: "Étendre si les chiffres suivent",
        detail:
          "Déploiement multi-cas, formation des équipes, intégrations : chiffré au périmètre, à la lumière des gains constatés et pas d’une promesse de départ.",
      },
    ],
    nuances: [
      {
        titre: "Ce n’est pas un budget annuel à voter",
        detail:
          "Chaque prestation est un livrable autonome, sans engagement de durée. Vous pouvez vous arrêter après la première journée si la valeur n’y est pas.",
      },
      {
        titre: "Le budget n’est pas seulement financier",
        detail:
          "Une journée réellement bloquée, des données d’exemple anonymisées et un porteur interne pèsent autant que le devis sur le résultat final.",
      },
      {
        titre: "Démarrer n’est pas déployer",
        detail:
          "La première journée met des usages entre les mains d’une personne ou d’une équipe. Automatiser un processus complet relève de l’implémentation, avec son propre chiffrage.",
      },
    ],
    liees: ["cout-projet-ia-pme", "comment-commencer", "tarifs-publics-transparents"],
  },
  {
    id: "duree-audit-ia",
    cat: "audit",
    q: "Combien de temps dure un audit IA\u00a0?",
    reponse: [
      "Les niveaux supérieurs sont des missions.",
      "Les entretiens sont planifiés au fil de l’eau, sans gel d’activité.",
    ],
    points: ["Charge interne de 6 à 15 h cumulées selon le niveau, sans gel d’activité"],
    chiffres: [
      {
        valeur: "6-15 h",
        legende: "de charge interne",
      },
    ],
    etapes: [
      {
        titre: "Cadrage et entretiens",
        detail:
          "Cadrage du périmètre puis entretiens terrain : de trois entretiens pour un audit Ciblé à trente pour un audit multi-sites, plus la collecte documentaire.",
      },
      {
        titre: "Cartographie et scoring",
        detail:
          "Cartographie des processus, benchmark des outils, scoring des opportunités IA par ROI estimé et complexité technique.",
      },
      {
        titre: "Plan d’exécution et restitution",
        detail:
          "Remise du plan chiffré et atelier de restitution — en COMEX pour une PME, devant le comité exécutif et le board pour un audit multi-sites.",
      },
    ],
    nuances: [
      {
        titre: "Une journée sur site n’est pas une version au rabais",
        detail:
          "L’audit sur place couvre toute l’activité d’une TPE ou d’une petite entreprise. Ce n’est pas un extrait d’un audit plus long : c’est le format calibré pour une entreprise de 1 à 19 salariés.",
      },
    ],
    liees: ["audit-ia-definition", "livrables-audit-ia", "audit-ia-tpe-pme"],
  },
  {
    id: "livrables-audit-ia",
    cat: "audit",
    q: "Que contient le rapport d’un audit IA\u00a0?",
    reponse: [
      "Le rapport d’audit IA Axion-IA.com contient cinq blocs : la cartographie de vos processus et de leurs points de friction ; une liste priorisée de cas d’usage IA concrets ; pour chacun, une estimation du ROI et du temps gagné ; les outils et l’architecture recommandés, cadrés RGPD et souveraineté ; enfin une feuille de route séquencée. C’est un document fait pour arbitrer, pas un rapport théorique.",
      "Son volume suit le niveau d’audit : 8 à 15 pages pour l’audit sur place d’une TPE, jusqu’à 60 à 80 pages board-ready pour un audit Stratégique multi-sites.",
    ],
    points: [
      "Cartographie des processus et des points de friction",
      "Cas d’usage priorisés, chacun avec ROI et temps gagné estimés",
      "Outils et architecture recommandés, cadrés RGPD et souveraineté",
      "Feuille de route séquencée : de 8-15 à 60-80 pages selon le niveau",
      "Annexes selon le format : consignes testés, quick-wins, roadmap, gouvernance",
    ],
    chiffres: [
      {
        valeur: "5",
        legende: "blocs dans le rapport",
      },
      {
        valeur: "8-15 p.",
        legende: "pour l’audit sur place",
      },
      {
        valeur: "60-80 p.",
        legende: "pour l’audit multi-sites",
      },
      {
        valeur: "3-5",
        legende: "quick-wins priorisés",
      },
    ],
    etapes: [],
    nuances: [
      {
        titre: "Ce n’est pas un catalogue d’outils",
        detail:
          "La liste des outils vient après la cartographie, jamais avant. Une recommandation d’outil sans processus cartographié n’a aucune valeur d’arbitrage.",
      },
      {
        titre: "Ce n’est pas réservé aux techniciens",
        detail:
          "Le rapport est écrit pour être lu par un dirigeant, un COMEX ou un conseil d’administration selon le niveau. Le détail technique reste en annexe.",
      },
      {
        titre: "Ce n’est pas un rapport figé",
        detail:
          "Le plan distingue ce que vos équipes activent seules et ce qui demande un chantier dédié. C’est un document de travail, à reprendre à chaque arbitrage.",
      },
    ],
    liees: ["audit-ia-definition", "duree-audit-ia", "audit-maturite-ia-entreprise"],
  },
  {
    id: "automatiser-taches-ia",
    cat: "implementation",
    q: "Quelles tâches peut-on confier à l’IA en entreprise\u202f?",
    reponse: [
      "Les tâches répétitives et prévisibles, celles qui prennent du temps sans en créer.",
      "Le catalogue Axion-IA.com les classe par fonction d’entreprise — service client, ventes et prospection, marketing, administratif, ressources humaines, données et pilotage, production, communication interne — parce que le bon point de départ n’est presque jamais « l’IA » en général, mais un irritant précis dans un service précis. Une automatisation utile commence par une tâche que quelqu’un fait tous les jours en soupirant.",
      "L’IA ne remplace pas le métier : elle absorbe le travail répétitif pour libérer du temps sur les tâches à forte valeur ajoutée. Les décisions sensibles, elles, gardent un point de contrôle humain — l’automatisation s’arrête là où le jugement commence.",
    ],
    points: [
      "8 fonctions d’entreprise couvertes, du service client à la production",
      "Point de contrôle humain conservé sur les décisions sensibles",
      "On part d’un irritant précis, pas d’un projet « IA » général",
    ],
    chiffres: [
      {
        valeur: "8",
        legende: "fonctions d’entreprise couvertes",
      },
    ],
    etapes: [],
    nuances: [
      {
        titre: "Ce n’est pas remplacer un poste",
        detail:
          "L’IA prend la part répétitive d’un métier, pas le métier. Les gains se lisent en temps rendu aux tâches à valeur, pas en effectif retiré.",
      },
      {
        titre: "Ce n’est pas tout automatiser d’un coup",
        detail:
          "On commence par un cas précis et mesurable, on prouve le gain, puis on étend. Les grands programmes qui automatisent tout en même temps sont ceux qui n’aboutissent pas.",
      },
      {
        titre: "Ce n’est pas une automatisation sans surveillance",
        detail:
          "Les décisions sensibles gardent un point de contrôle humain. Une réponse client délicate ou une validation financière est préparée par l’IA, jamais envoyée à l’aveugle.",
      },
    ],
    liees: ["ia-vs-automatisation", "automatisation-ia-workflow-metier", "heures-semaine-pme"],
  },
  {
    id: "ia-integration-outils",
    cat: "implementation",
    q: "Comment brancher l’IA sur mon CRM ou sur mes outils\u202f?",
    reponse: [
      "Par leurs API ou par des connecteurs, sans rien remplacer. Vos outils restent vos outils : l’IA vient se brancher dessus. Côté CRM et ERP, on travaille avec Salesforce, HubSpot, Sage, Cegid ou Microsoft Dynamics ; côté quotidien, avec Slack, Teams, Notion, Airtable, Google Workspace et votre messagerie.",
      "Ce que cela donne dépend de l’outil : enrichissement automatique des fiches, scoring des leads, prévisions de ventes, comptes-rendus rédigés à partir des échanges, extraction de données depuis les documents entrants. La greffe s’accompagne toujours d’un peu de plomberie invisible mais décisive — monitoring, gestion des erreurs, respect des limites de taux et suivi des coûts par usage.",
      "L’approche est délibérément progressive : on greffe l’IA là où elle apporte le plus de valeur, on mesure, puis on étend. Aucune refonte du système d’information n’est nécessaire, et vos contraintes de sécurité cadrent les choix techniques dès le départ. C’est ce qui évite les grands chantiers coûteux qui n’aboutissent jamais.",
    ],
    points: [
      "Branchement par API ou connecteurs, sans remplacer vos outils",
      "Salesforce, HubSpot, Sage, Cegid, Microsoft Dynamics, Slack, Teams, Notion, Google Workspace",
      "Enrichissement de fiches, scoring de leads, prévisions, comptes-rendus automatiques",
      "Monitoring, gestion des erreurs, limites de taux et coûts par usage",
      "Approche progressive : on greffe, on mesure, puis on étend",
    ],
    chiffres: [
      {
        valeur: "0",
        legende: "refonte du SI nécessaire",
      },
      {
        valeur: "5",
        legende: "CRM et ERP couverts",
      },
      {
        valeur: "6",
        legende: "outils du quotidien connectés",
      },
    ],
    etapes: [],
    nuances: [
      {
        titre: "Ce n’est pas un changement d’outil",
        detail:
          "Votre CRM, votre ERP et votre messagerie restent en place. L’IA s’y branche par API : personne n’a de nouvelle interface à apprendre.",
      },
      {
        titre: "Ce n’est pas un projet informatique global",
        detail:
          "On ne refond pas le système d’information. On greffe une brique sur un cas précis, on mesure le gain, puis on décide de la suite au vu des résultats.",
      },
      {
        titre: "Un connecteur ne suffit pas",
        detail:
          "Brancher l’API est la partie facile. Le monitoring, la gestion des erreurs, les limites de taux et le suivi des coûts par usage font la différence entre une démonstration et une intégration qui tient en production.",
      },
    ],
    liees: [
      "integration-ia-entreprise-concrete",
      "automatisation-ia-workflow-metier",
      "implementation-ia-sur-mesure",
    ],
  },
  {
    id: "agent-ia-definition",
    cat: "implementation",
    q: "Qu’est-ce qu’un assistant IA qui mène une tâche de bout en bout\u202f?",
    reponse: [
      "Un agent IA est un programme qui ne se contente pas de répondre : il accomplit une tâche de bout en bout. À partir d’un objectif, il consulte vos données, utilise des outils — envoyer un e-mail, mettre à jour une fiche CRM, générer un document —, enchaîne plusieurs étapes et corrige sa trajectoire quand l’une d’elles échoue.",
      "C’est une différence de nature avec un chatbot, qui dialogue et s’arrête là. Le chatbot informe, l’agent fait le travail. Concrètement, cela donne des agents de prospection qui qualifient et enrichissent, des agents de support qui traitent une demande jusqu’à sa résolution, des agents de veille qui surveillent un marché, ou des agents d’opérations branchés sur vos processus internes.",
      "Autonome ne veut pas dire livré à lui-même. Les décisions sensibles — un engagement financier, une réponse client délicate — gardent un point de contrôle humain, et l’agent journalise ce qu’il fait pour que ses actions restent vérifiables. C’est cette combinaison d’autonomie encadrée et de traçabilité qui rend un agent utilisable en production, plutôt qu’impressionnant en démonstration.",
    ],
    points: [
      "Il agit : il utilise vos outils et enchaîne plusieurs étapes vers un objectif",
      "Le chatbot informe, l’agent fait le travail",
      "Cas d’usage : prospection, support, veille concurrentielle, opérations",
      "Point de contrôle humain conservé sur les décisions sensibles",
      "Actions journalisées, donc vérifiables après coup",
    ],
    chiffres: [
      {
        valeur: "4",
        legende: "familles de cas d’usage",
      },
      {
        valeur: "0",
        legende: "décision sensible sans humain",
      },
    ],
    etapes: [],
    nuances: [
      {
        titre: "Ce n’est pas un chatbot un peu meilleur",
        detail:
          "Un chatbot répond dans une conversation. Un agent exécute une tâche dans vos systèmes, en plusieurs étapes, et produit un résultat — pas un message.",
      },
      {
        titre: "Ce n’est pas une automatisation à règles fixes",
        detail:
          "Un script suit un chemin prédéfini et s’arrête à la première exception. Un agent interprète la situation et adapte sa trajectoire, ce qui le rend utilisable sur des cas variables.",
      },
      {
        titre: "Autonome ne veut pas dire sans surveillance",
        detail:
          "Les décisions sensibles passent par une validation humaine et les actions sont journalisées. L’autonomie porte sur l’exécution, pas sur l’engagement de l’entreprise.",
      },
    ],
    liees: ["agent-vs-chatbot", "ia-vs-automatisation", "chatbot-ia-entreprise"],
  },
  {
    id: "agent-vs-chatbot",
    cat: "implementation",
    q: "Quelle différence entre un assistant IA qui agit et un chatbot\u202f?",
    reponse: [
      "Un chatbot répond, un agent IA agit — c’est toute la différence. Le chatbot rend une réponse à une question posée, puis attend la suivante : il informe. L’agent, lui, enchaîne plusieurs étapes seul à partir d’un objectif : il cherche l’information dans vos systèmes, la synthétise, puis déclenche une action — créer une fiche dans le CRM, envoyer une relance, produire un rapport.",
      "Cette capacité à agir change la façon de le déployer. Un agent démarre en mode suggestion sur vos cas réels : il propose, un opérateur valide. Il ne bascule en autonomie qu’action par action, une fois son comportement vérifié. Son périmètre d’accès est limité aux seuls systèmes nécessaires et chacune de ses décisions est journalisée, donc vérifiable après coup.",
      "Axion-IA.com conçoit les deux selon le besoin réel. Un chatbot suffit quand la demande est conversationnelle et documentaire ; un agent s’impose quand la tâche est multi-étapes et se termine par une action sur vos outils. Dans les deux cas, l’humain garde la main sur les décisions sensibles.",
    ],
    points: [
      "Le chatbot informe ; l’agent mène une tâche de bout en bout",
      "L’agent lit vos données, appelle vos outils et enchaîne les étapes",
      "Déploiement prudent : d’abord en suggestion, puis en autonomie vérifiée",
      "Périmètre d’accès borné, chaque décision journalisée",
      "Les actions sensibles restent soumises à validation humaine",
    ],
    chiffres: [
      {
        valeur: "100 %",
        legende: "décisions traçables",
      },
      {
        valeur: "24/7",
        legende: "agent actif sans pause",
      },
    ],
    etapes: [
      {
        titre: "Cadrage des missions et des accès",
        detail:
          "On délimite les tâches confiées à l’agent, les systèmes qu’il peut lire ou modifier, et les actions qui exigent un feu vert humain avant exécution.",
      },
      {
        titre: "Démarrage en mode suggestion",
        detail:
          "L’agent propose ses actions sur vos cas réels sans les exécuter. Vous vérifiez son comportement sur des situations que vous connaissez déjà.",
      },
      {
        titre: "Autonomie progressive et traçage",
        detail:
          "Il bascule en autonomie action par action, une fois le comportement validé. Chaque décision reste journalisée, donc identifiable et corrigeable.",
      },
    ],
    nuances: [
      {
        titre: "Ce n’est pas un chatbot rebaptisé",
        detail:
          "Un assistant conversationnel branché sur vos documents reste un chatbot : il répond. Tant qu’aucune action n’est déclenchée sur vos systèmes, il n’y a pas d’agent.",
      },
      {
        titre: "Ce n’est pas une automatisation à règles fixes",
        detail:
          "Un script rejoue une séquence et se bloque dès qu’un cas sort du scénario. L’agent interprète l’ambigu, repère une pièce manquante et escalade au lieu de casser.",
      },
      {
        titre: "Ce n’est pas une IA laissée sans surveillance",
        detail:
          "Le périmètre d’accès est limité aux systèmes nécessaires, les actions à impact passent par une validation, et le journal permet de rejouer chaque décision.",
      },
    ],
    liees: ["agent-ia-definition", "chatbot-ia-entreprise", "automatisation-ia-workflow-metier"],
  },
  {
    id: "former-equipes-ia",
    cat: "interventions",
    q: "Comment monter mes équipes en compétence sur l’IA\u00a0?",
    reponse: [
      "Par la pratique, sur vos propres cas, et en commençant par un périmètre restreint plutôt que par toute l’entreprise d’un coup. Le chemin le plus courant : une demi-journée de 4 heures pour lever les blocages d’un premier groupe, puis une journée pour installer une pratique commune, puis un format de 2 journées pour les équipes qui doivent construire des automatisations.",
      "Les sessions se tiennent en intra, par groupe de 2 à 15 personnes, sur site ou à distance. On y couvre les mêmes fondamentaux quel que soit le métier : formuler une demande structurée, choisir le bon assistant selon le besoin, vérifier une production avant de la diffuser, et savoir quelles données ne sortent jamais de l’entreprise. Le reste du programme est calé sur votre métier ou votre secteur d’activité.",
      "Ce qui fait tenir la montée en compétence, c’est ce qui reste après : des consignes construits en séance, une trame commune écrite par l’équipe elle-même, et des cas d’usage identifiés service par service.",
    ],
    points: [
      "Commencer par un groupe et un format court plutôt que par toute l’entreprise",
      "4 heures pour lever les blocages, 1 journée pour installer une pratique commune",
      "Sessions en intra, 2 à 15 personnes, sur site ou à distance",
      "Fondamentaux communs : formuler, choisir l’assistant, vérifier, protéger les données",
      "Ce qui reste : les consignes construits en séance et la trame commune de l’équipe",
    ],
    chiffres: [
      {
        valeur: "4 h",
        legende: "format le plus court",
      },
      {
        valeur: "2-15",
        legende: "participants par groupe",
      },
    ],
    etapes: [
      {
        titre: "Choisir le point d’entrée",
        detail:
          "« IA pour bien commencer » si l’équipe part de zéro ; « IA pour les équipes » si les usages existent déjà mais chacun à sa façon, avec des résultats inégaux.",
      },
      {
        titre: "La session",
        detail:
          "Démonstration courte, pratique immédiate, exercices différenciés par profil et travail en binômes. Une grille d’évaluation individuelle, renseignée et commentée en salle, valide les acquis en fin de parcours.",
      },
      {
        titre: "L’ancrage",
        detail:
          "L’équipe repart avec ses consignes et sa trame commune. Les formats de 2 jours peuvent être scindés en deux journées espacées, pour pratiquer entre les deux.",
      },
    ],
    nuances: [
      {
        titre: "Former tout le monde d’un coup n’est pas la meilleure entrée",
        detail:
          "Un premier groupe qui pratique vraiment vaut mieux qu’une plénière suivie de rien. Si l’objectif est justement de réunir toute l’entreprise le même jour, le format séminaire monte jusqu’à 50 participants.",
      },
      {
        titre: "Ce n’est pas la même chose qu’un coaching individuel",
        detail:
          "Le Coaching IA accueille une seule personne, une journée entière, sur son poste. Les interventions collectives installent une pratique partagée dans une équipe.",
      },
      {
        titre: "Un outil déployé n’est pas une compétence installée",
        detail:
          "Donner accès à un assistant ne fait pas monter une équipe : sans méthode de formulation ni réflexe de vérification, l’usage retombe en quelques semaines.",
      },
    ],
    liees: ["formation-ia-entreprise", "atelier-ia-equipe", "equipes-operationnelles"],
  },
  {
    id: "ia-generative-definition",
    cat: "general",
    q: "Qu’est-ce que l’IA générative\u00a0?",
    reponse: [
      "L’IA générative désigne les systèmes capables de produire du contenu nouveau — texte, code, images, synthèses, traductions — à partir d’une simple consigne écrite en langage courant. Contrairement aux logiciels classiques, on ne les programme pas : on leur explique ce qu’on attend, comme à un collaborateur. Les assistants les plus connus en entreprise, ChatGPT, Claude ou Gemini, en sont les visages grand public.",
      "Techniquement, ces modèles ont appris, sur d’immenses corpus, à prédire la suite la plus plausible d’un texte. Cela explique à la fois leur aisance rédactionnelle et leur principale limite : ils produisent ce qui ressemble à une bonne réponse, pas nécessairement une réponse vérifiée. D’où la règle constante d’une relecture humaine sur tout ce qui engage l’entreprise.",
      "Pour une PME, l’intérêt n’est pas le gadget. C’est de traiter en quelques minutes ce qui prenait des heures : rédiger une proposition commerciale, résumer trente pages de compte rendu, trier des demandes clients, préparer un reporting. Le gain se mesure en heures rendues à vos équipes, pas en démonstrations impressionnantes.",
    ],
    points: [
      "Produit du contenu nouveau à partir d’une consigne en langage courant",
      "On ne la programme pas : on lui explique ce qu’on attend",
      "ChatGPT, Claude et Gemini en sont les visages grand public",
      "Elle prédit ce qui est plausible, pas ce qui est vérifié",
      "Relecture humaine sur tout ce qui engage l’entreprise",
    ],
    chiffres: [],
    etapes: [],
    nuances: [
      {
        titre: "Ce n’est pas de l’automatisation",
        detail:
          "L’IA générative interprète et rédige ; les scripts et le RPA appliquent des règles fixes. Les deux se combinent très bien, mais ne se remplacent pas.",
      },
      {
        titre: "Ce n’est pas réservé aux entreprises techniques",
        detail:
          "Les usages les plus rentables sont bureautiques : rédaction, synthèse, tri de demandes, comptes rendus. Aucun développeur n’est nécessaire pour commencer.",
      },
    ],
    liees: ["ia-vs-automatisation", "ia-hallucinations-fiabilite", "automatiser-taches-ia"],
  },
  {
    id: "risques-ia-entreprise",
    cat: "process",
    q: "Quels risques de l’IA en entreprise, et comment les maîtriser\u00a0?",
    reponse: [
      "Quatre risques dominent : la fuite de données confidentielles, les erreurs de l’IA présentées avec assurance — les « hallucinations » —, la dépendance à un fournisseur unique, et la non-conformité (RGPD, AI Act). Aucun n’est propre à l’IA, mais tous s’amplifient quand l’outil entre dans l’entreprise sans règle écrite.",
      "Quatre garde-fous suffisent à les ramener à un niveau acceptable. Choisir des outils dont les conditions de traitement des données sont compatibles avec votre activité. Ne jamais publier une sortie IA sans relecture humaine sur les sujets à enjeu : ressources humaines, juridique, finance, communication. Tracer les usages, pour savoir qui utilise quoi et sur quelles données. Et privilégier une solution hébergée en Union européenne, voire chez vous, quand les données sont critiques.",
      "Ces garde-fous se posent au cadrage, pas après l’incident. C’est précisément ce que l’audit IA formalise : cartographie des usages réels, arbitrages d’hébergement, règles de relecture, indicateurs à suivre dans le temps.",
    ],
    points: [
      "Fuite de données, erreurs, dépendance fournisseur, non-conformité",
      "Relecture humaine obligatoire sur RH, juridique, finance, communication",
      "Tracer qui utilise quoi, sur quelles données",
      "Hébergement en UE ou chez vous quand les données sont critiques",
      "Garde-fous posés au cadrage, pas après l’incident",
    ],
    chiffres: [
      {
        valeur: "4",
        legende: "risques principaux",
      },
      {
        valeur: "4",
        legende: "garde-fous à poser",
      },
      {
        valeur: "UE",
        legende: "hébergement des cas critiques",
      },
    ],
    etapes: [],
    nuances: [
      {
        titre: "Ce n’est pas un problème purement technique",
        detail:
          "La moitié de ces risques se traite par des règles écrites et de la montée en compétence des équipes, pas par l’achat d’un logiciel supplémentaire.",
      },
      {
        titre: "Interdire l’IA n’est pas un garde-fou",
        detail:
          "Une interdiction sans alternative déplace l’usage vers les comptes personnels des salariés, hors de toute traçabilité. Encadrer protège mieux que défendre.",
      },
      {
        titre: "Le risque juridique ne se règle pas par un outil",
        detail:
          "La qualification de vos traitements et de vos obligations relève de votre responsable de traitement et de votre conseil. L’outillage technique n’y suffit pas.",
      },
    ],
    liees: ["ia-hallucinations-fiabilite", "securite-donnees-ia", "ai-act-2026"],
  },
  {
    id: "ia-hallucinations-fiabilite",
    cat: "general",
    q: "Comment éviter que l’IA se trompe avec assurance\u202f?",
    reponse: [
      "Une hallucination, c’est une réponse fausse énoncée avec le même aplomb qu’une réponse juste. Le phénomène n’est pas un bug qu’un correctif ferait disparaître : il découle du fonctionnement même des modèles, qui composent la suite la plus plausible au lieu de consulter une base de vérité. Personne, aujourd’hui, ne peut vous promettre un assistant qui ne se trompe jamais.",
      "En revanche, le risque se réduit fortement, et de façon vérifiable. Quatre leviers font l’essentiel du travail : ancrer l’IA sur vos propres documents validés plutôt que sur sa mémoire générale, exiger systématiquement les sources, maintenir une relecture humaine sur tout ce qui engage — juridique, financier, RH, communication externe — et mesurer la qualité dans le temps au lieu de la supposer acquise.",
      "Bien cadrée, l’IA devient fiable pour de la production quotidienne. Livrée sans garde-fous à des équipes qu’on n’a pas formées, elle expose à l’erreur, et cette erreur sort avec votre signature. C’est précisément ce qu’Axion-IA.com installe : les usages, les contrôles et le réflexe de vérification.",
    ],
    points: [
      "Une hallucination est une réponse fausse énoncée avec assurance",
      "Ce n’est pas un bug passager : c’est inhérent au fonctionnement des modèles",
      "Ancrer l’IA sur vos documents validés réduit fortement le risque",
      "Exiger les sources, relire tout ce qui engage l’entreprise",
      "Mesurer la qualité dans la durée, pas une seule fois au démarrage",
    ],
    chiffres: [],
    etapes: [
      {
        titre: "Ancrer l’IA sur vos données",
        detail:
          "Brancher l’assistant sur vos documents validés — procédures, contrats types, base de connaissances — plutôt que de le laisser puiser dans sa mémoire générale.",
      },
      {
        titre: "Exiger les sources",
        detail:
          "Demander systématiquement d’où vient l’information et quels passages ont servi. Une réponse sans source se relit ; elle ne se publie pas.",
      },
      {
        titre: "Garder l’humain sur ce qui engage",
        detail:
          "Juridique, financier, RH, communication externe : la relecture reste obligatoire. Sur le reste, un contrôle par sondage suffit généralement.",
      },
      {
        titre: "Mesurer dans la durée",
        detail:
          "Repasser à intervalles réguliers sur un échantillon de sorties. La fiabilité se constate au fil des semaines, elle ne se décrète pas le premier jour.",
      },
    ],
    nuances: [
      {
        titre: "Ce n’est pas un mensonge de la machine",
        detail:
          "Le modèle n’a aucune intention de tromper. Il produit ce qui est statistiquement plausible, sans conscience de l’écart avec le réel.",
      },
      {
        titre: "Changer de modèle ne suffit pas",
        detail:
          "Un assistant plus récent réduit la fréquence des erreurs, jamais leur possibilité. La méthode de vérification reste indispensable, quel que soit l’outil.",
      },
      {
        titre: "Ce n’est pas à l’IA de dire si elle a raison",
        detail:
          "Lui demander « es-tu sûr ? » ne prouve rien : la confirmation sort du même mécanisme que l’erreur. Seule une source externe tranche.",
      },
    ],
    liees: ["risques-ia-entreprise", "ia-biais-objectivite", "ia-generative-definition"],
  },
  {
    id: "ia-souveraine-europe",
    cat: "process",
    q: "Qu’est-ce qu’une IA souveraine ou européenne\u00a0?",
    reponse: [
      "Une IA « souveraine » n’est pas un label : c’est une architecture où vous savez où vos données sont hébergées, qui les traite et sous quel cadre juridique. En pratique, cela va d’un service hébergé dans l’Union européenne jusqu’à des modèles open-source comme Llama ou Mistral installés sur vos propres serveurs, sans transfert incontrôlé hors UE.",
      "L’enjeu est de calibrer le niveau, pas de tout verrouiller. Quatre domaines justifient presque toujours le niveau le plus strict : la santé, le juridique, les ressources humaines et la R&D. Pour un compte-rendu de réunion interne, un service européen sérieux suffit ; pour un dossier patient ou un dépôt en cours, l’auto-hébergement se discute réellement.",
      "Chez Axion-IA.com, l’hébergement des solutions déployées est européen par défaut (Hetzner, Francfort), l’arbitrage se pose au cadrage technique, et toute évolution de sous-traitant est notifiée trente jours avant. Le déploiement de modèles ouverts chez vous reste une option assumée quand la sensibilité l’exige.",
    ],
    points: [
      "Savoir où sont vos données, qui les traite, sous quel cadre juridique",
      "Du service hébergé en UE jusqu’aux modèles ouverts installés chez vous",
      "Santé, juridique, RH et R&D : les domaines les plus exposés",
      "Hébergement européen par défaut, arbitrage posé au cadrage technique",
      "Toute évolution de sous-traitant notifiée 30 jours avant",
    ],
    chiffres: [
      {
        valeur: "4",
        legende: "domaines les plus sensibles",
      },
      {
        valeur: "UE",
        legende: "hébergement par défaut",
      },
    ],
    etapes: [],
    nuances: [
      {
        titre: "Souverain ne veut pas dire français",
        detail:
          "Le critère opérationnel est le lieu de traitement et le cadre juridique applicable, pas la nationalité de l’éditeur du modèle.",
      },
      {
        titre: "Souverain ne veut pas dire moins performant",
        detail:
          "Les modèles ouverts couvrent aujourd’hui la majorité des usages bureautiques. L’écart se joue surtout sur les tâches de raisonnement les plus exigeantes.",
      },
      {
        titre: "Ce n’est pas tout ou rien",
        detail:
          "La plupart des entreprises font cohabiter un service européen pour le quotidien et un déploiement fermé pour une poignée de traitements sensibles.",
      },
    ],
    liees: ["ia-on-premise", "securite-donnees-ia", "rgpd-ia"],
  },
  {
    id: "deroule-mission-axion",
    cat: "process",
    q: "Comment se déroule une mission avec Axion-IA.com\u00a0?",
    reponse: [
      "En quatre temps, chacun produisant un livrable et chacun pouvant être le dernier. Tout commence par un échange gratuit, en visio ou par téléphone, pour cerner le besoin. Viennent ensuite les quatre étapes : identifier, auditer, implémenter, mesurer.",
      "Identifier, c’est une journée sur site : 3 à 5 process candidats, des démonstrations sur vos données anonymisées, des quick-wins déployables sous trente jours, et une cartographie terrain en sortie. Auditer, c’est cinq jours pour chiffrer chaque opportunité et remettre un plan priorisé, sous forme d’un document de 25 à 40 pages et d’un atelier de restitution. Mesurer, c’est vous remettre les indicateurs convenus avant le déploiement, pour compter vous-même les heures et les coûts économisés.",
    ],
    points: [
      "Quatre temps séparés, un livrable concret à chaque étape",
      "Chaque étape peut être la dernière : aucun engagement de durée imposé",
    ],
    chiffres: [
      {
        valeur: "1 jour",
        legende: "sur site pour identifier",
      },
    ],
    etapes: [
      {
        titre: "Auditer",
        detail:
          "Cinq jours pour chiffrer chaque opportunité et la classer par ROI et complexité. Livrable : un plan priorisé de 25 à 40 pages, restitué en atelier avec vos équipes.",
      },
      {
        titre: "Mesurer",
        detail:
          "Les indicateurs convenus avant le déploiement vous sont remis pour compter vous-même les heures et les coûts économisés, ainsi que l’impact qualitatif. Livrable : les indicateurs de mesure du ROI.",
      },
    ],
    nuances: [
      {
        titre: "Ce n’est pas un engagement en bloc",
        detail:
          "Chaque étape peut être la dernière. Le plan chiffré reste exploitable si vous décidez d’internaliser la suite, sans lock-in technique ni commercial.",
      },
      {
        titre: "Ce n’est pas une démonstration commerciale",
        detail:
          "Les démonstrations tournent sur vos process et vos propres documents, pas sur un jeu de données de vitrine préparé à l’avance.",
      },
    ],
    liees: ["comment-commencer", "duree-audit-ia", "livrables-audit-ia"],
  },
  {
    id: "ia-commerce-retail",
    cat: "general",
    q: "Comment l’IA peut-elle aider un commerce\u202f?",
    reponse: [
      "Sur trois fronts très concrets, tous ancrés dans le quotidien d’un point de vente. D’abord la relation client : réponses aux questions fréquentes, traitement des avis en ligne, relances et fidélisation. Ensuite le catalogue : rédaction et mise à jour des descriptions produits, cohérence des fiches d’une référence à l’autre. Enfin le pilotage : lecture de vos historiques de vente, saisonnalité, anticipation des ruptures et repérage des références qui dorment en réserve.",
      "L’objectif n’est jamais de remplacer le contact humain, puisque c’est lui qui fait vendre, mais de libérer du temps administratif pour le rendre au conseil en rayon.",
      "On ne déploie pas tout d’un coup : on part d’un cas à fort impact, on le fait tourner sur vos vraies données, puis on étend au reste de l’enseigne.",
    ],
    points: [
      "Relation client : avis en ligne, questions fréquentes, relances, fidélisation",
      "Catalogue : descriptions produits rédigées et tenues à jour",
      "Pilotage : historiques de vente, saisonnalité, ruptures et stock dormant",
      "Le vendeur reste au contact ; l’IA absorbe l’administratif autour",
      "Un premier cas à fort impact, mesuré, avant toute extension",
    ],
    chiffres: [
      {
        valeur: "2-3",
        legende: "cas d’usage pour démarrer",
      },
    ],
    etapes: [
      {
        titre: "Chiffrer le temps de bureau",
        detail:
          "Combien d’heures partent chaque semaine dans les avis, les fiches produits, les relances et le suivi de stock. On mesure au lieu de deviner : c’est ce que fait l’audit IA, en une demi-journée à une journée.",
      },
      {
        titre: "Choisir 2 à 3 cas d’usage",
        detail:
          "On garde ceux qui coûtent le plus de temps et qui se testent vite. Le reste attend : se disperser sur dix chantiers est la façon la plus sûre de n’en finir aucun.",
      },
      {
        titre: "Faire tourner sur vos données",
        detail:
          "Vos historiques de vente, vos vraies fiches produits, vos avis réels. Un cas d’usage validé sur les données du magasin vaut mieux qu’une démonstration sur un catalogue fictif.",
      },
      {
        titre: "Emmener l’équipe",
        detail:
          "Une session collective, de 4 heures à 2 journées selon le périmètre, en groupe de 2 à 15 participants. Sans les personnes qui s’en serviront tous les jours, l’outil tombe en désuétude en quelques semaines.",
      },
    ],
    nuances: [
      {
        titre: "Ce n’est pas un remplacement des vendeurs",
        detail:
          "En commerce, la vente se joue au contact. L’IA prend l’administratif qui éloigne le vendeur du client : elle rend du temps de rayon, elle n’en supprime pas.",
      },
      {
        titre: "Prévoir n’est pas deviner",
        detail:
          "Une prévision de réassort ne sera jamais parfaite. Elle est simplement meilleure que l’intuition seule, parce qu’elle s’appuie sur vos propres historiques de vente.",
      },
      {
        titre: "Ce n’est pas réservé aux grandes enseignes",
        detail:
          "Les formats d’entrée, session collective sur site et audit sur place, sont accessibles à une TPE. Un commerce indépendant démarre sur un seul cas d’usage, pas sur un programme d’enseigne.",
      },
    ],
    liees: ["ia-e-commerce", "automatiser-service-client-ia", "secteurs-ia"],
  },
  {
    id: "ia-restauration-hotellerie",
    cat: "general",
    q: "L’IA est-elle utile pour un restaurant ou un hôtel\u00a0?",
    reponse: [
      "Oui, et le gain se joue hors de la salle : sur les heures de bureau qui l’entourent. Trois postes reviennent systématiquement. Les avis en ligne d’abord, qui s’accumulent sans réponse et pèsent sur le référencement local. Le planning ensuite, refait chaque dimanche soir en jonglant avec les disponibilités, les contrats et les extras. Enfin les demandes clients répétitives, horaires, accès, allergènes, disponibilités, qui tombent à toute heure et coupent le service.",
      "S’y ajoutent la prévision d’affluence à partir de vos propres historiques, saisons hautes comprises, et le marketing local. Bien cadrée, l’IA réduit la charge administrative sans dénaturer l’accueil : c’est un accueil humain qui fait revenir un client, jamais un outil.",
      "Le point de départ raisonnable est un audit IA d’une demi-journée à une journée, qui identifie les 2 à 3 tâches les plus coûteuses en temps avant tout achat de logiciel.",
    ],
    points: [
      "Avis en ligne : réponses personnalisées, validées avant publication",
      "Planning hebdomadaire et gestion des remplacements",
      "Demandes clients répétitives traitées en dehors des heures de service",
      "Prévision d’affluence à partir de vos historiques, saisons hautes incluses",
      "L’accueil reste humain ; l’administratif passe à l’IA",
    ],
    chiffres: [
      {
        valeur: "2-3",
        legende: "tâches ciblées en premier",
      },
    ],
    etapes: [
      {
        titre: "Lister les heures hors service",
        detail:
          "Planning, avis, mails, réservations, réponses aux questions : ce sont ces heures-là qui se récupèrent, pas celles passées en salle ou en cuisine.",
      },
      {
        titre: "Commencer par les avis",
        detail:
          "C’est le chantier le plus rapide à mettre en route : l’outil s’appuie sur vos réponses existantes pour retrouver votre ton, vous relisez et publiez d’un clic.",
      },
      {
        titre: "Absorber les demandes répétitives",
        detail:
          "Horaires, accès, allergènes, disponibilités. Ces questions reviennent chaque jour à l’identique et coupent le service : elles se traitent en amont.",
      },
      {
        titre: "Former ceux qui s’en serviront",
        detail:
          "Une session collective sur site ou à distance, en groupe de 2 à 15 participants. Un outil que personne n’a pris en main ne survit pas au premier coup de feu.",
      },
    ],
    nuances: [
      {
        titre: "Ce n’est pas un robot à l’accueil",
        detail:
          "Rien de ce qui touche à la relation en salle ou en réception n’est automatisé. L’IA travaille sur les tâches de bureau : avis, plannings, mails, réservations.",
      },
      {
        titre: "Une réponse générée n’est pas une réponse publiée",
        detail:
          "Sur un avis client, la validation humaine reste la règle. L’outil rédige un premier jet dans votre ton ; vous gardez la main avant publication.",
      },
      {
        titre: "Ce n’est pas réservé aux groupes hôteliers",
        detail:
          "Un restaurant indépendant ou un hôtel familial démarre sur un seul cas d’usage. Les formats d’entrée, audit sur place et session collective, sont accessibles à une TPE.",
      },
    ],
    liees: ["ia-commerce-retail", "automatiser-service-client-ia", "secteurs-ia"],
  },
  {
    id: "ia-btp-construction",
    cat: "general",
    q: "Comment l’IA s’applique-t-elle au BTP et à la construction\u00a0?",
    reponse: [
      "Par le bureau, pas par le chantier. L’IA accélère d’abord le chiffrage et la production des devis : à partir d’une description de chantier, elle génère la structure et les postes récurrents, et votre conducteur de travaux ajuste les spécificités et les prix. Elle lit ensuite les pièces lourdes, CCTP, DPGF, dossiers d’appel d’offres, pour en faire ressortir les points d’attention, et elle rédige les comptes-rendus de chantier à partir de notes ou d’un enregistrement.",
      "Le troisième chantier est moins visible mais souvent le plus rentable : remettre de l’ordre dans une information éparpillée entre mails, PDF, photos et versions de plans, pour retrouver la bonne pièce au lieu de la chercher. S’y ajoute la veille sur les appels d’offres.",
      "Le gain porte donc sur le temps de bureau, qui pèse lourd dans le secteur, et sert à recentrer les équipes sur le terrain. L’imprévu de chantier, lui, reste entièrement humain.",
    ],
    points: [
      "Chiffrage et devis : structure et postes récurrents générés, ajustés par vous",
      "Lecture des CCTP, DPGF et dossiers d’appel d’offres",
      "Comptes-rendus de chantier rédigés à partir de notes ou d’un enregistrement",
      "Information de chantier remise en ordre : mails, PDF, photos, versions de plans",
      "Le gain est sur le temps de bureau, pour rendre les équipes au terrain",
    ],
    chiffres: [
      {
        valeur: "3-5",
        legende: "process passés au crible",
      },
    ],
    etapes: [
      {
        titre: "Mesurer le temps de bureau",
        detail:
          "Combien d’heures par devis, par compte-rendu, par dossier d’appel d’offres. C’est l’objet de l’audit IA : cartographier 3 à 5 process candidats et chiffrer le gain récupérable.",
      },
      {
        titre: "Attaquer le devis en premier",
        detail:
          "C’est presque toujours le poste le plus coûteux et le plus répétitif. La structure et les postes standards se génèrent ; votre expertise fait le reste.",
      },
      {
        titre: "Ranger l’information de chantier",
        detail:
          "Rendre interrogeables les mails, PDF, photos et versions de plans, pour qu’une question du chef de chantier ne bloque plus le bureau pendant quarante minutes.",
      },
    ],
    nuances: [
      {
        titre: "L’IA ne pilote pas un chantier",
        detail:
          "Elle ne gère ni l’aléa météo, ni un sous-traitant défaillant, ni une réception de chantier. Elle libère du temps pour que vous gériez ces imprévus mieux.",
      },
      {
        titre: "Ce n’est pas un logiciel de plus à la place du vôtre",
        detail:
          "L’IA se greffe sur votre logiciel de devis, votre messagerie et votre GED via leurs API. Pas besoin de refondre votre système d’information pour en profiter.",
      },
      {
        titre: "Un devis généré n’est pas un devis envoyé",
        detail:
          "Un chiffrage engage l’entreprise. L’IA produit un premier jet structuré ; la relecture et la validation par un professionnel restent obligatoires avant l’envoi.",
      },
    ],
    liees: ["ia-immobilier", "ia-gestion-documents", "automatiser-facturation-ia"],
  },
  {
    id: "ia-immobilier",
    cat: "general",
    q: "Comment l’IA aide-t-elle une agence immobilière\u00a0?",
    reponse: [
      "Sur l’administratif et la prospection, qui mangent les journées d’un agent. L’IA rédige les annonces à partir des caractéristiques du bien et les décline pour chaque portail, qualifie les demandes entrantes avant qu’elles n’arrivent au téléphone, répond aux questions courantes en dehors des heures d’agence et automatise les relances, côté acquéreurs comme côté vendeurs.",
      "Elle prépare aussi les éléments d’une estimation à partir de données de marché, met en forme les comptes-rendus de visite et assemble les pièces d’un dossier. Sur un mandat, ce sont autant d’heures rendues à la relation et à la négociation, c’est-à-dire à la partie du métier qui ne se délègue pas.",
      "Un point de vigilance : une annonce et une estimation engagent l’agence. L’IA produit un premier jet, un professionnel valide avant publication.",
    ],
    points: [
      "Annonces rédigées et déclinées portail par portail",
      "Demandes entrantes qualifiées avant d’arriver au téléphone",
      "Questions courantes traitées en dehors des heures d’agence",
      "Relances acquéreurs et vendeurs automatisées",
      "Estimations et comptes-rendus de visite préparés, jamais publiés sans relecture",
    ],
    chiffres: [
      {
        valeur: "2-3",
        legende: "cas d’usage pour démarrer",
      },
    ],
    etapes: [
      {
        titre: "Partir des annonces",
        detail:
          "C’est le poste le plus répétitif et le plus mesurable : même bien, plusieurs portails, plusieurs formats. Le gain de temps se constate dès le premier mandat.",
      },
      {
        titre: "Qualifier les demandes entrantes",
        detail:
          "Budget, secteur, délai, financement : quelques questions posées en amont évitent des dizaines d’appels hors cible et laissent les négociateurs sur les vrais projets.",
      },
      {
        titre: "Automatiser les relances",
        detail:
          "Acquéreurs en attente de visite, vendeurs à recontacter, pièces manquantes d’un dossier. Ce sont des rappels que l’agenda humain laisse tomber en période chargée.",
      },
      {
        titre: "Mesurer avant d’étendre",
        detail:
          "On compare le temps passé avant et après sur ces trois postes. Si le gain est là, on étend au reste de l’agence ; sinon, on corrige avant d’investir davantage.",
      },
    ],
    nuances: [
      {
        titre: "Ce n’est pas un estimateur automatique",
        detail:
          "L’IA prépare les éléments d’une estimation à partir de données de marché. L’avis de valeur, lui, engage l’agence et reste la responsabilité de l’agent.",
      },
      {
        titre: "Ce n’est pas un remplaçant du négociateur",
        detail:
          "La visite, la découverte du besoin et la négociation restent humaines. L’IA travaille en amont et en aval, sur la production de documents et le suivi.",
      },
      {
        titre: "Ce n’est pas réservé aux réseaux nationaux",
        detail:
          "Une agence indépendante démarre sur un seul cas d’usage, souvent les annonces. Les formats d’entrée, audit sur place et session collective, conviennent à une TPE.",
      },
    ],
    liees: [
      "ia-btp-construction",
      "creation-site-web-augmente-ia",
      "automatiser-service-client-ia",
    ],
  },
  {
    id: "ia-cabinet-comptable-conseil",
    cat: "general",
    q: "L’IA est-elle utile pour un cabinet comptable ou de conseil\u00a0?",
    reponse: [
      "Beaucoup, parce que le métier repose sur une production répétitive et très documentée. Concrètement : extraction et classement des pièces justificatives quel que soit le format dans lequel le client les envoie, pré-saisie des écritures, aide au rapprochement bancaire et au lettrage, relances automatiques pour les pièces manquantes avant la clôture. Côté conseil, l’IA synthétise des documents volumineux et prépare un premier jet de note ou de livrable, que l’associé retravaille.",
      "Le point non négociable est le cadre de confidentialité. Dossiers clients, données financières et pièces nominatives ne circulent pas n’importe où : c’est un prérequis de conception, pas une option, et il détermine le choix des outils comme celui de l’hébergement.",
      "Bien posée, l’IA absorbe la production répétitive et redonne du temps au conseil à valeur ajoutée, c’est-à-dire au cœur du métier et à la partie que le client paie réellement.",
    ],
    points: [
      "Pièces justificatives extraites et classées quel que soit le format reçu",
      "Pré-saisie des écritures, aide au rapprochement bancaire et au lettrage",
      "Relances clients automatisées avant la clôture",
      "Documents volumineux synthétisés, premiers jets de notes et de livrables",
      "Confidentialité posée en prérequis de conception, pas en option",
    ],
    chiffres: [
      {
        valeur: "2-3",
        legende: "cas d’usage pour démarrer",
      },
    ],
    etapes: [
      {
        titre: "Choisir un flux, pas le cabinet entier",
        detail:
          "Un seul type de pièce, sur un seul portefeuille. Un flux qui fonctionne bout en bout convainc davantage qu’un plan de transformation à l’échelle du cabinet.",
      },
      {
        titre: "Poser le cadre de confidentialité d’abord",
        detail:
          "Quelles données sortent, lesquelles restent, où est l’hébergement, qui a accès. Cette décision vient avant le choix de l’outil, jamais après.",
      },
      {
        titre: "Faire tourner sur des dossiers réels",
        detail:
          "Sur vos formats reçus, y compris les plus sales : photos de tickets, PDF scannés de travers, mails avec pièces jointes. C’est là que se joue la fiabilité.",
      },
      {
        titre: "Former les collaborateurs à vérifier",
        detail:
          "Chaque collaborateur doit connaître les usages validés pour son rôle, les limites à ne pas franchir et la façon de contrôler une sortie d’IA avant de la valider.",
      },
    ],
    nuances: [
      {
        titre: "Ce n’est pas la fin de la revue humaine",
        detail:
          "La responsabilité de l’expert-comptable ne se délègue pas à un outil. L’IA pré-saisit et propose ; la revue, le contrôle et la signature restent humains.",
      },
      {
        titre: "Ce n’est pas un changement de logiciel comptable",
        detail:
          "L’IA se branche sur votre production existante via les API et les connecteurs. C’est une couche d’automatisation par-dessus votre outil, pas son remplaçant.",
      },
      {
        titre: "Ce n’est pas réservé aux grands cabinets",
        detail:
          "Un cabinet de quelques collaborateurs démarre sur un flux unique. L’audit sur place et la session collective sont les formats d’entrée, y compris pour une TPE.",
      },
    ],
    liees: ["automatiser-facturation-ia", "ia-gestion-documents", "confidentialite-projet-ia"],
  },
  {
    id: "ia-industrie-production",
    cat: "general",
    q: "Comment l’IA s’applique-t-elle à l’industrie et à la production\u00a0?",
    reponse: [
      "Par deux portes, et la plus rentable n’est pas celle qu’on imagine. La porte évidente est celle de la production : prévisions de demande, contrôle qualité, exploitation des données machines. Elle suppose des données propres et un projet structuré, donc du temps.",
      "La porte rapide est celle de la connaissance et du bureau. Rendre interrogeable la documentation technique, manuels, gammes, historiques de pannes, ordres de travail, pour qu’un technicien retrouve le bon protocole au lieu de fouiller des classeurs et des tableurs mal tenus. Automatiser la saisie des bons de commande qui arrivent en PDF, en mail et en Word chez l’administration des ventes, en se branchant sur l’ERP existant plutôt qu’en le remplaçant. Produire le reporting de production sans ressaisie.",
      "C’est de ce côté-là que les premiers gains arrivent le plus vite, et ils financent souvent les chantiers data plus lourds qui viennent ensuite.",
    ],
    points: [
      "Documentation technique rendue interrogeable : manuels, gammes, historiques de pannes",
      "Support et maintenance : retrouver le bon protocole en quelques secondes",
      "Saisie des bons de commande automatisée côté administration des ventes",
      "Reporting de production produit sans ressaisie",
      "Les gains rapides du bureau financent les chantiers data plus lourds",
    ],
    chiffres: [
      {
        valeur: "3-5",
        legende: "process passés au crible",
      },
    ],
    etapes: [
      {
        titre: "Commencer par la connaissance",
        detail:
          "Rassembler manuels, gammes, historiques de pannes et ordres de travail, puis les rendre interrogeables en langage naturel. Aucun capteur à installer pour cela.",
      },
      {
        titre: "Cibler une saisie répétitive",
        detail:
          "Bons de commande, accusés de réception, bons de livraison : des documents qui arrivent dans tous les formats et que quelqu’un retape chaque jour à la main.",
      },
      {
        titre: "Se brancher sur l’existant",
        detail:
          "ERP, GMAO, GED : l’IA se connecte via les API et les connecteurs. Une couche d’automatisation par-dessus le système actuel, pas une migration.",
      },
    ],
    nuances: [
      {
        titre: "Ce n’est pas un remplacement de l’ERP ou de la GMAO",
        detail:
          "Vos outils métier restent en place. L’IA s’y connecte pour extraire, contrôler et injecter, sans que vous ayez à refondre votre système d’information.",
      },
      {
        titre: "Ce n’est pas un outil de plus imposé au terrain",
        detail:
          "Si un technicien doit faire dix clics en atelier, il ne s’en servira pas. L’usage terrain se teste avant le déploiement, pas après.",
      },
    ],
    liees: ["ia-btp-construction", "ia-integration-outils", "ia-gestion-documents"],
  },
  {
    id: "ia-e-commerce",
    cat: "general",
    q: "Comment l’IA aide-t-elle un site e-commerce\u202f?",
    reponse: [
      "En travaillant trois leviers, dans l’ordre que votre catalogue et votre trafic imposent. Le premier est le contenu : génération et mise à jour des fiches produits, sur des catalogues où personne n’a jamais eu le temps de tout rédiger, plus les textes de référencement et les e-mailings. Le deuxième est le parcours d’achat : un assistant qui pose deux ou trois questions et oriente vers la bonne référence, quand le visiteur se noie dans les options et abandonne son panier.",
      "Le troisième est l’après-vente : suivi de commande, retours, questions récurrentes, traités sans mobiliser une personne à plein temps. S’y ajoute la lecture des comportements d’achat, qui dit où le tunnel fuit.",
      "L’ordre compte plus que la liste. Sur un petit catalogue très visité, on commence par le parcours ; sur un gros catalogue mal décrit, par les fiches produits. C’est exactement ce qu’un audit IA tranche avant d’engager des développements.",
    ],
    points: [
      "Fiches produits générées et tenues à jour sur l’ensemble du catalogue",
      "Contenus de référencement et e-mailings rédigés en série",
      "Assistant d’achat qui oriente vers la bonne référence en deux ou trois questions",
      "Après-vente : suivi de commande, retours et questions récurrentes",
      "L’ordre des chantiers dépend de votre catalogue et de votre trafic",
    ],
    chiffres: [
      {
        valeur: "2-3",
        legende: "cas d’usage pour démarrer",
      },
    ],
    etapes: [
      {
        titre: "Regarder où le tunnel fuit",
        detail:
          "Vos statistiques disent déjà beaucoup : pages produits sans conversion, paniers abandonnés, recherches internes sans résultat. Le premier chantier sort de ces chiffres.",
      },
      {
        titre: "Trancher entre catalogue et parcours",
        detail:
          "Gros catalogue mal décrit : on commence par les fiches produits. Petit catalogue très visité : on commence par l’assistant d’achat. Rarement les deux en même temps.",
      },
      {
        titre: "Se brancher sur la boutique existante",
        detail:
          "L’IA se connecte à votre plateforme e-commerce et à votre outil de support via leurs API. Une refonte complète n’est presque jamais le bon point de départ.",
      },
      {
        titre: "Mesurer sur un périmètre restreint",
        detail:
          "Une catégorie, une gamme, un canal de support. On compare avant et après sur ce périmètre avant d’étendre à tout le catalogue.",
      },
    ],
    nuances: [
      {
        titre: "Ce n’est pas une refonte de boutique",
        detail:
          "L’IA se greffe sur votre plateforme actuelle. Changer de solution e-commerce est un projet distinct, qui ne conditionne pas les premiers gains.",
      },
      {
        titre: "Une fiche générée n’est pas une fiche publiée",
        detail:
          "Caractéristiques techniques, mentions obligatoires, allégations produit : tout cela engage le vendeur. Le premier jet est produit par l’IA, la validation reste humaine.",
      },
      {
        titre: "Un assistant n’est pas un chatbot scripté",
        detail:
          "Un arbre de réponses figé frustre l’acheteur. Un assistant s’appuie sur votre catalogue réel, comprend une question formulée librement et sait dire qu’il ne sait pas.",
      },
    ],
    liees: ["ia-commerce-retail", "creation-site-web-augmente-ia", "agent-vs-chatbot"],
  },
  {
    id: "automatiser-facturation-ia",
    cat: "implementation",
    q: "Peut-on confier la facturation et l’administratif à l’IA\u202f?",
    reponse: [
      "Oui, sur la partie répétitive du travail — la validation, elle, reste humaine. Elle se branche sur vos outils actuels (CRM, ERP, messagerie, tableur) par leurs API : vous ne changez pas de logiciel.",
      "Le point important : une automatisation de facturation ne vous met pas en conformité comptable ou fiscale par elle-même. Sur les champs critiques — montants, taux, mentions obligatoires — une étape de validation humaine est toujours prévue, et le contrôle final reste celui de votre comptable ou de votre expert-comptable. L’IA supprime la ressaisie et les erreurs de recopie, pas la responsabilité.",
      "En pratique, on démarre sur un seul flux, la lecture des factures fournisseurs par exemple, on vérifie la fiabilité sur vos vrais documents, puis on étend. La fiabilité de l’extraction dépend de la régularité de vos pièces : sur des formats stables, elle est très bonne après calibrage.",
    ],
    points: [
      "Devis et factures produits depuis vos modèles existants",
      "Pièces entrantes lues et rattachées au bon dossier, sans ressaisie",
      "Rapprochement des paiements et relances d’impayés déclenchés seuls",
      "Validation humaine systématique sur les champs critiques",
      "Aucune conformité comptable ou fiscale automatique : votre comptable garde le contrôle",
    ],
    chiffres: [
      {
        valeur: "0",
        legende: "ressaisie des pièces lues",
      },
      {
        valeur: "2",
        legende: "flux : production et lecture",
      },
    ],
    etapes: [
      {
        titre: "Cadrage des documents concernés",
        detail:
          "On identifie les pièces à produire et à lire, leurs modèles, leurs champs et les sources de données métier à mobiliser. Le périmètre est arrêté avant toute ligne de code.",
      },
      {
        titre: "Construction sur un flux pilote",
        detail:
          "On développe la génération assistée et le pipeline d’extraction sur un seul flux — les factures fournisseurs, par exemple — calibré sur vos documents réels.",
      },
      {
        titre: "Mise en production avec point de contrôle",
        detail:
          "Le flux bascule dans vos outils, avec validation humaine sur les champs sensibles. On compare les sorties aux saisies manuelles avant de retirer le double contrôle.",
      },
      {
        titre: "Calibrage puis extension",
        detail:
          "On affine les règles d’extraction au fil de vos retours, puis on ouvre le flux suivant : relances, rapprochement bancaire, préparation comptable.",
      },
    ],
    nuances: [
      {
        titre: "Ce n’est pas une mise en conformité",
        detail:
          "L’automatisation traite la saisie et le classement. La conformité comptable et fiscale de vos documents relève de votre comptable ou de votre expert-comptable, pas de l’outil.",
      },
      {
        titre: "Ce n’est pas un changement de logiciel",
        detail:
          "On se branche sur votre CRM, votre ERP ou votre outil de facturation par leurs API. Vos équipes continuent de travailler là où elles ont l’habitude.",
      },
      {
        titre: "Ce n’est pas fiable sans calibrage",
        detail:
          "La qualité de l’extraction dépend de la régularité de vos documents. On calibre sur vos pièces réelles et on conserve une relecture sur les champs critiques.",
      },
    ],
    liees: [
      "ia-gestion-documents",
      "automatisation-ia-workflow-metier",
      "ia-cabinet-comptable-conseil",
    ],
  },
  {
    id: "automatiser-service-client-ia",
    cat: "implementation",
    q: "Comment confier une partie du service client à l’IA\u202f?",
    reponse: [
      "Oui, en commençant par le premier niveau. L’IA répond instantanément aux questions récurrentes, qualifie et route les demandes entrantes, rédige des brouillons de réponse que vos agents valident, et assure une présence hors horaires. Les cas complexes ou sensibles continuent d’être traités par vos équipes, avec l’IA en support : le but n’est pas de supprimer l’humain mais de le décharger du répétitif.",
      "Le point de vigilance, c’est la fiabilité des réponses. L’assistant travaille en recherche-réponse sur vos propres documents : il puise dans votre base de connaissances et cite ses sources. Quand l’information n’y figure pas, il le dit et propose un relais humain plutôt que de combler le vide. Les règles d’escalade — transfert à un agent, ouverture d’un ticket, collecte du contact pour rappel — sont fixées au cadrage, pas découvertes après coup.",
      "On ne branche pas tous les canaux d’un coup. On démarre sur un périmètre mesurable, un type de demandes récurrentes, puis on étend au site, à Slack, à Teams ou à la messagerie une fois la qualité des réponses vérifiée sur des cas réels.",
    ],
    points: [
      "Réponse immédiate aux demandes récurrentes, hors horaires comprise",
      "Tri, routage et brouillons de réponse validés par vos agents",
      "Réponses puisées dans vos documents, avec citation de la source",
      "Règles d’escalade vers un humain fixées dès le cadrage",
      "Déploiement canal par canal, en partant d’un périmètre mesurable",
    ],
    chiffres: [
      {
        valeur: "24/7",
        legende: "réponses disponibles",
      },
      {
        valeur: "100 %",
        legende: "réponses sourcées",
      },
    ],
    etapes: [
      {
        titre: "Cadrage des demandes réelles",
        detail:
          "On part des questions effectivement posées en SAV ou au support, on repère les sources documentaires à indexer et les moments où l’assistant doit passer la main.",
      },
      {
        titre: "Construction du moteur de recherche-réponse",
        detail:
          "Indexation de vos documents, montage de la base de connaissances, réglage des garde-fous et du ton des réponses. L’assistant ne répond que sur ce corpus.",
      },
      {
        titre: "Branchement sur un premier canal",
        detail:
          "Connexion au site, à Slack, à Teams ou à la messagerie visée, avec routage des demandes vers votre outil de ticketing ou votre CRM. Un canal à la fois.",
      },
      {
        titre: "Suivi conversationnel et enrichissement",
        detail:
          "On relit les échanges, on repère les réponses ratées et on complète la base pour réduire les escalades évitables, avant d’ouvrir le canal suivant.",
      },
    ],
    nuances: [
      {
        titre: "Ce n’est pas la suppression de votre service client",
        detail:
          "L’IA absorbe le niveau 1 et le répétitif. Les cas complexes, les réclamations et les sujets sensibles restent traités par vos agents, mieux préparés.",
      },
      {
        titre: "Ce n’est pas un chatbot générique",
        detail:
          "L’assistant répond à partir de vos procédures et de vos fiches produits, pas d’un savoir général. Il cite ses sources et signale ce qu’il ne sait pas.",
      },
      {
        titre: "Ce n’est pas un déploiement tout ou rien",
        detail:
          "On valide la qualité sur un type de demandes avant d’élargir. Un même moteur de connaissances alimente ensuite tous les canaux, donc une seule base à maintenir.",
      },
    ],
    liees: [
      "chatbot-ia-entreprise",
      "ia-hallucinations-fiabilite",
      "automatisation-ia-workflow-metier",
    ],
  },
  {
    id: "ia-gestion-documents",
    cat: "implementation",
    q: "Comment l’IA gère et exploite mes documents\u00a0?",
    reponse: [
      "L’IA fait trois choses sur vos documents : elle les lit, elle les classe, et elle vous permet de les interroger. Concrètement, elle extrait les informations clés de vos PDF, e-mails, contrats et rapports, les rattache au bon dossier, et vous laisse poser une question en langage naturel — « retrouve la clause de résiliation » — pour obtenir le passage pertinent avec le document source cité. Une masse de fichiers dispersés redevient une connaissance exploitable.",
      "La recherche se fait par le sens et non par mot-clé exact : vous retrouvez la bonne clause sans savoir dans quel fichier elle se trouve ni comment elle est formulée. Les documents scannés passent par une étape de reconnaissance de texte avant extraction, à valider sur vos cas réels.",
      "Côté confidentialité, votre corpus sert uniquement à votre solution : ni les contrats, ni les pièces extraites, ni les index sémantiques ne sont réutilisés pour entraîner un service tiers. Les accès aux documents sensibles sont journalisés, et une validation humaine reste prévue sur les sorties à enjeu.",
    ],
    points: [
      "Lecture, classement et extraction automatiques des pièces entrantes",
      "Interrogation de vos archives en langage naturel, source citée",
      "PDF, documents bureautiques et e-mails ; scans via reconnaissance de texte",
      "Corpus jamais réutilisé pour entraîner un service tiers",
      "Validation humaine conservée sur les sorties sensibles",
    ],
    chiffres: [
      {
        valeur: "0",
        legende: "ressaisie des pièces lues",
      },
      {
        valeur: "2",
        legende: "flux : production et lecture",
      },
    ],
    etapes: [
      {
        titre: "Cadrage des types de documents",
        detail:
          "On identifie les documents à produire et à lire, leurs modèles, leurs champs et les sources de données métier à mobiliser. Un type de document pour commencer.",
      },
      {
        titre: "Construction de la génération et de l’extraction",
        detail:
          "On développe les modèles de production assistée et les pipelines d’extraction, avec un schéma de sortie calibré sur vos documents réels, pas sur des exemples types.",
      },
      {
        titre: "Indexation du corpus et mise en production",
        detail:
          "Votre corpus est indexé pour la recherche sémantique, les flux sont déployés dans vos outils, avec validation humaine sur les sorties sensibles.",
      },
      {
        titre: "Calibrage continu",
        detail:
          "On affine les modèles, les règles d’extraction et la pertinence de la recherche au fil de vos documents et de vos retours, puis on étend à d’autres types de pièces.",
      },
    ],
    nuances: [
      {
        titre: "Ce n’est pas une GED de plus",
        detail:
          "On ne remplace pas votre système de classement : on lit, on extrait et on indexe ce que vous stockez déjà, là où vos équipes rangent leurs fichiers aujourd’hui.",
      },
      {
        titre: "Ce n’est pas de la recherche par mot-clé",
        detail:
          "Le moteur retrouve les passages par le sens et cite les documents d’origine. Vous n’avez pas besoin de connaître le terme exact employé dans le contrat.",
      },
      {
        titre: "Ce n’est pas un volume minimum obligatoire",
        detail:
          "La génération assistée est utile dès que vous produisez régulièrement les mêmes documents. La recherche sémantique, elle, prend sa valeur sur quelques centaines de pièces archivées.",
      },
    ],
    liees: [
      "automatiser-facturation-ia",
      "implementation-ia-sur-mesure",
      "confidentialite-projet-ia",
    ],
  },
  {
    id: "ia-reporting-analyse-donnees",
    cat: "implementation",
    q: "L’IA peut-elle préparer mes tableaux de bord et mes analyses\u202f?",
    reponse: [
      "Oui — l’IA agrège vos données, produit les synthèses, et vous rend du temps pour décider. Elle va chercher les chiffres là où ils vivent (ERP, CRM, tableurs, outils métier), les consolide, rédige des tableaux de bord commentés en langage clair, repère les tendances et signale les anomalies : dérive de coût, erreur de stock, écart inhabituel. Vous passez moins de temps à compiler et plus à arbitrer.",
      "Les analyses restent vérifiables. On garde la traçabilité des sources derrière chaque chiffre, et les conclusions passent par un contrôle humain avant diffusion : un rapport commenté par une IA n’est pas une décision, c’est une matière première à décision.",
      "Le déploiement suit le même principe que nos autres automatisations. On part d’un indicateur que vous suivez aujourd’hui à la main, on l’automatise, on vérifie que le chiffre produit correspond à celui que vous obteniez, puis on étend au reste du tableau de bord. Le gain se mesure sur le temps récupéré par étape et le volume traité, pas sur un pourcentage annoncé d’avance.",
    ],
    points: [
      "Consolidation automatique des chiffres dispersés dans vos outils",
      "Tableaux de bord commentés en langage clair, mis à jour seuls",
      "Tendances et anomalies signalées avant qu’elles ne coûtent",
      "Traçabilité des sources et relecture humaine des conclusions",
      "On automatise d’abord un indicateur, puis on étend",
    ],
    chiffres: [
      {
        valeur: "3-6",
        legende: "flux enchaînés par projet",
      },
    ],
    etapes: [
      {
        titre: "Cadrage des indicateurs",
        detail:
          "On repère ce que vous suivez réellement, souvent dans un tableur, et on chiffre le temps passé chaque semaine à le compiler à la main.",
      },
      {
        titre: "Branchement sur les sources",
        detail:
          "On connecte l’ERP, le CRM, les tableurs et les outils métier concernés par API ou connecteurs, en conservant la trace de l’origine de chaque chiffre.",
      },
      {
        titre: "Premier tableau de bord en production",
        detail:
          "On met en service un périmètre restreint et on compare, pendant quelques cycles, le chiffre automatisé à celui que vous produisiez manuellement.",
      },
      {
        titre: "Mesure puis extension",
        detail:
          "Une fois l’écart nul et le temps gagné constaté, on ouvre les indicateurs suivants : analyse client, prévisions, détection d’anomalies.",
      },
    ],
    nuances: [
      {
        titre: "Ce n’est pas un outil de BI de plus",
        detail:
          "On se branche sur vos sources actuelles pour produire des synthèses commentées. Si vous avez déjà un outil de reporting, l’IA s’ajoute par-dessus plutôt qu’à la place.",
      },
      {
        titre: "Ce n’est pas une décision automatisée",
        detail:
          "L’IA rédige l’analyse et signale l’anomalie ; l’arbitrage reste humain. Les conclusions sont relues avant d’être diffusées à un comité ou à un client.",
      },
      {
        titre: "Ce n’est pas conditionné à des données propres",
        detail:
          "On travaille sur vos données telles qu’elles sont, tableurs bricolés compris. Si une source n’est pas exploitable en l’état, c’est un constat du cadrage, pas un pré-requis.",
      },
    ],
    liees: ["automatisation-ia-workflow-metier", "roi-mesurer", "ia-hallucinations-fiabilite"],
  },
  {
    id: "chatgpt-copilot-gemini-choisir",
    cat: "general",
    q: "ChatGPT, Copilot, Gemini, Claude\u00a0: lequel choisir pour mon entreprise\u00a0?",
    reponse: [
      "Il n’existe pas de meilleur outil dans l’absolu, et il faut se méfier de qui vous l’affirme. Le bon choix dépend de 3 éléments : les usages réels de vos équipes, la suite bureautique que vous utilisez déjà, et vos contraintes de confidentialité.",
      "La logique d’écosystème pèse souvent plus lourd que les performances brutes. Copilot vit dans l’environnement Microsoft et travaille au plus près de vos fichiers et de votre messagerie ; Gemini fait de même côté Google ; ChatGPT et Claude s’emploient surtout comme assistants autonomes, solides sur le raisonnement, l’analyse de documents et la rédaction. Si toute votre entreprise est déjà sur une suite, commencer par l’assistant qui s’y intègre évite des mois de friction inutile.",
      "Axion-IA.com est indépendant des éditeurs : la recommandation vient de votre contexte, jamais d’un partenariat commercial. Et la meilleure décision se prend après avoir essayé, sur vos propres dossiers, ce que chacun donne vraiment — en journée de coaching IA de 7 à 8 heures, ou en formation collective de 2 à 15 participants.",
    ],
    points: [
      "Aucun outil n’est meilleur dans l’absolu : tout dépend du contexte",
      "Trois critères : usages réels, suite bureautique en place, confidentialité",
      "Copilot côté Microsoft, Gemini côté Google, ChatGPT et Claude autonomes",
      "L’intégration à l’existant évite des mois de friction",
      "Axion-IA.com est indépendant des éditeurs, sans partenariat commercial",
    ],
    chiffres: [
      {
        valeur: "3",
        legende: "critères qui décident",
      },
      {
        valeur: "7-8 h",
        legende: "journée de coaching IA",
      },
      {
        valeur: "2-15",
        legende: "participants en formation",
      },
    ],
    etapes: [
      {
        titre: "Partir des usages réels",
        detail:
          "Lister ce que vos équipes font vraiment chaque semaine : rédaction, synthèse, recherche, analyse de fichiers. Le besoin dominant oriente le choix mieux qu’un comparatif.",
      },
      {
        titre: "Regarder votre suite bureautique",
        detail:
          "Si tout passe déjà par Microsoft ou par Google, l’assistant intégré à cette suite part avec un avantage de terrain considérable sur ses concurrents.",
      },
      {
        titre: "Trancher la question des données",
        detail:
          "Vérifier la formule retenue, l’engagement de non-entraînement sur vos données et ce que vos équipes ont le droit de saisir. Ce critère élimine plus d’options que la performance.",
      },
      {
        titre: "Essayer sur vos propres dossiers",
        detail:
          "Une prise en main sur vos vrais documents révèle en quelques heures ce qu’aucun banc d’essai publié ne montrera jamais.",
      },
    ],
    nuances: [
      {
        titre: "Ce n’est pas un choix définitif",
        detail:
          "Rien n’oblige à standardiser toute l’entreprise sur un seul assistant, ni à s’y tenir indéfiniment. Les positions changent vite entre éditeurs.",
      },
      {
        titre: "Le comparatif de fonctionnalités n’est pas le bon angle",
        detail:
          "Les listes de fonctions se ressemblent et vieillissent en quelques semaines. Ce qui compte, c’est ce que vos équipes utiliseront réellement lundi matin.",
      },
    ],
    liees: ["chatgpt-vs-claude", "ia-gratuite-vs-payante", "outils-ia"],
  },
  {
    id: "ia-gratuite-vs-payante",
    cat: "general",
    q: "Les versions gratuites d’IA suffisent-elles ou faut-il payer\u00a0?",
    reponse: [
      "Pour découvrir, les versions gratuites suffisent largement. Pour un usage professionnel régulier, elles montrent vite leurs limites — et pas celles qu’on imagine.",
      "Le vrai sujet n’est pas la puissance du modèle, c’est la confidentialité. Sur les offres grand public gratuites, vos échanges peuvent être réutilisés pour améliorer les modèles ; sur les formules professionnelles et les accès API, les principaux fournisseurs s’engagent à ne pas s’entraîner sur vos données. Dès qu’un salarié colle un contrat, un fichier client ou un tableau de résultats dans un assistant, la question cesse d’être théorique. S’y ajoutent des limites d’usage plus hautes, des modèles plus performants et l’intégration à vos outils existants.",
      "Ramené au temps gagné sur une seule tâche récurrente, la licence d’un collaborateur se rentabilise vite. L’erreur classique n’est donc pas de payer trop tôt : c’est de payer sans configurer la confidentialité et sans expliquer aux équipes ce qu’elles ont le droit de saisir. Le paramétrage et les règles d’usage font davantage pour votre sécurité que le niveau de licence.",
    ],
    points: [
      "Gratuit : très bien pour découvrir et se faire une opinion",
      "Payant : la vraie différence porte sur la confidentialité des données",
      "Offres pro et API : engagement de non-entraînement sur vos données",
      "S’y ajoutent limites d’usage plus hautes et intégration aux outils",
      "Payer sans configurer ni former ne protège de rien",
    ],
    chiffres: [],
    etapes: [],
    nuances: [
      {
        titre: "Une licence ne rend pas l’usage conforme",
        detail:
          "La conformité RGPD dépend de ce que vos équipes saisissent et de la configuration retenue, pas de la ligne qui figure sur votre facture.",
      },
      {
        titre: "Ce n’est pas tout ou rien",
        detail:
          "Équiper d’abord les postes qui traitent des données sensibles ou de gros volumes suffit souvent. Inutile de basculer toute l’entreprise d’un seul coup.",
      },
    ],
    liees: [
      "ia-donnees-entrainement-confidentialite",
      "chatgpt-copilot-gemini-choisir",
      "securite-donnees-ia",
    ],
  },
  {
    id: "ia-droit-auteur-contenu",
    cat: "process",
    q: "Puis-je utiliser commercialement le contenu généré par IA\u00a0?",
    reponse: [
      "Oui dans la plupart des cas, mais la protection ne suit pas automatiquement. Les principaux outils autorisent l’usage commercial des contenus que vous générez — cela se vérifie dans leurs conditions du moment, qui évoluent. En revanche, en France comme dans l’Union européenne, le droit d’auteur suppose une création originale portant l’empreinte d’une personne : un contenu purement généré, sans apport humain, n’est pas automatiquement protégé.",
      "Deux points de vigilance en découlent. Un contenu non protégé peut être repris librement par un concurrent, ce qui compte pour une signature éditoriale, un slogan ou un visuel de marque. Et une sortie trop proche d’une œuvre existante — style reconnaissable, composition, formulation — reste une prise de risque, même si l’outil ne l’a pas signalée.",
      "Trois réflexes suffisent le plus souvent : relire et réécrire pour y mettre votre valeur ajoutée, vérifier les ressemblances sur les contenus exposés publiquement, et informer le lecteur quand la loi l’exige — l’AI Act prévoit cette transparence à l’article 50. Pour un enjeu contractuel ou de marque, la question se tranche avec votre conseil.",
    ],
    points: [
      "Usage commercial généralement autorisé, à vérifier dans les conditions du moment",
      "Un contenu purement généré n’est pas automatiquement protégé",
      "Ce qui n’est pas protégé peut être repris par un concurrent",
      "Vigilance sur les ressemblances avec des œuvres existantes",
      "Transparence sur les contenus générés : AI Act, article 50",
    ],
    chiffres: [
      {
        valeur: "3",
        legende: "réflexes avant publication",
      },
      {
        valeur: "art. 50",
        legende: "transparence AI Act",
      },
      {
        valeur: "UE",
        legende: "cadre juridique de référence",
      },
    ],
    etapes: [],
    nuances: [
      {
        titre: "Usage commercial et droit d’auteur sont deux questions",
        detail:
          "Pouvoir exploiter un contenu ne signifie pas en détenir un monopole. Les conditions de l’outil règlent la première question, le droit règle la seconde.",
      },
      {
        titre: "Ne pas se fier aux conditions d’hier",
        detail:
          "Les conditions d’utilisation des éditeurs changent régulièrement. Elles se relisent au moment où vous industrialisez un usage, pas une fois pour toutes.",
      },
      {
        titre: "Cette page n’est pas un avis juridique",
        detail:
          "Le droit d’auteur appliqué à l’IA évolue vite et les décisions varient selon les pays. Les arbitrages engageants se prennent avec votre conseil.",
      },
    ],
    liees: ["ia-donnees-entrainement-confidentialite", "ai-act-2026", "ia-biais-objectivite"],
  },
  {
    id: "ia-biais-objectivite",
    cat: "general",
    q: "L’IA est-elle objective ou peut-elle être biaisée\u00a0?",
    reponse: [
      "Non, l’IA n’est pas objective, et mieux vaut le savoir avant de s’en servir. Un modèle reflète les données sur lesquelles il a été entraîné : il en reprend les angles morts, les stéréotypes et les déséquilibres, sans jamais signaler qu’il le fait. Il ne fabrique pas ses biais, il les hérite — puis les reformule dans une prose fluide et assurée, ce qui les rend d’autant plus difficiles à repérer.",
      "Pour un usage professionnel, cela impose des garde-fous simples. Vérifier les sorties sur les sujets sensibles : recrutement, évaluation, juridique, crédit, tarification. Ne jamais déléguer une décision qui affecte une personne — l’IA prépare, l’humain tranche et assume. Documenter les usages, pour pouvoir expliquer plus tard comment une décision a été prise. Sur l’évaluation des personnes, le cadre réglementaire européen se durcit d’ailleurs nettement.",
      "Bien encadrée, l’IA est un excellent assistant d’analyse et de rédaction. Elle ne doit jamais devenir un juge automatique. Axion-IA.com pose ces règles avec vos équipes au moment de la mise en place, pas après le premier incident.",
    ],
    points: [
      "Un modèle hérite des biais présents dans ses données d’entraînement",
      "Le style assuré rend ces biais nettement plus difficiles à repérer",
      "Vérification systématique sur RH, juridique, crédit, tarification",
      "L’IA prépare la décision ; l’humain la tranche et l’assume",
      "Documenter les usages pour pouvoir les expliquer ensuite",
    ],
    chiffres: [],
    etapes: [],
    nuances: [
      {
        titre: "Ce n’est pas le défaut d’un éditeur en particulier",
        detail:
          "Tous les modèles apprennent sur des données produites par des humains. Changer d’outil déplace le biais, il ne le supprime pas.",
      },
      {
        titre: "Ce n’est pas parce que c’est chiffré que c’est neutre",
        detail:
          "Un score ou un classement produit par une IA paraît objectif. Il porte pourtant exactement les mêmes partis pris que le texte qui l’accompagne.",
      },
      {
        titre: "Ce n’est pas une raison de s’en priver",
        detail:
          "Un humain pressé a lui aussi ses biais, et ils sont moins traçables. L’enjeu est d’encadrer l’usage et de le documenter, pas de renoncer à l’outil.",
      },
    ],
    liees: ["ia-hallucinations-fiabilite", "risques-ia-entreprise", "ai-act-2026"],
  },
  {
    id: "ia-donnees-entrainement-confidentialite",
    cat: "process",
    q: "Mes données servent-elles à entraîner l’IA\u00a0?",
    reponse: [
      "Cela dépend entièrement de l’offre utilisée, et c’est le premier réglage à vérifier. Sur les formules grand public gratuites, les conversations peuvent être réutilisées pour améliorer les modèles, parfois par défaut. Sur les offres professionnelles et les accès par API, les conditions prévoient généralement l’inverse — mais elles varient d’un éditeur à l’autre et changent au fil des versions : elles se lisent au moment du déploiement, pas une fois pour toutes.",
      "La vérification tient en trois temps. Identifier précisément l’offre et le compte réellement utilisés. Ouvrir les paramètres de confidentialité pour désactiver ce qui doit l’être. Puis inscrire la règle retenue dans le cadre du projet. Lorsque Axion-IA.com traite des données personnelles pour votre compte, un accord de sous-traitance au titre de l’article 28 du RGPD précise ce qui est fait des données.",
      "C’est un point passé en revue systématiquement au cadrage : le choix de l’outil se fait aussi sur ce critère, et l’hébergement des solutions déployées reste européen par défaut.",
    ],
    points: [
      "Tout dépend de l’offre : grand public gratuite, professionnelle ou API",
      "Les conditions varient selon l’éditeur et changent au fil des versions",
      "Le réglage se vérifie compte par compte, pas au niveau de l’entreprise",
      "Configuration retenue inscrite dans le cadre du projet",
      "Hébergement des solutions déployées européen par défaut",
    ],
    chiffres: [
      {
        valeur: "3",
        legende: "points à vérifier",
      },
      {
        valeur: "art. 28",
        legende: "cadre RGPD de sous-traitance",
      },
      {
        valeur: "UE",
        legende: "hébergement par défaut",
      },
    ],
    etapes: [
      {
        titre: "Identifier l’offre réellement utilisée",
        detail:
          "Compte personnel gratuit, formule professionnelle ou accès par API : ce n’est pas le même régime, et les équipes mélangent souvent les trois sans le savoir.",
      },
      {
        titre: "Régler les paramètres du compte",
        detail:
          "La plupart des offres exposent un réglage d’entraînement ou d’historique. Il se vérifie compte par compte, à la mise en service puis lors des changements de version.",
      },
      {
        titre: "Écrire la règle plutôt que la supposer",
        detail:
          "La configuration retenue est consignée dans le cadre du projet, avec un accord de sous-traitance RGPD dès que des données personnelles sont concernées.",
      },
    ],
    nuances: [
      {
        titre: "Payer ne suffit pas",
        detail:
          "Une offre professionnelle mal configurée reste mal configurée. Le réglage se constate sur le compte, pas sur la facture.",
      },
      {
        titre: "Ce n’est pas un engagement d’Axion-IA.com sur des outils tiers",
        detail:
          "Les conditions des éditeurs leur appartiennent et évoluent. Ce qu’Axion-IA.com apporte, c’est de les vérifier au cadrage et de vous dire précisément ce qu’elles prévoient.",
      },
      {
        titre: "Entraînement et confidentialité ne se confondent pas",
        detail:
          "Même sans réutilisation pour l’entraînement, vos données transitent chez un prestataire. La question du lieu de traitement et du cadre de transfert reste entière.",
      },
    ],
    liees: ["securite-donnees-ia", "ia-gratuite-vs-payante", "confidentialite-projet-ia"],
  },
  {
    id: "erreurs-eviter-projet-ia",
    cat: "process",
    q: "Quelles erreurs éviter quand on se lance dans l’IA\u00a0?",
    reponse: [
      "Cinq erreurs reviennent presque toujours : vouloir tout automatiser d’un coup, choisir l’outil avant d’avoir défini le besoin, négliger la confidentialité des données, déployer sans former les équipes, et ne jamais mesurer ce que le projet a rapporté. Elles ont un point commun : elles font démarrer le projet par la technologie au lieu du travail réel.",
      "La méthode inverse paraît plus lente sur le papier et se révèle bien plus rapide en pratique. On part d’un cas concret à fort impact, on prouve le gain sur vos propres données, on sécurise le cadre, on embarque les équipes, puis on étend à d’autres process. Sur une journée de cartographie terrain, 3 à 5 process candidats suffisent à repérer les deux ou trois qui méritent vraiment un déploiement.",
      "Un dernier réflexe : distinguer l’outil de l’usage. Une licence souscrite pour toute la structure, sans référent, sans règle de relecture et sans cas d’usage identifié, ne produit pas d’IA dans l’entreprise — il produit une ligne de dépense.",
    ],
    points: [
      "Tout automatiser d’un coup : le piège le plus coûteux",
      "Choisir l’outil avant le besoin, c’est partir à l’envers",
      "Confidentialité et formation ne sont pas des options de fin de projet",
      "Un projet non mesuré ne se défend pas au budget suivant",
      "Une licence sans référent ni cas d’usage n’est qu’une dépense",
    ],
    chiffres: [
      {
        valeur: "5",
        legende: "erreurs les plus fréquentes",
      },
      {
        valeur: "3-5",
        legende: "process passés en revue",
      },
      {
        valeur: "1",
        legende: "cas d’usage pour démarrer",
      },
    ],
    etapes: [
      {
        titre: "Partir d’un cas concret",
        detail:
          "Un process chronophage, documenté, avec un responsable identifié. Pas une ambition générale d’utiliser davantage l’IA.",
      },
      {
        titre: "Prouver le gain sur vos données",
        detail:
          "Démonstration sur vos vrais documents et chiffrage du temps gagné, avant tout déploiement à l’échelle.",
      },
      {
        titre: "Sécuriser le cadre",
        detail:
          "Outil choisi en connaissance de ses conditions de traitement des données, règles de relecture écrites, hébergement arbitré selon la sensibilité.",
      },
      {
        titre: "Embarquer puis étendre",
        detail:
          "Former les personnes concernées, mesurer le résultat sur les indicateurs convenus, et seulement ensuite passer au process suivant.",
      },
    ],
    nuances: [
      {
        titre: "Commencer petit n’est pas manquer d’ambition",
        detail:
          "Un premier cas prouvé finance et légitime les suivants. Un grand programme non prouvé s’arrête au premier arbitrage budgétaire.",
      },
      {
        titre: "Ce n’est pas un sujet d’informaticiens",
        detail:
          "Les process les plus rentables à automatiser sont administratifs et commerciaux. Ils se cartographient avec celles et ceux qui les exécutent.",
      },
      {
        titre: "Un pilote réussi n’est pas un déploiement",
        detail:
          "Passer de la démonstration à la production suppose du cadrage technique, des tests utilisateurs et un déploiement progressif. C’est une étape à part entière.",
      },
    ],
    liees: ["comment-commencer", "roi-mesurer", "qui-pilote-ia-entreprise"],
  },
  {
    id: "qui-pilote-ia-entreprise",
    cat: "process",
    q: "Qui doit piloter l’IA dans l’entreprise\u00a0?",
    reponse: [
      "Trois rôles, et surtout pas un service informatique dédié. La direction donne la vision et arbitre les priorités. Un référent métier motivé — le « champion » interne — porte l’usage au quotidien et sert de premier recours pour ses collègues. Un accompagnement externe apporte le cadrage et la montée en compétence, le temps que l’autonomie s’installe.",
      "Dans les TPE, PME, associations et collectivités, c’est souvent le dirigeant lui-même qui impulse, et c’est une bonne nouvelle : les décisions se prennent vite. L’essentiel tient alors en deux conditions. Un sponsor clairement identifié à la direction, parce qu’un projet IA sans arbitre s’enlise dès qu’il touche à un process partagé entre plusieurs services. Et un premier cas d’usage concret, parce que rien n’embarque une équipe comme un collègue qui gagne des heures chaque semaine.",
      "Le référent n’a pas besoin d’être technicien. Il doit connaître le process, avoir envie d’essayer, et disposer de temps reconnu pour le faire. Une journée de cartographie terrain suffit généralement à désigner les bons candidats et à fixer le premier périmètre.",
    ],
    points: [
      "Trois rôles : direction, référent métier, accompagnement externe",
      "Aucun service informatique dédié n’est nécessaire",
      "Un sponsor clairement identifié à la direction pour arbitrer",
      "Un référent qui connaît le process, pas forcément un technicien",
      "Un premier cas d’usage concret pour embarquer l’équipe",
    ],
    chiffres: [
      {
        valeur: "3",
        legende: "rôles à réunir",
      },
      {
        valeur: "1",
        legende: "sponsor à la direction",
      },
      {
        valeur: "1 jour",
        legende: "pour cadrer le premier cas",
      },
    ],
    etapes: [],
    nuances: [
      {
        titre: "Ce n’est pas un poste à créer",
        detail:
          "Dans une PME, le référent consacre quelques heures par semaine à ce rôle. Il ne change pas de métier, il gagne une responsabilité reconnue.",
      },
      {
        titre: "Ce n’est pas un sujet réservé à l’informatique",
        detail:
          "Les gains les plus rapides sont administratifs et commerciaux. Un pilotage exclusivement technique passe à côté des process qui coûtent le plus cher.",
      },
      {
        titre: "Un comité ne remplace pas un sponsor",
        detail:
          "Multiplier les instances ralentit l’arbitrage. Une personne qui décide et un référent qui fait suffisent largement pour démarrer.",
      },
    ],
    liees: ["former-equipes-ia", "comment-commencer", "erreurs-eviter-projet-ia"],
  },
  {
    id: "audit-ia-tpe-pme",
    cat: "audit",
    q: "Quel audit IA pour une TPE, une PME, une association ou une collectivité\u00a0?",
    reponse: [
      "Cela dépend surtout de votre effectif.",
      "Dans tous les cas, vous repartez avec une feuille de route priorisée et chiffrée, calibrée sur votre taille et votre secteur — pas un rapport théorique. Un premier échange permet de choisir le bon niveau, avant le devis : c’est le point de départ le plus sûr pour démarrer l’IA sans se disperser.",
    ],
    points: ["Un premier échange fixe le bon niveau, avant le devis"],
    chiffres: [
      {
        valeur: "1-19",
        legende: "salariés pour l’audit TPE",
      },
      {
        valeur: "2-4",
        legende: "services en Stratégique PME",
      },
    ],
    etapes: [
      {
        titre: "Le premier échange",
        detail:
          "Un échange court pour décrire votre contexte et votre périmètre prioritaire. C’est là que se choisit le niveau d’audit adapté à votre taille.",
      },
    ],
    nuances: [
      {
        titre: "Ce n’est pas réservé aux entreprises déjà équipées",
        detail:
          "Beaucoup d’audits partent d’une entreprise qui n’utilise l’IA nulle part. L’objectif est précisément de dire par où commencer, et avec quoi.",
      },
      {
        titre: "Ce n’est pas une formation",
        detail:
          "L’audit cartographie et priorise ; il ne fait pas monter vos équipes en compétence. C’est l’objet des formations collectives ou du coaching IA, souvent en suite d’audit.",
      },
      {
        titre: "Ce n’est pas un forfait unique",
        detail:
          "Quatre niveaux existent selon la taille et le périmètre. L’audit d’une TPE et celui d’une PME multi-services ne mobilisent pas le même travail.",
      },
    ],
    liees: ["audit-ia-definition", "cout-audit-ia-entreprise", "premier-diagnostic-ia"],
  },
  {
    id: "audit-maturite-ia-entreprise",
    cat: "audit",
    q: "Qu’est-ce qu’un audit de maturité IA d’entreprise\u00a0?",
    reponse: [
      "C’est l’évaluation de votre point de départ, avant toute décision d’investissement. Un audit de maturité IA regarde cinq choses : les outils d’IA déjà utilisés dans l’entreprise, y compris les usages informels que personne n’a déclarés ; le niveau réel des équipes ; la qualité et l’accessibilité de vos données ; les processus automatisables ; et votre conformité, RGPD comme AI Act 2026.",
      "Il en sort une photographie objective de votre situation et les prochaines étapes prioritaires. L’intérêt est d’éviter deux erreurs symétriques : investir dans des outils que personne n’utilisera parce que le niveau des équipes n’y est pas, ou lancer une automatisation sur des données trop dispersées pour être exploitables.",
      "Chez Axion-IA.com, cette évaluation n’est pas une prestation séparée : elle constitue la première phase de l’audit IA, quel que soit le niveau retenu. Les entretiens terrain et la collecte documentaire servent d’abord à situer votre maturité, avant de scorer les opportunités par ROI estimé et complexité technique. Un échange, en visio ou par téléphone, gratuit, permet de dimensionner le périmètre à couvrir.",
    ],
    points: [
      "Cinq dimensions : outils en place, niveau des équipes, données, processus, conformité",
      "Les usages informels comptent autant que les outils officiels",
      "Une photographie objective de votre point de départ, pas un classement",
      "Évite d’investir dans des outils que personne n’utilisera",
      "Première phase de l’audit IA Axion-IA.com, pas une prestation séparée",
    ],
    chiffres: [
      {
        valeur: "5",
        legende: "dimensions évaluées",
      },
      {
        valeur: "2026",
        legende: "AI Act pris en compte",
      },
      {
        valeur: "4",
        legende: "niveaux d’audit possibles",
      },
    ],
    etapes: [],
    nuances: [
      {
        titre: "Ce n’est pas un score de vanité",
        detail:
          "L’intérêt n’est pas de recevoir une note mais de savoir quelle étape est bloquante : les données, les compétences ou la conformité.",
      },
      {
        titre: "Ce n’est pas une question de taille",
        detail:
          "Une TPE a une maturité IA comme une organisation à plusieurs sites. L’audit sur place d’une journée couvre exactement ce même terrain, à l’échelle d’une petite structure.",
      },
      {
        titre: "Ce n’est pas une prestation distincte",
        detail:
          "L’évaluation de maturité est intégrée à la première phase de chaque audit IA Axion-IA.com. Il n’y a pas de format « maturité » à commander séparément.",
      },
    ],
    liees: ["audit-ia-definition", "premier-diagnostic-ia", "qui-pilote-ia-entreprise"],
  },
  {
    id: "cout-audit-ia-entreprise",
    cat: "audit",
    q: "Combien coûte un audit IA pour une entreprise\u00a0?",
    reponse: [
      "Les audits sont chiffrés sur devis, selon la taille et le périmètre, sans prix caché.",
      "Ce qui fait varier le montant, ce n’est pas votre effectif en soi mais le périmètre réel : le nombre de services cartographiés, le nombre d’entretiens terrain, la profondeur des livrables, et la présence ou non d’un volet gouvernance. Un département simple traité à distance et un groupe multi-BU ne mobilisent pas le même travail.",
      "Pour les organisations très étendues, une phase de cadrage précède le devis afin de figer le périmètre.",
    ],
    points: [
      "Les audits sont chiffrés sur devis, selon la taille et le périmètre",
      "Audit sur place pour une TPE : une journée dans vos locaux",
      "Audit Ciblé : un département",
      "Audits Stratégiques PME et multi-sites : plusieurs services ou BU",
    ],
    chiffres: [
      {
        valeur: "4",
        legende: "niveaux tarifés",
      },
    ],
    etapes: [],
    nuances: [
      {
        titre: "Ce n’est pas un forfait unique",
        detail:
          "Quatre niveaux existent, du format TPE d’une journée à l’audit transverse multi-BU. Un montant annoncé sans périmètre défini ne veut rien dire.",
      },
      {
        titre: "Un tarif d’entrée n’est pas le prix final",
        detail:
          "Les prix d’audit s’affichent comme un plancher. Le devis, lui, est ferme : il fixe le périmètre, les entretiens et les livrables avant signature.",
      },
      {
        titre: "Le prix ne dépend pas que de votre effectif",
        detail:
          "Un département avec des intégrations techniques lourdes demande plus de travail qu’un périmètre simple traité à distance, à effectif égal. C’est la complexité qui compte.",
      },
    ],
    liees: ["tarifs-publics-transparents", "aides-subventions-ia", "audit-ia-definition"],
  },
  {
    id: "premier-diagnostic-ia",
    cat: "audit",
    q: "Comment se passe le premier échange avec Axion-IA.com\u00a0?",
    reponse: [
      "Tout commence par un échange, en visio ou par téléphone, gratuit : vous décrivez votre activité, vos irritants et vos objectifs, et on détermine ensemble le niveau adapté. L’analyse elle-même, c’est l’audit IA — une prestation à part entière, avec livrable écrit.",
      "Il se déroule ensuite en trois temps. On repère les tâches chronophages automatisables et on teste l’IA en direct sur deux ou trois de vos vrais cas, jamais sur une démonstration générique. On identifie enfin les cas d’usage à fort impact pour démarrer vite, chacun scoré par ROI estimé et complexité technique.",
      "Vous ressortez avec des actions concrètes et un ordre de priorité clair, pas une liste de bonnes intentions : ce qui s’active tout de suite, ce qui peut attendre, ce qu’il vaut mieux abandonner.",
    ],
    points: [
      "Un premier échange d’abord, pour caler le périmètre et le niveau",
      "L’analyse elle-même, c’est l’audit IA — une prestation à part entière",
      "Observation des processus réels, y compris les procédures orales",
      "2 à 3 cas d’usage à fort impact testés en direct sur vos vrais dossiers",
      "En sortie : des actions classées par priorité, ROI et complexité",
    ],
    chiffres: [
      {
        valeur: "3",
        legende: "temps de l’audit",
      },
      {
        valeur: "2-3",
        legende: "cas d’usage prioritaires",
      },
    ],
    etapes: [
      {
        titre: "Le premier échange",
        detail:
          "Vous décrivez votre activité, vos irritants et vos objectifs. On en déduit le périmètre prioritaire et le niveau d’audit adapté à votre taille.",
      },
      {
        titre: "L’observation du terrain",
        detail:
          "Entretiens et observation de vos processus et outils tels qu’ils fonctionnent vraiment, y compris les procédures orales qui ne sont écrites nulle part.",
      },
      {
        titre: "Les tests sur vos vrais cas",
        detail:
          "On teste l’IA en direct sur deux ou trois situations réelles de votre quotidien. Vous voyez ce qui marche, et tout aussi utile, ce qui ne marche pas.",
      },
      {
        titre: "La priorisation",
        detail:
          "Chaque cas d’usage est scoré par ROI estimé et complexité, puis replacé dans un plan : ce qui démarre maintenant, ce qui attend, ce qu’on abandonne.",
      },
    ],
    nuances: [
      {
        titre: "Ce n’est pas un questionnaire à remplir",
        detail:
          "On observe vos processus en situation. Les frictions d’équipe et les procédures orales ne remontent jamais dans un formulaire d’auto-évaluation.",
      },
    ],
    liees: ["audit-ia-definition", "audit-maturite-ia-entreprise", "comment-commencer"],
  },
  {
    id: "formation-ia-entreprise",
    cat: "interventions",
    q: "Comment se passe une formation IA en entreprise\u00a0?",
    reponse: [
      "Toujours en intra, dans vos locaux ou à distance, pour un seul et même groupe de 2 à 15 personnes. Une journée type dure 7 heures ; le catalogue va de la demi-journée de 4 heures aux formats de 2 journées, ceux-ci étant scindables en journées espacées.",
      "Le déroulé est le même partout. On pose d’abord le cadre — ce qu’une IA sait faire, ce qu’elle fait mal, et les données qui ne sortent jamais de l’entreprise — puis chaque notion est démontrée en direct avant d’être pratiquée immédiatement sur les tâches réelles apportées par les participants. Les exercices sont différenciés par profil et une partie se fait en binômes. La journée se termine par ce que chacun applique dès le lundi suivant.",
      "En amont, on cale avec vous la formation, les cas à travailler et, si besoin, les accès aux outils. À l’issue, une grille d’évaluation individuelle, renseignée et commentée en salle, valide les acquis, et une attestation individuelle est remise.",
    ],
    points: [
      "Toujours en intra : une session est montée pour une seule entreprise",
      "Groupe de 2 à 15 personnes, sur site ou à distance, au même tarif",
      "Journée type de 7 heures ; du format 4 heures aux parcours de 2 journées",
      "Le cadre de confidentialité est posé avant tout atelier",
      "Grille d’évaluation individuelle et attestation individuelle à l’issue",
    ],
    chiffres: [
      {
        valeur: "7 h",
        legende: "pour une journée type",
      },
      {
        valeur: "2-15",
        legende: "participants par groupe",
      },
      {
        valeur: "1",
        legende: "grille d’évaluation individuelle, commentée en salle",
      },
    ],
    etapes: [
      {
        titre: "Le cadre, avant tout atelier",
        detail:
          "Ce que l’IA sait faire, ce qu’on ne lui confie jamais, et les données qui ne sortent pas de l’entreprise. Ce module précède systématiquement la pratique.",
      },
      {
        titre: "Démonstration puis pratique",
        detail:
          "Chaque notion est montrée en direct, puis appliquée immédiatement aux tâches réelles apportées par les participants, en exercices différenciés et en binômes.",
      },
      {
        titre: "Vérification et suite",
        detail:
          "On relit les productions avec une grille, puis chacun écrit ce qu’il applique dès lundi. Grille d’évaluation individuelle commentée en salle, puis attestation.",
      },
    ],
    nuances: [
      {
        titre: "Ce n’est pas une session inter-entreprises",
        detail:
          "Le groupe vient d’une seule entreprise. C’est ce qui permet de travailler sur des dossiers confidentiels et d’écrire une trame commune réellement utilisable ensuite.",
      },
      {
        titre: "Le tarif ne dépend pas du nombre de participants",
        detail:
          "Il est fixé par groupe et par formation, jamais par personne : réunir 12 collaborateurs plutôt que 4 ne change pas le montant du devis.",
      },
      {
        titre: "Une formation n’est pas une implémentation",
        detail:
          "La formation rend l’équipe autonome sur ses outils. Concevoir et déployer une automatisation dans vos systèmes relève de l’implémentation IA, une prestation distincte.",
      },
    ],
    liees: ["formation-ia-difference", "presentiel-distance", "equipes-operationnelles"],
  },
  {
    id: "formation-chatgpt-claude-entreprise",
    cat: "interventions",
    q: "Proposez-vous une formation ChatGPT ou Claude pour les entreprises\u00a0?",
    reponse: [
      "Oui, et sans se limiter à un seul éditeur. Les formations Axion-IA.com font pratiquer côte à côte les trois assistants les plus utilisés en entreprise — ChatGPT, Claude et Gemini — pour que chacun sache lequel choisir selon le besoin, plutôt que d’apprendre par cœur les menus d’un produit. Le reste du paysage (Microsoft Copilot, Mistral, Perplexity, Midjourney, Sora, HeyGen) est situé en panorama, pour savoir à quoi sert quoi, sans être manipulé en séance.",
      "Le contenu va au-delà de la prise en main : formuler une demande structurée avec la méthode AXION, construire des consignes réutilisables sur ses tâches récurrentes, créer ses propres assistants, vérifier une production avant de la diffuser, et savoir quelles données ne se soumettent jamais.",
      "Ce parti pris d’indépendance a une raison simple : les modèles changent vite. Une compétence attachée à un seul produit se périme avec lui ; une méthode de formulation et de vérification, non. Les sessions se tiennent en intra, en groupe de 2 à 15 personnes, sur site ou à distance, de la demi-journée de 4 heures aux parcours de 2 journées.",
    ],
    points: [
      "ChatGPT, Claude et Gemini pratiqués côte à côte, sur vos propres cas",
      "Copilot, Mistral, Perplexity et les outils d’image ou de vidéo situés en panorama",
      "Au-delà des bases : consignes réutilisables, assistants personnels, vérification avant diffusion",
      "Les règles de confidentialité posées avant tout atelier",
      "Formation indépendante des éditeurs — la méthode survit au changement de modèle",
    ],
    chiffres: [
      {
        valeur: "3",
        legende: "assistants pratiqués en séance",
      },
      {
        valeur: "2-15",
        legende: "participants par groupe",
      },
      {
        valeur: "4 h",
        legende: "format le plus court",
      },
      {
        valeur: "7 h",
        legende: "pour une journée type",
      },
    ],
    etapes: [],
    nuances: [
      {
        titre: "Ce n’est pas une formation à un produit",
        detail:
          "On ne fait pas le tour des menus de ChatGPT ou de Claude. On apprend à formuler et à vérifier — ce qui reste vrai quand l’interface ou le modèle change.",
      },
      {
        titre: "Panorama ne veut pas dire pratiqué",
        detail:
          "Copilot, Mistral, Perplexity, Midjourney, Sora et HeyGen sont situés pour que vous sachiez à quoi ils servent. Ils ne sont pas manipulés pendant la session.",
      },
      {
        titre: "Ce n’est pas une formation technique",
        detail:
          "Aucun code, aucune API : le format s’adresse à des équipes non techniques. Seule la formation destinée aux profils IT suppose une aisance en développement.",
      },
    ],
    liees: ["outils-ia", "chatgpt-vs-claude", "formation-ia-entreprise"],
  },
  {
    id: "atelier-ia-equipe",
    cat: "interventions",
    q: "Qu’est-ce qu’un atelier IA pour une équipe\u00a0?",
    reponse: [
      "C’est le format court du catalogue : une demi-journée de 4 heures, en intra, avec un groupe de 2 à 15 personnes qui travaille sur ses propres tâches.",
      "Le déroulé tient en trois temps. On pose d’abord le cadre : ce qu’une IA générative sait faire, ce qu’elle fait mal, et ce qu’on ne lui confie jamais, à commencer par les données qui ne sortent pas de l’entreprise. On installe ensuite une méthode de formulation, la méthode AXION, démontrée puis appliquée par chacun à une tâche de son poste jusqu’à obtenir un résultat exploitable. On termine par trois usages à emporter et par ce que chacun met en place dès le lundi suivant.",
    ],
    points: [
      "Demi-journée de 4 heures, en intra, groupe de 2 à 15 personnes",
      "Sur les tâches réelles apportées par les participants",
      "Trois temps : le cadre, la méthode de formulation, les usages à emporter",
      "Aucun prérequis — le format accueille aussi les débutants complets",
      "Chacun repart avec ce qu’il met en place dès le lundi suivant",
    ],
    chiffres: [
      {
        valeur: "4 h",
        legende: "une demi-journée",
      },
      {
        valeur: "3",
        legende: "modules au programme",
      },
      {
        valeur: "2-15",
        legende: "participants par groupe",
      },
      {
        valeur: "0",
        legende: "prérequis",
      },
    ],
    etapes: [
      {
        titre: "Le cadre",
        detail:
          "Ce que l’IA générative sait faire, ce qu’elle fait mal, et ce qu’on ne lui confie jamais. Les données qui ne sortent pas de l’entreprise sont posées avant tout exercice.",
      },
      {
        titre: "La méthode de formulation",
        detail:
          "La méthode AXION est démontrée en direct, puis chacun l’applique à une tâche réelle de son poste jusqu’à obtenir un résultat exploitable — pas une réponse générique.",
      },
      {
        titre: "Trois usages à emporter",
        detail:
          "On retient les usages qui tiennent vraiment dans le quotidien de l’équipe, et chacun écrit par quoi il commence dès le lundi suivant.",
      },
    ],
    nuances: [
      {
        titre: "Ce n’est pas une démonstration à regarder",
        detail:
          "Chacun pratique sur son propre poste et sur ses vraies tâches. Le formateur passe d’un participant à l’autre : la salle produit, elle n’assiste pas.",
      },
      {
        titre: "4 heures ne remplacent pas un parcours",
        detail:
          "Le format lève les blocages et installe les premiers usages. Construire des automatisations et les mettre en service demande un format de 2 journées.",
      },
      {
        titre: "Ce n’est pas réservé aux petites équipes",
        detail:
          "De 2 à 15 stagiaires par session au même tarif, fixé par groupe. Pour réunir toute l’entreprise le même jour, jusqu’à 50 personnes, c’est le séminaire qui prend le relais.",
      },
    ],
    liees: ["former-equipes-ia", "formation-ia-entreprise", "equipes-operationnelles"],
  },
  {
    id: "formation-ia-dirigeants",
    cat: "interventions",
    q: "Existe-t-il une formation IA pour dirigeants et managers\u00a0?",
    reponse: [
      "Oui, sous deux formes qu’il vaut mieux ne pas confondre. Pour le dirigeant lui-même, le format le plus direct est la journée de coaching IA : 7 à 8 heures en tête-à-tête avec un intervenant senior, sur son poste réel et ses propres dossiers — préparation de réunions, analyse, rédaction, veille — avec un état des lieux de son poste et un plan d’action chiffré à la clé.",
      "Pour une équipe de direction ou une ligne managériale, ce sont les interventions collectives : une journée en intra, en groupe de 2 à 15 personnes, sur site ou à distance, avec les mêmes fondamentaux que pour les autres équipes — formuler une demande structurée, choisir le bon assistant, vérifier avant de diffuser, protéger les données — appliqués cette fois aux tâches d’un manager.",
      "Dans les deux cas, l’objectif est double : gagner du temps personnellement, et savoir cadrer puis piloter la démarche IA de ses équipes sans être un expert technique. Pour réunir toute l’entreprise le même jour, jusqu’à 50 participants, c’est le format séminaire qui prend le relais.",
    ],
    points: [
      "Deux formats : la journée de coaching IA pour le dirigeant, l’intervention collective pour l’équipe de direction",
      "Coaching IA : 7 à 8 heures en tête-à-tête, sur ses propres dossiers",
      "Collectif : une journée en intra, 2 à 15 personnes, sur site ou à distance",
      "Objectif double : gagner du temps et savoir piloter la démarche IA de ses équipes",
      "Séminaire jusqu’à 50 participants pour réunir toute l’entreprise le même jour",
    ],
    chiffres: [
      {
        valeur: "7-8 h",
        legende: "en tête-à-tête",
      },
      {
        valeur: "1",
        legende: "seule personne en coaching IA",
      },
      {
        valeur: "2-15",
        legende: "participants en collectif",
      },
      {
        valeur: "50",
        legende: "participants au séminaire",
      },
    ],
    etapes: [],
    nuances: [
      {
        titre: "Ce n’est pas une conférence sur l’IA",
        detail:
          "On ne commente pas les tendances du marché : on travaille sur les dossiers réels du dirigeant ou de ses managers, et on repart avec des méthodes appliquées.",
      },
      {
        titre: "Le coaching IA et le collectif ne se remplacent pas",
        detail:
          "Le coaching IA accueille une seule personne, une journée entière, sur son poste. L’intervention collective installe une pratique partagée dans une équipe.",
      },
    ],
    liees: ["coaching-ia-cadres-managers", "coaching-1-to-1-dirigeant", "formation-ia-entreprise"],
  },
  {
    id: "implementation-ia-sur-mesure",
    cat: "implementation",
    q: "Qu’est-ce que la mise en place de l’IA sur mesure\u202f?",
    reponse: [
      "C’est la conception et le déploiement d’une solution IA calée sur vos processus, et non sur ceux d’un logiciel du marché : automatisation d’un workflow, agent métier, traitement documentaire, assistant interne, intégration à vos outils existants. Contrairement à un outil générique, elle épouse votre façon de travailler et vos contraintes de sécurité et de RGPD.",
      "Le déroulé est toujours le même : cadrage technique et ateliers métier, développement par sprints courts avec des démos régulières, recette puis mise en production dans vos outils, enfin la livraison. Pas d’effet tunnel : vous voyez la solution prendre forme à chaque sprint.",
      "À la fin, le code et la documentation vous sont livrés, et vos équipes sont formées pour rester autonomes. Aucun contrat récurrent n’est imposé et la maintenance reste optionnelle.",
    ],
    points: [
      "Une solution calée sur vos processus, pas un outil générique adapté",
      "Sprints courts, démos régulières, validation métier à chaque étape",
      "Code et documentation livrés, équipes formées, aucun contrat récurrent imposé",
    ],
    chiffres: [
      {
        valeur: "3-5",
        legende: "opérationnels en phase de test",
      },
    ],
    etapes: [
      {
        titre: "Cadrage et conception",
        detail:
          "Ateliers métier, choix d’architecture, backlog priorisé et spécifications claires. Vous savez exactement ce qui va être construit, et pourquoi, avant le premier sprint.",
      },
      {
        titre: "Recette et mise en production",
        detail:
          "Tests utilisateurs par trois à cinq opérationnels, corrections, puis passage en production dans vos outils. Le code et la documentation vous sont remis.",
      },
      {
        titre: "Évolution",
        detail:
          "Le code et la documentation vous sont livrés. Ensuite, vous faites évoluer à la demande, sans maintenance imposée.",
      },
    ],
    nuances: [
      {
        titre: "Ce n’est pas un logiciel sur étagère",
        detail:
          "Un outil du marché vous demande d’adapter vos process aux siens. Ici, c’est l’inverse : la solution se construit à partir de votre façon de travailler et de vos contraintes.",
      },
      {
        titre: "Ce n’est pas un contrat récurrent",
        detail:
          "Le projet est cadré et devisé, le code vous est livré avec sa documentation. Un contrat de maintenance existe, mais il reste optionnel.",
      },
      {
        titre: "Ce n’est pas un audit IA",
        detail:
          "L’audit cartographie et chiffre les opportunités de toute l’entreprise ; l’implémentation construit et met en production une solution. Ce sont deux prestations distinctes.",
      },
    ],
    liees: [
      "delai-implementation",
      "integration-ia-entreprise-concrete",
      "accompagnement-post-implementation",
    ],
  },
  {
    id: "integration-ia-entreprise-concrete",
    cat: "implementation",
    q: "Comment mettre concrètement l’IA en place dans mon entreprise\u202f?",
    reponse: [
      "Par étapes, et en commençant petit. Un audit IA identifie d’abord les cas d’usage à plus fort retour, chiffrés et classés par complexité. On déploie ensuite une première solution sur un seul de ces cas, on forme les équipes concernées, on mesure les gains réels, puis on étend au suivant. Cette progression prouve la valeur en quelques semaines et évite les grands programmes coûteux qui n’aboutissent jamais.",
      "L’IA se greffe sur vos outils existants — CRM, ERP, messagerie, agenda — via leurs API ou des connecteurs. Vous ne refondez pas votre système d’information, et vos équipes continuent de travailler là où elles ont l’habitude.",
      "Rien n’oblige à aller au bout : la démarche est volontairement découplée du contrat long. Vous pouvez vous arrêter après l’audit, après la première implémentation ou après la mesure, et le plan chiffré reste exploitable même si vous internalisez la suite. Beaucoup d’entreprises déploient elles-mêmes les gains rapides identifiés en début de parcours, puis reviennent pour les chantiers plus lourds.",
    ],
    points: [
      "Un cas d’usage à la fois, choisi pour son retour et sa faisabilité",
      "Greffe sur vos outils existants, sans refonte du système d’information",
      "Formation des équipes concernées avant la mise en service",
      "Gains mesurés sur des indicateurs convenus avant le déploiement",
      "Arrêt possible à la fin de chaque étape, sans lock-in technique ni commercial",
    ],
    chiffres: [
      {
        valeur: "4",
        legende: "étapes de la méthode",
      },
    ],
    etapes: [
      {
        titre: "Identifier",
        detail:
          "Une journée sur site pour cartographier vos process, retenir trois à cinq candidats à l’IA et repérer les gains rapides déployables sous trente jours.",
      },
      {
        titre: "Auditer",
        detail:
          "Cinq jours pour chiffrer chaque opportunité, la scorer sur le retour et la complexité, et vous remettre un plan priorisé que vos équipes peuvent exécuter.",
      },
      {
        titre: "Mesurer",
        detail:
          "Les indicateurs convenus au départ vous sont remis pour compter vous-même ce que ça rapporte : heures et coûts économisés, impact qualitatif.",
      },
    ],
    nuances: [
      {
        titre: "Ce n’est pas un grand programme de transformation",
        detail:
          "On ne lance pas dix chantiers en parallèle. Un cas d’usage est déployé, mesuré et adopté avant qu’on ouvre le suivant.",
      },
      {
        titre: "Ce n’est pas un changement d’outils",
        detail:
          "L’IA se branche sur votre CRM, votre ERP et votre messagerie par leurs API. Aucune refonte du système d’information n’est nécessaire pour démarrer.",
      },
      {
        titre: "Ce n’est pas un engagement de longue durée",
        detail:
          "Chaque étape produit un livrable qui se suffit à lui-même. Vous pouvez vous arrêter après l’audit et déployer la suite en interne.",
      },
    ],
    liees: ["implementation-ia-sur-mesure", "deroule-mission-axion", "delai-implementation"],
  },
  {
    id: "chatbot-ia-entreprise",
    cat: "implementation",
    q: "Peut-on créer un chatbot ou assistant IA pour mon entreprise\u00a0?",
    reponse: [
      "Oui, et branché sur vos propres contenus. Axion-IA.com conçoit des assistants et chatbots IA sur mesure : réponse aux clients hors horaires, support interne pour vos équipes, assistant commercial ou documentaire. Contrairement à un chatbot générique, il répond à partir de vos informations réelles — procédures, fiches produits, base d’articles — et cite le document d’où vient sa réponse.",
      "C’est ce qui règle la question des réponses inventées : l’assistant puise uniquement dans votre base de connaissances indexée. Quand l’information n’y figure pas, il le dit et bascule vers un humain selon des règles d’escalade fixées au cadrage. Les échanges et les documents indexés sont hébergés dans l’UE par défaut, et le modèle retenu peut être contraint pour exclure toute réutilisation de vos conversations à des fins d’entraînement.",
      "La connaissance vit dans vos documents, pas dans le code : vous mettez à jour une procédure, l’assistant en tient compte après ré-indexation, sans nous solliciter. Un même moteur alimente tous les canaux — site, Slack, Teams, messagerie — donc vous ne maintenez qu’une seule base.",
    ],
    points: [
      "Répond sur vos documents et cite l’origine de chaque réponse",
      "Dit qu’il ne sait pas et passe la main plutôt que d’inventer",
      "Un seul moteur de connaissances pour tous les canaux",
      "Vous mettez à jour un document, l’assistant suit après ré-indexation",
      "Échanges et corpus hébergés dans l’UE par défaut",
    ],
    chiffres: [
      {
        valeur: "24/7",
        legende: "réponses disponibles",
      },
      {
        valeur: "100 %",
        legende: "réponses sourcées",
      },
    ],
    etapes: [
      {
        titre: "Cadrage des questions réelles",
        detail:
          "On part des demandes effectivement posées en SAV, en helpdesk ou en qualification de leads, et on liste les sources documentaires à indexer.",
      },
      {
        titre: "Construction du moteur de recherche-réponse",
        detail:
          "Indexation de vos documents, montage de la base de connaissances, réglage des garde-fous, du ton et des règles d’escalade vers un humain.",
      },
      {
        titre: "Branchement sur vos canaux",
        detail:
          "Connexion au site, à Slack, à Teams ou à la messagerie visée, avec routage des demandes vers votre outil de ticketing ou votre CRM.",
      },
      {
        titre: "Suivi et enrichissement de la base",
        detail:
          "On relit les échanges, on repère les réponses ratées et on complète le corpus pour réduire les escalades évitables au fil des semaines.",
      },
    ],
    nuances: [
      {
        titre: "Ce n’est pas un chatbot à scénarios",
        detail:
          "Pas d’arbre de dialogue à maintenir. L’assistant comprend la question telle qu’elle est posée et va chercher la réponse dans vos documents indexés.",
      },
      {
        titre: "Ce n’est pas un agent IA",
        detail:
          "Un chatbot répond et oriente. Dès qu’il faut enchaîner plusieurs étapes et déclencher une action dans vos systèmes, on parle d’agent — un autre type de projet.",
      },
      {
        titre: "Ce n’est pas un remplacement de vos agents",
        detail:
          "Les demandes simples sont traitées, le reste est routé vers la bonne personne. Vos équipes récupèrent du temps sur les cas qui en méritent vraiment.",
      },
    ],
    liees: ["agent-vs-chatbot", "automatiser-service-client-ia", "ia-hallucinations-fiabilite"],
  },
  {
    id: "automatisation-ia-workflow-metier",
    cat: "implementation",
    q: "Comment confier une tâche métier à l’IA, de bout en bout\u202f?",
    reponse: [
      "On cartographie le flux réel avant d’automatiser quoi que ce soit : étapes, déclencheurs, points de décision, exceptions, et le temps passé sur chaque maillon répétitif. Ce n’est qu’ensuite qu’on modélise l’enchaînement — validations, branches conditionnelles, relances, escalades — et qu’on fixe les seuils où l’IA décide seule et ceux où elle demande un feu vert.",
      "Le workflow se branche sur vos outils existants (CRM, ERP, messagerie, agenda) par leurs API ou des connecteurs, et la bascule se fait flux par flux, sans tout couper d’un coup. Chaque action est journalisée et rejouable : vous pouvez retracer le déroulé et ajuster les plafonds à tout moment.",
      "La différence avec une automatisation classique tient à la gestion de l’imprévu. Là où un script à règles fixes se bloque, l’IA interprète un e-mail mal rédigé, repère une pièce manquante, classe un cas ambigu et escalade au lieu de casser.",
    ],
    points: [
      "Cartographie du flux réel avant toute automatisation",
      "Seuils explicites : ce que l’IA décide seule, ce qu’elle fait valider",
      "Branchement sur vos outils actuels, bascule flux par flux",
      "Chaque action journalisée et rejouable, plafonds ajustables",
      "Les exceptions remontent à vous, le reste roule",
    ],
    chiffres: [
      {
        valeur: "3-6",
        legende: "flux enchaînés par projet",
      },
      {
        valeur: "100 %",
        legende: "flux tracés bout en bout",
      },
    ],
    etapes: [
      {
        titre: "Cartographie du processus",
        detail:
          "On trace le flux réel de bout en bout — étapes, déclencheurs, points de décision, exceptions — et on chiffre le temps passé sur chaque maillon répétitif.",
      },
      {
        titre: "Conception du workflow et des embranchements",
        detail:
          "On modélise validations, branches conditionnelles, relances et escalades, puis on fixe les seuils métier où l’IA agit seule et ceux qui exigent un humain.",
      },
      {
        titre: "Connexion aux outils et mise en production",
        detail:
          "On branche le workflow sur votre CRM, votre ERP, votre messagerie et votre agenda, on teste sur cas réels, puis on bascule flux par flux.",
      },
      {
        titre: "Mesure, ajustement et passation",
        detail:
          "On suit le volume traité, le taux d’exceptions et le temps gagné par étape, on affine les seuils, et on vous remet le code et la documentation.",
      },
    ],
    nuances: [
      {
        titre: "Ce n’est pas de la RPA",
        detail:
          "Un robot classique rejoue des clics sur des règles fixes et casse dès qu’un cas sort du script. Ici, l’IA interprète l’ambigu et escalade au lieu de bloquer.",
      },
      {
        titre: "Ce n’est pas un changement de CRM ou d’ERP",
        detail:
          "Le workflow s’orchestre par-dessus votre stack actuelle, en lisant et en écrivant là où vos équipes travaillent déjà. Aucune couche de ressaisie n’est ajoutée.",
      },
      {
        titre: "Ce n’est pas une automatisation sans contrôle",
        detail:
          "Les seuils de validation sont définis au cadrage, par exemple au-delà d’un certain montant ou sur un client sensible. Toutes les actions sont journalisées.",
      },
    ],
    liees: ["ia-vs-automatisation", "automatiser-taches-ia", "implementation-ia-sur-mesure"],
  },
  {
    id: "creation-site-web-augmente-ia",
    cat: "sites-web",
    q: "Axion-IA.com crée-t-il des sites web IA\u202f?",
    reponse: [
      "Oui : les sites web et plateformes SaaS augmentés à l’IA font partie des cinq prestations du catalogue. On conçoit des sites où l’IA est intégrée dès la conception plutôt qu’ajoutée en fin de projet : assistant conversationnel ancré sur vos contenus, recherche sémantique, génération et personnalisation éditoriale, qualification automatique des visiteurs, agents capables de déclencher des actions dans vos outils. La stack suit vos objectifs — Next.js, Nuxt, Laravel, Symfony, Django, Rails ou le CMS que vous utilisez déjà — et jamais l’inverse.",
      "Toute la chaîne est hébergée en Union européenne et conforme au RGPD. Enfin, vous restez propriétaire de l’ensemble — code source, bases de données, modèles, configurations, livrés dans votre infrastructure : si vous nous quittez, la plateforme continue de fonctionner.",
    ],
    points: [
      "L’IA intégrée dès la conception, pas greffée en fin de projet",
      "Stack choisie selon vos objectifs, pas selon nos habitudes",
      "Hébergement en Union européenne, conforme RGPD",
      "Code, données et configurations livrés dans votre infrastructure",
    ],
    chiffres: [],
    etapes: [
      {
        titre: "Conception et choix de stack",
        detail:
          "Parcours, contenus, données disponibles, contraintes de sécurité et de RGPD. La stack est choisie ici, en fonction de vos objectifs et de votre environnement.",
      },
      {
        titre: "Mise en production et suite",
        detail: "Livraison dans votre infrastructure. Un contrat de maintenance reste optionnel.",
      },
    ],
    nuances: [
      {
        titre: "Ce n’est pas un site vitrine avec un chatbot posé dessus",
        detail:
          "Les fonctions IA sont branchées sur vos contenus et vos données métier. Un widget générique répond à tout le monde pareil ; ici, il répond depuis votre périmètre.",
      },
      {
        titre: "Ce n’est pas un accès payant à notre plateforme",
        detail:
          "Vous êtes propriétaire du code, des bases et des configurations, livrés chez vous. Aucun contrat récurrent n’est imposé pour que le site continue de tourner.",
      },
      {
        titre: "Ce n’est pas forcément une refonte",
        detail:
          "Si votre site actuel fonctionne et expose une API, greffer les briques IA dessus va plus vite et coûte moins cher qu’une reconstruction complète.",
      },
    ],
    liees: [
      "site-internet-intelligent-definition",
      "saas-application-ia-sur-mesure",
      "integration-ia-site-existant",
    ],
  },
  {
    id: "saas-application-ia-sur-mesure",
    cat: "sites-web",
    q: "Développez-vous des applications IA sur mesure\u202f?",
    reponse: [
      "Oui, avec l’IA au cœur du produit et non greffée à la fin : agents autonomes capables d’agir, automatisation des processus métier répétitifs, recherche sémantique, analyse de données, génération de contenu. La question préalable n’est d’ailleurs pas technique mais économique. Si votre plateforme actuelle fonctionne et expose une API, l’augmenter va plus vite et coûte moins cher. On tranche avec vous dès le premier échange, quitte à vous dire que le projet neuf n’est pas justifié.",
      "Le développement se fait en forfait fixe sur un périmètre écrit — pas de régie. Sécurité, RGPD et souveraineté des données sont traités comme des contraintes de conception : hébergement en Union européenne, et code, bases et modèles livrés dans votre infrastructure.",
    ],
    points: [
      "IA-native : agents, automatisations et recherche sémantique intégrés dès la conception",
      "Arbitrage honnête entre augmenter l’existant et repartir d’une base neuve",
      "Livraison à la mise en production, maintenance optionnelle sur devis",
      "Hébergement UE, code et données livrés chez vous",
    ],
    chiffres: [
      {
        valeur: "4 h",
        legende: "par mois de maintenance",
      },
    ],
    etapes: [
      {
        titre: "Cadrage et arbitrage",
        detail:
          "Ce que fait déjà votre outil, ce qu’il expose comme API, ce qu’il coûte à faire évoluer. On décide ensemble entre augmentation et plateforme neuve.",
      },
      {
        titre: "Conception du produit",
        detail:
          "Parcours utilisateurs, modèle de données, points d’intégration, exigences RGPD et sécurité. Le périmètre est écrit avant la première ligne de code.",
      },
      {
        titre: "Développement par itérations",
        detail:
          "Forfait fixe, livraisons intermédiaires visibles, retours intégrés au fil de l’eau. Les briques IA sont testées sur vos données réelles.",
      },
      {
        titre: "Mise en production et transfert",
        detail:
          "Déploiement dans votre infrastructure, transfert de compétences à vos équipes. La maintenance reste un choix.",
      },
    ],
    nuances: [
      {
        titre: "Ce n’est pas un logiciel Axion-IA.com loué",
        detail:
          "Vous ne payez pas de redevance pour accéder à votre propre outil. Code, bases et modèles sont livrés chez vous, et la plateforme continue de fonctionner sans nous.",
      },
      {
        titre: "IA-native ne veut pas dire tout automatique",
        detail:
          "Les agents agissent dans un périmètre défini, avec des garde-fous et une reprise humaine. C’est une conception d’ingénierie, pas une promesse d’autonomie totale.",
      },
      {
        titre: "Ce n’est pas toujours la bonne option",
        detail:
          "Quand l’existant fonctionne et s’ouvre par API, l’augmenter suffit dans la majorité des cas. Une plateforme neuve se justifie par des coûts d’évolution, pas par l’envie de neuf.",
      },
    ],
    liees: [
      "creation-site-web-augmente-ia",
      "integration-ia-site-existant",
      "implementation-ia-sur-mesure",
    ],
  },
  {
    id: "site-internet-intelligent-definition",
    cat: "sites-web",
    q: "Qu’est-ce qu’un site internet qui s’appuie sur l’IA\u202f?",
    reponse: [
      "C’est un site dont certaines fonctions sont assurées par des modèles d’IA branchés sur vos propres contenus, au lieu de pages figées. Quatre briques reviennent le plus souvent : un assistant conversationnel qui répond en citant ses sources, une recherche en langage naturel qui comprend l’intention plutôt que les mots exacts, la génération et la personnalisation de contenus, et la qualification automatique des visiteurs et de leurs demandes.",
      "Techniquement, vos pages, documents et fiches produit sont indexés dans une base vectorielle hébergée en Union européenne ; l’assistant interroge cette base pour construire chaque réponse. C’est ce qui lui permet de rester dans votre périmètre, de citer ses sources et de dire qu’il ne sait pas plutôt que d’inventer — quand la question sort du cadre, il passe la main à un humain. La différence avec un site vitrine ne se lit donc pas dans le design : elle se mesure au travail que le site fait à votre place, 24 h/24, sur des questions auxquelles quelqu’un devait répondre à la main.",
    ],
    points: [
      "Des fonctions assurées par l’IA, branchées sur vos contenus réels",
      "Assistant conversationnel, recherche en langage naturel, personnalisation, qualification",
      "Vos contenus indexés dans une base vectorielle hébergée en Union européenne",
      "Réponses sourcées, dans votre périmètre, avec relais humain hors cadre",
      "La différence se mesure au travail fait à votre place, pas au design",
    ],
    chiffres: [
      {
        valeur: "4",
        legende: "briques les plus courantes",
      },
      {
        valeur: "24/7",
        legende: "de disponibilité",
      },
    ],
    etapes: [],
    nuances: [
      {
        titre: "Ce n’est pas un chatbot scripté",
        detail:
          "Un arbre de décision répond aux questions prévues et bloque sur les autres. Ici, la réponse est construite à partir de vos contenus indexés, y compris sur des formulations inattendues.",
      },
      {
        titre: "Ce n’est pas une IA qui invente",
        detail:
          "L’assistant répond depuis votre base documentaire en citant ses sources. Hors de ce périmètre, il le dit et passe la main plutôt que de produire une réponse plausible mais fausse.",
      },
      {
        titre: "Ce n’est pas réservé aux gros sites",
        detail:
          "Une seule brique suffit à démarrer — souvent la recherche ou l’assistant. Le périmètre s’étend ensuite, contenu par contenu, selon ce qui est réellement consulté.",
      },
    ],
    liees: [
      "site-web-augmente-ia",
      "creation-site-web-augmente-ia",
      "integration-ia-site-existant",
    ],
  },
  {
    id: "integration-ia-site-existant",
    cat: "sites-web",
    q: "Peut-on brancher l’IA sur mon site ou ma plateforme existante\u202f?",
    reponse: [
      "Oui, dans la grande majorité des cas, et sans refonte. Les briques IA se greffent sur votre site par une API, un widget JavaScript ou un plugin : assistant ancré sur vos contenus, recherche sémantique, génération de contenu, automatisation des formulaires et du traitement des demandes. Ni le design ni la structure ne sont touchés, et il n’y a pas d’interruption de service dès lors que votre CMS expose une API ou un flux de contenu — WordPress, Webflow, Shopify, PrestaShop, Next.js, Laravel, Django ou Symfony conviennent, comme la plupart des stacks modernes.",
      "La bonne méthode consiste à démarrer par une seule brique, mesurer ce qu’elle change vraiment, puis étendre le périmètre. Le seul vrai obstacle est une plateforme fermée, sans API ni export exploitable : dans ce cas, on vous le dit dès le premier échange.",
    ],
    points: [
      "Greffe par API, widget JavaScript ou plugin — sans toucher au design",
      "Compatible avec la plupart des CMS et stacks exposant une API",
      "On démarre par une brique, on mesure, puis on étend",
      "Une plateforme fermée sans API reste le seul vrai obstacle",
    ],
    chiffres: [],
    etapes: [
      {
        titre: "Vérification technique",
        detail:
          "On regarde si votre CMS expose une API, un flux ou un export exploitable. C’est ce point, et lui seul, qui décide de la faisabilité et du délai.",
      },
      {
        titre: "Indexation de vos contenus",
        detail:
          "Pages, documents et fiches produit sont indexés dans une base vectorielle hébergée en Union européenne. C’est la source unique des réponses.",
      },
      {
        titre: "Greffe et mise en ligne",
        detail:
          "Widget, plugin ou appel d’API selon votre stack. Le design et la structure existants restent intacts, sans interruption de service.",
      },
      {
        titre: "Mesure puis extension",
        detail:
          "On regarde les questions réellement posées et ce qu’elles évitent comme travail manuel, avant d’ajouter une brique.",
      },
    ],
    nuances: [
      {
        titre: "Ce n’est pas une refonte",
        detail:
          "Le site reste le vôtre, tel qu’il est. On ajoute des fonctions par-dessus, sans reprendre le design, la structure ni le contenu existant.",
      },
      {
        titre: "Ce n’est pas un plugin générique",
        detail:
          "L’assistant est ancré sur vos contenus indexés et répond dans votre périmètre. Un module prêt à l’emploi, lui, répond depuis un modèle qui ne connaît pas votre activité.",
      },
      {
        titre: "Ce n’est pas toujours possible",
        detail:
          "Une plateforme totalement fermée, sans API ni export, bloque la greffe. C’est alors l’occasion d’arbitrer honnêtement entre migration et reconstruction.",
      },
    ],
    liees: [
      "creation-site-web-augmente-ia",
      "site-internet-intelligent-definition",
      "chatbot-ia-entreprise",
    ],
  },
  {
    id: "accompagnement-ia-individuel-dirigeant",
    cat: "un-a-un",
    q: "Proposez-vous un coaching IA individuel pour dirigeant\u202f?",
    reponse: [
      "Oui, et il est strictement individuel : une personne, un intervenant senior, aucune salle de formation. Le format de référence est la journée de 7 à 8 heures avec le dirigeant, déclinable sur deux jours quand le périmètre le justifie.",
      "La confidentialité fait partie du cadre : on travaille sur vos vrais dossiers, vos vrais comptes et vos vrais chiffres, et rien n’est conservé après la journée.",
    ],
    points: [
      "Une seule personne accompagnée, par un intervenant senior",
      "Journée de 7 à 8 h, déclinable sur deux jours selon le périmètre",
      "Vos vrais dossiers, rien de conservé après la journée",
    ],
    chiffres: [
      {
        valeur: "1",
        legende: "seule personne accompagnée",
      },
      {
        valeur: "7-8 h",
        legende: "en tête-à-tête",
      },
    ],
    etapes: [],
    nuances: [
      {
        titre: "Ce n’est pas une formation collective",
        detail:
          "Rien n’est mutualisé : ni le programme, ni le rythme, ni les cas travaillés. Pour faire monter plusieurs personnes ensemble, ce sont les journées en groupe de 2 à 15 participants.",
      },
      {
        titre: "Ce n’est pas un état des lieux de l’entreprise",
        detail:
          "Le périmètre reste celui du dirigeant et de ses arbitrages. L’analyse chiffrée des processus de toute la structure relève de l’audit IA, qui est une autre prestation.",
      },
      {
        titre: "Ce n’est pas un engagement de durée",
        detail:
          "La journée est autonome et se suffit à elle-même. Si vous voulez inscrire l’accompagnement dans le temps, c’est le format récurrent qui s’y prête, sous contrat dédié.",
      },
    ],
    liees: [
      "coaching-1-to-1-dirigeant",
      "mentorat-ia-dirigeant",
      "coaching-ia-prise-en-main-outils",
    ],
  },
  {
    id: "mentorat-ia-dirigeant",
    cat: "un-a-un",
    q: "Qu’est-ce qu’un mentorat IA pour dirigeant\u00a0?",
    reponse: [
      "C’est le format qui s’inscrit dans la durée, là où la journée de coaching IA est ponctuelle. Entre deux sessions, vous appliquez sur votre propre terrain ; à la suivante, on repart de ce qui a réellement tenu et de ce qui a coincé, sans repasser par la théorie.",
      "L’intérêt n’est pas pédagogique, il est décisionnel. Les outils changent vite, vos priorités aussi, et un arbitrage pris en janvier ne se juge qu’en mars : le mentorat sert à trancher au bon moment — quel usage industrialiser, lequel abandonner, quand passer d’une pratique personnelle à un déploiement d’équipe, quand ne rien faire.",
    ],
    points: [
      "On repart à chaque fois de ce qui a tenu et de ce qui a coincé",
      "Un format décisionnel : quoi industrialiser, quoi abandonner, quand",
    ],
    chiffres: [
      {
        valeur: "1",
        legende: "session, mensuelle ou bimestrielle",
      },
      {
        valeur: "7-8 h",
        legende: "pour la journée initiale",
      },
    ],
    etapes: [],
    nuances: [
      {
        titre: "Ce n’est pas une formation",
        detail:
          "Il n’y a ni programme figé ni progression imposée. L’ordre du jour de chaque session vient de ce que vous avez tenté depuis la précédente et des décisions qui arrivent.",
      },
      {
        titre: "Ce n’est pas un contrat de support",
        detail:
          "Le mentorat ne remplace ni la maintenance d’un outil livré, ni l’assistance technique. Il porte sur vos arbitrages, pas sur le bon fonctionnement d’une solution en production.",
      },
      {
        titre: "Ce n’est pas un engagement à l’aveugle",
        detail:
          "Le rythme, la durée du contrat et le nombre de sessions sont fixés au devis avant de signer. Rien ne se découvre en cours de route.",
      },
    ],
    liees: [
      "coaching-1-to-1-dirigeant",
      "coaching-ia-cadres-managers",
      "coaching-ia-prise-en-main-outils",
    ],
  },
  {
    id: "coaching-ia-cadres-managers",
    cat: "un-a-un",
    q: "Le coaching IA est-il adapté aux cadres et aux managers\u00a0?",
    reponse: [
      "Oui, et c’est souvent le profil sur lequel le retour est le plus visible. La journée de coaching IA s’adresse à n’importe quel poste — responsable administratif, comptabilité, achats, RH, marketing, encadrement d’équipe — et se tient sur devis. On part de vos tâches réelles : reporting hebdomadaire, comptes-rendus de réunion, tri des mails, notes internes, réponses récurrentes, tableaux de suivi. On les allège une par une, sur vos propres dossiers et vos propres outils.",
      "La particularité d’un manager, c’est le double bénéfice : ce qu’il gagne pour lui, et ce qu’il devient capable de transmettre à son équipe.",
    ],
    points: [
      "Ouvert à tous les postes d’encadrement, au tarif collaborateur",
      "On part des tâches réelles : reporting, comptes-rendus, mails, notes internes",
      "3 à 5 méthodes pratiquées, utilisables dès le lendemain",
      "Plusieurs managers concernés : la journée collective est souvent plus adaptée",
    ],
    chiffres: [
      {
        valeur: "3-5",
        legende: "méthodes maîtrisées",
      },
      {
        valeur: "2-15",
        legende: "participants en collectif",
      },
    ],
    etapes: [],
    nuances: [
      {
        titre: "Ce n’est pas du coaching de management",
        detail:
          "On ne travaille ni la posture, ni la conduite d’entretien, ni le leadership. Le sujet, ce sont vos tâches et vos outils, et le temps qu’ils vous prennent chaque semaine.",
      },
      {
        titre: "Ce n’est pas une formation d’équipe",
        detail:
          "La journée accueille une seule personne, sur son poste. Faire monter toute l’équipe relève des journées collectives, en groupe de 2 à 15 participants.",
      },
      {
        titre: "Le tarif ne dépend pas du niveau hiérarchique",
        detail:
          "Il dépend du profil accompagné et du contenu de la journée — un cadre ou un manager sur son poste, ou la journée dirigeant, centrée sur les arbitrages. Les deux sont chiffrées sur devis.",
      },
    ],
    liees: [
      "coaching-ia-prise-en-main-outils",
      "coaching-1-to-1-dirigeant",
      "mentorat-ia-dirigeant",
    ],
  },
  {
    id: "coaching-ia-prise-en-main-outils",
    cat: "un-a-un",
    q: "Un coaching IA pour prendre en main les outils\u00a0: possible\u00a0?",
    reponse: [
      "Oui, et c’est le format le plus rapide pour devenir autonome. Le Coaching IA se déroule sur une journée de 7 à 8 heures, en tête-à-tête avec un intervenant senior, sur votre poste de travail réel et vos propres dossiers. On prend en main les assistants les plus utilisés en entreprise — ChatGPT, Claude et Gemini — ainsi que les extensions de navigateur et les transcripteurs de réunion, puis on crée vos assistants IA personnels. Rien n’est générique : on travaille sur vos documents, vos données, votre quotidien. La journée se tient sur site, à distance ou en hybride.",
    ],
    points: [
      "Une journée de 7 à 8 h, une seule personne — jamais un groupe",
      "Sur votre poste réel, vos comptes et vos vrais documents",
      "ChatGPT, Claude et Gemini, extensions, transcripteurs, puis vos propres assistants",
      "3 à 5 méthodes maîtrisées et un cahier de consignes qui reste le vôtre",
    ],
    chiffres: [
      {
        valeur: "7-8 h",
        legende: "en tête-à-tête",
      },
      {
        valeur: "1",
        legende: "seule personne accompagnée",
      },
      {
        valeur: "3-5",
        legende: "méthodes maîtrisées",
      },
    ],
    etapes: [
      {
        titre: "Prise en main des outils",
        detail:
          "ChatGPT, Claude, Gemini, extensions de navigateur, transcripteurs de réunion — sur vos propres comptes, pas sur un environnement de démonstration.",
      },
      {
        titre: "Pratique sur vos cas",
        detail:
          "3 à 5 cas concrets travaillés sur vos vrais documents, jusqu’à ce que la méthode soit acquise. On pratique, on ne se contente pas d’en parler.",
      },
    ],
    nuances: [
      {
        titre: "Ce n’est pas une session collective",
        detail:
          "Le coaching IA accueille une seule personne, sur son poste. Pour faire monter toute une équipe, ce sont les interventions collectives, en groupe de 2 à 15 participants.",
      },
      {
        titre: "Ce n’est pas un état des lieux de toute l’entreprise",
        detail:
          "La journée porte sur un poste et ses tâches. La cartographie chiffrée de l’entreprise entière, avec scoring des opportunités, c’est l’audit IA — une prestation distincte.",
      },
    ],
    liees: [
      "coaching-ia-cadres-managers",
      "accompagnement-ia-individuel-dirigeant",
      "mentorat-ia-dirigeant",
    ],
  },
];
