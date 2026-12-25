/**
 * Contenu v2027 de « Mise en place de l'IA » (hub + gabarit par fonction). Source : maquettes `22-mise-en-place`
 * (dépôt des plans) et `FICHE-SEO.md`. Lu SEULEMENT par le nouveau corps (surcouche, décision PC-D14) : le
 * catalogue partagé `src/content/automatisations.ts` n'est ni modifié ni relu pour les textes ; il ne sert qu'à
 * fixer les adresses, l'ordre et le NOMBRE d'automatisations de chaque fonction (un test compare les deux).
 *
 * Prix, déduction et premier contact viennent de `pricing.ts`, `journee-ia-commun.ts` et `offre.ts` : aucun montant
 * n'est tapé ici. Aucun délai chiffré, aucun « abonnement » / « forfait » : « sur devis écrit », délai « précisé au devis ».
 */
import { formatAmount, formatTierPrice, JOURNEE_IA_TIER } from "@/content/pricing";
import { DELAI_DEDUCTION_JOURS, SEUIL_DEVIS_DEDUCTION_EUR } from "@/content/journee-ia-commun";
import type { QuestionFaq } from "@/components/pages-2027/socle/Faq";

export const DATE_MAJ_ISO = "2026-12-19";
export const DATE_MAJ_LISIBLE = "19 décembre 2026";
export const CHEMIN_HUB = "/implementation";
export const CHEMIN_FONCTION = "/implementation/par-fonction";

/* ───────────────────────────── Hub ───────────────────────────── */

export const HUB = {
  title: "Automatisation et mise en place de l’IA · Axion-IA.com",
  description:
    "Mise en place de l’IA dans votre entreprise : service client, ventes, administratif, RH. L’IA est reliée à vos outils, vous validez. Sur devis écrit.",
  nomFil: "Mise en place de l’IA",
  h1: {
    avant: "Mise en place de l’IA : la même équipe produit ",
    accent: "plus",
    apres: ".",
  },
  appui: "Vos tâches automatisées, l’IA reliée à vos outils.",
  enBref:
    "La mise en place de l’IA par Axion-IA.com relie l’IA à vos outils : service client, ventes, administratif, RH. Pour les entreprises, associations et collectivités, partout en France, sur devis écrit.",
  chemin: [
    { titre: "La Journée IA", texte: "Vos tâches classées.", href: "/fr/journee-ia" },
    { titre: "Le devis écrit", texte: "Ce qu’on installe, noir sur blanc." },
    { titre: "L’installation", texte: "L’IA branchée sur vos outils actuels." },
    { titre: "Les premières tâches", texte: "Premières tâches en marche, vous validez." },
  ] as ReadonlyArray<{ titre: string; texte: string; href?: string }>,
  h2Chemin: { avant: "Du constat aux ", accent: "heures rendues" },
  h2Fonctions: { avant: "Quelle fonction ", accent: "allégez", apres: "-vous\u202f?" },
  h2Briques: { avant: "L’IA branchée là où ", accent: "vous gagnez" },
  h2Questions: { avant: "Vos questions sur la mise en ", accent: "place" },
  h2Fin: { avant: "Une équipe plus ", accent: "productive", apres: "\u00a0?" },
  main: {
    titre: "L’IA propose, vous validez",
    lignes: [
      { avant: "Elle ", accent: "propose", apres: "." },
      { avant: "Vous ", accent: "validez", apres: "." },
      { avant: "Tout est noté.", accent: "" },
    ],
    journal: [
      ["10:42", "Réponse proposée"],
      ["10:43", "Validée par vous"],
      ["10:43", "Envoyée, notée"],
    ] as ReadonlyArray<readonly [string, string]>,
    fictif: "Exemple fictif",
    lien: { href: "/fr/implementation/agents", libelle: "Voir les assistants qui agissent" },
  },
  liensFin: [
    { href: "/fr/implementation/par-fonction", libelle: "Toutes les fonctions" },
    { href: "/fr/implementation/par-techno", libelle: "Par technologie" },
  ],
};

/** Formule sous le bouton d'appel (maquette du 19/12). */
export const MICRO_APPEL = "Un échange, en visio ou par téléphone, gratuit et sans engagement.";
/** Mention de rédaction (maquette du 19/12). */
export const MENTION_REDACTION =
  "Rédigé par l’équipe Axion-IA.com avec l’aide d’une IA, sous la responsabilité de Williams Jullin, fondateur.";
export const NOM_VISUEL_HERO = "/refonte/pages/mise-en-place/carte-mise-en-place.svg";
export const VISUEL_NUIT_D = "/refonte/pages/mise-en-place/nuit-d.svg";
export const VISUEL_NUIT_M = "/refonte/pages/mise-en-place/nuit-m.svg";

export interface BriqueV2027 {
  slug: string;
  nom: string;
  /** Lecture à voix haute (remplace le petit schéma, masqué aux lecteurs d'écran). */
  apercu: string;
  icone: string;
  /** Petit schéma « avant → après » : [icône, libellé]. */
  de: readonly [string, string];
  vers: readonly [string, string];
}

/** Les neuf façons de brancher l'IA (fiches `/implementation/<slug>`, non refaites ici : inchangées). */
export const BRIQUES: ReadonlyArray<BriqueV2027> = [
  {
    slug: "chatbot",
    nom: "Chatbot et assistant",
    apercu: "« Horaires ? » → réponse",
    icone: "t-chat",
    de: ["t-chat", "« Horaires ? »"],
    vers: ["t-spark", "Réponse"],
  },
  {
    slug: "agents",
    nom: "Assistants qui agissent",
    apercu: "Recherche → action",
    icone: "t-bolt",
    de: ["t-search", "Recherche"],
    vers: ["t-bolt", "Action"],
  },
  {
    slug: "documents",
    nom: "Devis et documents",
    apercu: "Devis prêt à relire",
    icone: "t-doc",
    de: ["t-mail", "Demande"],
    vers: ["t-doc", "Devis à relire"],
  },
  {
    slug: "structuration",
    nom: "Factures et PDF",
    apercu: "PDF → tableau",
    icone: "t-folder-check",
    de: ["t-doc", "PDF"],
    vers: ["t-chart", "Tableau"],
  },
  {
    slug: "crm-erp",
    nom: "Vos logiciels de gestion",
    apercu: "Fiche enrichie",
    icone: "t-people",
    de: ["t-people", "Contact"],
    vers: ["t-spark", "Fiche enrichie"],
  },
  {
    slug: "integrations",
    nom: "Vos outils du quotidien",
    apercu: "Mail → Slack",
    icone: "t-box",
    de: ["t-mail", "Mail"],
    vers: ["t-chat", "Slack"],
  },
  {
    slug: "no-code",
    nom: "Make, Zapier, n8n",
    apercu: "Scénario + IA",
    icone: "t-spark",
    de: ["t-flag", "Scénario"],
    vers: ["t-spark", "IA ajoutée"],
  },
  {
    slug: "processus",
    nom: "Processus et validations",
    apercu: "Validation en 1 clic",
    icone: "t-flag",
    de: ["t-flag", "Étape"],
    vers: ["t-shield", "Validée en 1 clic"],
  },
  {
    slug: "ia-custom",
    nom: "IA sur mesure",
    apercu: "Votre métier, votre IA",
    icone: "t-pen",
    de: ["t-helmet", "Votre métier"],
    vers: ["t-spark", "Votre IA"],
  },
];

/** Réponses du hub (maquette du 19/12). Le prix est lu à l'appel (jamais écrit en dur). */
export function faqHub(): QuestionFaq[] {
  const prix = formatTierPrice(JOURNEE_IA_TIER, "fr");
  return [
    {
      q: "Combien coûte la mise en place d’une IA ?",
      r: `La mise en place d’une IA se fait sur devis écrit, fixé d’avance. Il dépend des outils à relier, des tâches confiées à l’IA et du volume traité. Le seul prix public d’Axion-IA.com est celui de la Journée IA : ${prix}.`,
    },
    {
      q: "Combien de temps prend une mise en place d’IA ?",
      r: "Une mise en place d’IA prend de quelques jours pour un projet simple à plusieurs mois pour une intégration complexe. Le délai est précisé au devis, avant toute installation, une fois que nous savons quels outils relier, quelles tâches confier à l’IA et combien de personnes l’utiliseront au quotidien.",
    },
    {
      q: "Faut-il commencer par la Journée IA ?",
      r: "La Journée IA est le chemin le plus court, même si vous pouvez commencer sans elle : elle chiffre vos gains tâche par tâche et classe vos priorités, et son rapport recommande ce qui vaut la peine d’être mis en place. Vous savez déjà quelle tâche confier à l’IA ? Réservez un appel et parlons-en directement.",
    },
    {
      q: "Que fait l’IA, que garde l’humain ?",
      r: "L’IA prépare le travail répétitif de vos équipes. Vous gardez la décision : rien ne part sans votre accord. Quand un assistant agit, chaque décision est notée dans un journal, ce qui permet de relire ce qui a été fait et de corriger les règles.",
    },
    {
      q: "Qui est propriétaire de ce qui est installé ?",
      r: "Ce qui est installé tourne dans vos outils et vos comptes, vos données restent les vôtres. Pour une IA sur mesure, vous gardez le code et sa documentation. Les conditions exactes, pour chaque élément installé, sont écrites au devis avant toute signature.",
    },
    {
      q: "Faut-il une équipe technique ou une culture IA ?",
      r: "Une mise en place d’IA ne demande ni équipe technique ni culture IA. Nous partons de vos outils actuels (messagerie, tableur, logiciel de gestion) et de vos tâches répétitives, pas d’un vocabulaire technique. Pour démarrer, il suffit de savoir quelles tâches reviennent chaque semaine, et la Journée IA aide justement à les mesurer.",
    },
    {
      q: "Mes données restent-elles chez moi ?",
      r: "Vos données restent les vôtres : vous décidez avec nous où tourne l’IA et quelles données elle lit, avant toute installation ; le choix est écrit au devis. Vous savez ainsi quels documents, quels mails ou quels fichiers sont lus par l’IA, où ils sont traités et qui peut y accéder dans votre entreprise.",
    },
  ];
}

/** Bloc « Vos {prix}, déduits » : jours, seuil et prix lus dans les sources. */
export function deductionHub() {
  const prix = formatTierPrice(JOURNEE_IA_TIER, "fr");
  return {
    titre: `Vos ${prix}, déduits`,
    jours: `${DELAI_DEDUCTION_JOURS} jours`,
    phrase: `Vous nous confiez une automatisation ou une intégration dans les ${DELAI_DEDUCTION_JOURS} jours ? Vos ${prix} sont déduits.`,
    condition: `Condition : devis de mise en place d’une automatisation ou d’une intégration recommandée dans le rapport, signé sous ${DELAI_DEDUCTION_JOURS} jours, d’au moins ${formatAmount(SEUIL_DEVIS_DEDUCTION_EUR, "fr", { compact: true })} HT (hors abonnements, hébergement, maintenance). Une seule fois.`,
    exclusions:
      "La déduction ne vaut ni pour les formations ni pour les audits, ni si la journée a été remboursée.",
    lienCgv: { href: "/fr/conditions-generales#article-47", libelle: "CGV, art. 47.7" },
  };
}

/* ─────────────────────── Gabarit par fonction ─────────────────────── */

export interface TuileV2027 {
  titre: string;
  texte: string;
  public: string;
  icone: string;
}

export interface FonctionV2027 {
  slug: string;
  /** Nom court (carte du hub, fil d'Ariane, pastilles « D'autres fonctions »). */
  nom: string;
  /** Accroche de la carte du hub. */
  carte: string;
  teinte: "t1" | "t2" | "t3" | "t4";
  icone: string;
  /** Titre de l'onglet : ≤ 60 caractères avec le suffixe. */
  title: string;
  /** Bénéfice en une phrase ; la méta ajoute « {n} tâches mises en place, sur devis écrit ». */
  benefice: string;
  h1: { avant: string; accent: string; apres: string };
  appui: string;
  enBref: string;
  scene: ReadonlyArray<readonly [string, string]>;
  /** Trois mots-clés de la carte du hub et de la fiche. */
  coches: ReadonlyArray<string>;
  tuiles: ReadonlyArray<TuileV2027>;
  exemple: { recu: string; detail: string; prepare: string; texte: string; etat: string };
  h2Faq: { avant: string; accent: string; apres: string };
  /** Fin du H2 « Ce que l’IA prépare … » (ex. « au service client »). */
  contexte: string;
  /** Titre de l’appel final (illustré). */
  fin: { avant: string; accent: string; apres: string };
  faq: ReadonlyArray<QuestionFaq>;
}

export const FONCTIONS: ReadonlyArray<FonctionV2027> = [
  {
    slug: "service-client",
    nom: "Service client",
    carte: "Répondre jour et nuit",
    teinte: "t1",
    icone: "t-headset",
    title: "Confier votre service client à l’IA · Axion-IA.com",
    benefice:
      "Confier votre service client à l’IA : mails triés, avis traités, appels pris, réponse jour et nuit.",
    h1: { avant: "Service client et IA : la même équipe répond ", accent: "plus vite", apres: "." },
    appui: "Une réponse jour et nuit.",
    enBref:
      "Le service client est la fonction où l’IA se voit le plus vite. Axion-IA.com met en place chatbot, mails triés et avis traités, pour entreprises, associations et collectivités, partout en France, sur devis écrit.",
    scene: [
      ["t-star", "Un avis arrive"],
      ["t-spark", "L’IA prépare la réponse"],
      ["t-shield", "Vous relisez en un clic"],
    ],
    coches: ["Mails", "Avis", "Appels"],
    tuiles: [
      {
        titre: "Chatbot sur votre site",
        texte:
          "Vos clients obtiennent une réponse à 2 h du matin, à partir de vos propres documents.",
        public: "Tous secteurs",
        icone: "t-chat",
      },
      {
        titre: "Tri et réponse des mails",
        texte: "Les mails entrants sont classés et une réponse est préparée pour chacun.",
        public: "Tous secteurs",
        icone: "t-mail",
      },
      {
        titre: "Accueil des appels",
        texte: "L’IA prend le message, qualifie l’appel et vous envoie un résumé clair.",
        public: "Cabinets, commerces, professions libérales",
        icone: "t-headset",
      },
      {
        titre: "Mesure de satisfaction",
        texte:
          "Un SMS ou un mail part après la prestation. Vous savez qui rappeler avant qu’il parte.",
        public: "Services, BTP, e-commerce",
        icone: "t-bell",
      },
      {
        titre: "Relance des avis Google",
        texte: "Chaque client reçoit une invitation à laisser un avis, sans relance à la main.",
        public: "Artisans, commerces, restauration",
        icone: "t-star",
      },
      {
        titre: "Réponse aux avis en ligne",
        texte:
          "Chaque avis Google, Trustpilot ou TripAdvisor reçoit une réponse préparée et personnalisée.",
        public: "Restauration, hôtellerie, services",
        icone: "t-pen",
      },
      {
        titre: "Centre d’aide intelligent",
        texte: "Vos clients trouvent seuls leurs réponses dans une base qui suit leurs questions.",
        public: "Logiciels, e-commerce, services techniques",
        icone: "t-search",
      },
    ],
    exemple: {
      recu: "Un avis Google arrive",
      detail: "« Plat excellent, mais l’attente était longue. »",
      prepare: "Réponse préparée par l’IA",
      texte:
        "Merci pour votre retour, nous sommes ravis que le plat vous ait plu. Nous regardons comment réduire l’attente.",
      etat: "Prête à publier après votre relecture",
    },
    h2Faq: { avant: "Vos ", accent: "questions", apres: " sur le service client" },
    contexte: "au service client",
    fin: { avant: "Un service client qui répond jour et ", accent: "nuit", apres: "\u00a0?" },
    faq: [
      {
        q: "L’IA peut-elle traiter les réclamations de mes clients ?",
        r: "L’IA lit la réclamation, la classe par motif et prépare une réponse ; elle ne tranche pas un litige à votre place. Les cas sensibles vont à la bonne personne, dossier résumé à l’appui, selon des règles fixées avec vous avant l’installation.",
      },
      {
        q: "Les mails de mes clients sont-ils lus par une IA ?",
        r: "Oui, l’IA classe les mails entrants et prépare une réponse que vous relisez avant l’envoi. Quels mails elle lit, dans quelle boîte et où ils sont traités : tout cela est décidé avec vous et écrit au devis, avant la moindre installation.",
      },
      {
        q: "L’IA peut-elle répondre aux avis à ma place ?",
        r: "Oui, l’IA prépare une réponse personnalisée pour chaque avis, qu’il vienne de Google, de Trustpilot ou de TripAdvisor, dans le ton de votre entreprise. Vous validez avant la publication : aucune réponse n’est publiée sans votre accord, même pour un avis très simple.",
      },
      {
        q: "Par quelle tâche du service client commencer ?",
        r: "La première tâche à confier à l’IA est celle qui supprime la tâche la plus répétée de vos équipes : souvent le tri des mails ou le chatbot du site. La Journée IA les classe par gain, en heures et en euros, et son rapport recommande l’ordre d’installation. Autre tâche ? Décrivez-la dans une demande de devis.",
      },
    ],
  },
  {
    slug: "ventes-prospection",
    nom: "Ventes et prospection",
    carte: "Des devis qui partent à l’heure",
    teinte: "t2",
    icone: "t-handshake",
    title: "Automatiser vos ventes avec l’IA · Axion-IA.com",
    benefice:
      "Des devis préparés, des rappels qui partent, des prospects classés : l’IA allège vos ventes.",
    h1: { avant: "Ventes et IA : la même équipe relance ", accent: "plus tôt", apres: "." },
    appui: "Des devis qui partent à l’heure.",
    enBref:
      "Côté ventes, l’IA prépare vos devis, rappelle ceux restés sans réponse et classe vos prospects. Axion-IA.com relie ces automatisations à votre CRM et à vos mails, dans les entreprises, associations et administrations, partout en France, sur devis écrit.",
    scene: [
      ["t-mail", "Une demande arrive"],
      ["t-spark", "L’IA prépare le devis"],
      ["t-shield", "Vous relisez, il part"],
    ],
    coches: ["Prospects", "Rendez-vous", "Pipeline"],
    tuiles: [
      {
        titre: "Devis automatique",
        texte:
          "Le devis est préparé à partir de la demande et de vos tarifs. Vous relisez et envoyez.",
        public: "Services, BTP, négoce",
        icone: "t-bill",
      },
      {
        titre: "Prospection LinkedIn ciblée",
        texte:
          "L’IA prépare des messages adaptés à chaque profil ciblé ; vous gardez la décision d’envoyer.",
        public: "Services aux entreprises",
        icone: "t-people",
      },
      {
        titre: "Notation des contacts entrants",
        texte: "Chaque demande reçoit une note : vous rappelez d’abord les plus mûrs.",
        public: "Tous secteurs",
        icone: "t-chart",
      },
      {
        titre: "Rappel des devis sans réponse",
        texte: "Un rappel poli part à la bonne date, sans que vous y pensiez.",
        public: "Tous secteurs",
        icone: "t-bell",
      },
      {
        titre: "Recherche de prospects sur le web",
        texte: "L’IA repère les entreprises qui correspondent à votre cible et prépare la liste.",
        public: "Services, industrie",
        icone: "t-search",
      },
      {
        titre: "Préparation des rendez-vous",
        texte: "Avant chaque rendez-vous, une fiche résume le client et l’historique.",
        public: "Commerciaux, dirigeants",
        icone: "t-doc",
      },
      {
        titre: "Priorités du pipeline",
        texte: "Vos affaires en cours sont classées : vous voyez où relancer.",
        public: "Équipes commerciales",
        icone: "t-flag",
      },
    ],
    exemple: {
      recu: "Un devis reste sans réponse",
      detail: "Devis n° 214 envoyé il y a 10 jours, non signé.",
      prepare: "Rappel préparé par l’IA",
      texte: "Bonjour, avez-vous pu regarder notre devis ? Je reste disponible pour en parler.",
      etat: "Prêt à envoyer après votre relecture",
    },
    h2Faq: { avant: "Vos ", accent: "questions", apres: " sur les ventes" },
    contexte: "dans les ventes et la prospection",
    fin: { avant: "Des devis qui partent ", accent: "à l’heure", apres: "\u00a0?" },
    faq: [
      {
        q: "L’IA envoie-t-elle des devis sans que je les voie ?",
        r: "Non. L’IA prépare le devis à partir de la demande et de vos tarifs, puis vous le relisez avant l’envoi. Les règles, par exemple les remises que l’IA n’a pas le droit de proposer, sont fixées avec vous et écrites au devis avant l’installation.",
      },
      {
        q: "L’IA peut-elle se connecter à mon CRM ?",
        r: "Oui, l’IA se connecte à votre CRM. Vos contacts, devis et rappels restent dans votre CRM : l’IA y lit et y écrit. La fiche « CRM et ERP » détaille les connexions possibles, outil par outil, et le devis de mise en place précise celles qui concernent votre entreprise.",
      },
      {
        q: "Les messages de prospection partent-ils tout seuls ?",
        r: "Non, les messages ne partent pas tout seuls, sauf si vous le décidez. Par défaut, l’IA prépare chaque message et vous validez. Le cadre des envois, les cibles et les limites sont discutés avec vous, puis écrits au devis avant toute installation.",
      },
      {
        q: "Quelle automatisation des ventes installer en premier ?",
        r: "La première automatisation des ventes à installer est souvent le rappel des devis restés sans réponse : c’est la tâche la plus simple, la plus répétée et celle dont le gain se voit vite. La Journée IA chiffre le gain de chaque tâche et classe les priorités de votre entreprise.",
      },
    ],
  },
  {
    slug: "marketing-communication",
    nom: "Marketing et communication",
    carte: "Publier sans agence",
    teinte: "t3",
    icone: "t-megaphone",
    title: "Automatiser votre marketing avec l’IA · Axion-IA.com",
    benefice:
      "Publications, newsletter, articles, visuels : l’IA prépare votre marketing, vous relisez avant l’envoi.",
    h1: { avant: "Marketing et IA : la même équipe publie ", accent: "plus souvent", apres: "." },
    appui: "Des publications prêtes à relire.",
    enBref:
      "Côté marketing, l’IA prépare vos publications, votre newsletter et vos visuels, et vous les relisez avant qu’ils partent. Axion-IA.com installe ces automatisations dans vos outils, partout en France, sur devis écrit ; vous gardez la décision.",
    scene: [
      ["t-pen", "Un sujet à traiter"],
      ["t-spark", "L’IA prépare la publication"],
      ["t-shield", "Vous relisez, elle part"],
    ],
    coches: ["Posts", "Newsletter", "Visuels"],
    tuiles: [
      {
        titre: "Publications pour les réseaux sociaux",
        texte:
          "L’IA prépare vos publications LinkedIn, Instagram et Facebook à l’avance ; vous relisez et planifiez.",
        public: "Tous secteurs",
        icone: "t-megaphone",
      },
      {
        titre: "Newsletter automatique",
        texte:
          "La newsletter est composée à partir de votre blog ou de vos actualités ; vous relisez avant l’envoi.",
        public: "Tous secteurs",
        icone: "t-mail",
      },
      {
        titre: "Articles pour votre site",
        texte:
          "L’IA rédige des brouillons d’articles sur vos sujets métier ; vous relisez et publiez.",
        public: "Tous secteurs",
        icone: "t-pen",
      },
      {
        titre: "Visuels produits",
        texte: "Fonds détourés, bannières et fiches produits sont préparés à partir de vos photos.",
        public: "E-commerce, artisanat, commerce",
        icone: "t-box",
      },
      {
        titre: "Réponse aux messages Instagram et Messenger",
        texte:
          "L’IA prépare les réponses aux messages courants ; vous reprenez la main sur les autres.",
        public: "Commerces, artisans, marques",
        icone: "t-chat",
      },
      {
        titre: "Suivi de vos campagnes publicitaires",
        texte:
          "L’IA signale les budgets et les audiences à ajuster ; vous décidez des changements.",
        public: "E-commerce, services aux entreprises",
        icone: "t-chart",
      },
      {
        titre: "Site adapté au visiteur",
        texte:
          "Le titre, l’image ou le témoignage affichés changent selon la provenance du visiteur.",
        public: "E-commerce, logiciels",
        icone: "t-spark",
      },
    ],
    exemple: {
      recu: "Un nouveau produit est en ligne",
      detail: "Fiche produit ajoutée à la boutique.",
      prepare: "Publication préparée par l’IA",
      texte:
        "Nouveau en boutique : la gamme d’hiver est arrivée. Venez la découvrir cette semaine.",
      etat: "Prête à publier après votre relecture",
    },
    h2Faq: { avant: "Vos ", accent: "questions", apres: " sur le marketing" },
    contexte: "dans le marketing et la communication",
    fin: { avant: "Des publications prêtes à ", accent: "relire", apres: "\u00a0?" },
    faq: [
      {
        q: "L’IA publie-t-elle sur mes réseaux sans que je relise ?",
        r: "Non. Par défaut, l’IA prépare chaque publication et vous la validez avant qu’elle ne parte. Si vous souhaitez planifier un mois d’avance, vous relisez le lot en une fois. Le cadre de publication est fixé avec vous et écrit au devis avant l’installation.",
      },
      {
        q: "Les textes sont-ils dans le ton de mon entreprise ?",
        r: "L’IA s’appuie sur vos anciens textes, votre site et vos consignes pour écrire dans votre ton. Les premiers brouillons servent à régler ce ton avec vous : vous corrigez, et les règles sont ajustées. Vous gardez le dernier mot sur tout ce qui est publié.",
      },
      {
        q: "Faut-il un blog ou une newsletter existants ?",
        r: "Non. Si vous en avez, l’IA s’en sert comme matière. Sinon, elle part de vos produits, de vos services et des questions de vos clients pour proposer des sujets. Vous choisissez ceux qui vous conviennent avant la première rédaction, et vous pouvez en refuser autant que vous voulez.",
      },
      {
        q: "Par quelle automatisation du marketing commencer ?",
        r: "Commencez par la tâche que vous repoussez le plus souvent : en général les publications sur les réseaux ou la newsletter. La Journée IA chiffre le gain de chaque tâche, en heures et en euros, et son rapport recommande l’ordre dans lequel les installer, selon ce que votre activité demande.",
      },
    ],
  },
  {
    slug: "administratif",
    nom: "Administratif",
    carte: "Des documents qui se rangent",
    teinte: "t4",
    icone: "t-doc",
    title: "Automatiser l’administratif avec l’IA · Axion-IA.com",
    benefice:
      "Factures lues, pièces classées, contrats préremplis, comptes rendus rédigés : l’IA allège votre administratif.",
    h1: { avant: "Administratif et IA : la même équipe ressaisit ", accent: "moins", apres: "." },
    appui: "Fini la ressaisie.",
    enBref:
      "L’administratif concentre les tâches que l’IA prépare le mieux : lire une facture, classer une pièce jointe, préremplir un contrat, rédiger un compte rendu. Axion-IA.com les installe dans vos outils, partout en France, sur devis écrit ; vous validez ce qui compte.",
    scene: [
      ["t-bill", "Une facture arrive"],
      ["t-spark", "L’IA la lit et la saisit"],
      ["t-shield", "Vous relisez le lot"],
    ],
    coches: ["Factures", "Pièces", "Contrats"],
    tuiles: [
      {
        titre: "Lecture des factures fournisseurs",
        texte: "L’IA lit chaque facture et saisit les données dans votre outil. Vous validez.",
        public: "Toutes tailles",
        icone: "t-bill",
      },
      {
        titre: "Tri des mails et pièces jointes",
        texte: "Les pièces reçues sont rangées au bon endroit, sans classement à la main.",
        public: "Tous secteurs",
        icone: "t-mail",
      },
      {
        titre: "Contrats et bons de commande préremplis",
        texte: "Les champs se remplissent depuis vos modèles ; vous relisez avant signature.",
        public: "Services, négoce, BTP",
        icone: "t-pen",
      },
      {
        titre: "Extraction de vos PDF",
        texte: "Les données utiles de vos PDF partent dans votre tableau ou votre logiciel.",
        public: "Tous secteurs",
        icone: "t-folder-check",
      },
      {
        titre: "Rapprochement bancaire",
        texte: "L’IA propose les rapprochements ; vous traitez seulement les cas douteux.",
        public: "Comptabilité, toutes tailles",
        icone: "t-chart",
      },
      {
        titre: "Compte rendu de réunion",
        texte:
          "Le compte rendu est rédigé à partir de l’enregistrement ; vous corrigez et diffusez.",
        public: "Équipes, dirigeants",
        icone: "t-doc",
      },
      {
        titre: "Bons de commande",
        texte: "Le bon de commande est préparé depuis la demande validée.",
        public: "Négoce, industrie",
        icone: "t-box",
      },
    ],
    exemple: {
      recu: "Une facture fournisseur arrive",
      detail: "Facture-0481.pdf, reçue par mail.",
      prepare: "Saisie préparée par l’IA",
      texte:
        "Fournisseur : Dupont SARL · Échéance : 30 jours · Montant conforme au bon de commande. Un champ à vérifier : la TVA.",
      etat: "Prête à enregistrer après votre relecture",
    },
    h2Faq: { avant: "Vos ", accent: "questions", apres: " sur l’administratif" },
    contexte: "dans l’administratif",
    fin: { avant: "Fini la ", accent: "ressaisie", apres: "\u00a0?" },
    faq: [
      {
        q: "L’IA peut-elle se tromper sur une facture ?",
        r: "Oui, c’est possible, c’est pourquoi vous validez. L’IA signale les champs dont elle n’est pas sûre, comme la TVA ou une date, et vous relisez le lot avant l’enregistrement. Rien n’est comptabilisé sans votre accord, et chaque saisie corrigée sert à ajuster les règles de lecture pour les factures suivantes.",
      },
      {
        q: "Mes documents restent-ils dans mes outils ?",
        r: "Les documents sont lus là où ils sont déjà : boîte mail, dossiers partagés, logiciel de gestion. Où l’IA les traite, ce qu’elle en retient et qui peut y accéder sont décidés avec vous et écrits au devis, avant l’installation.",
      },
      {
        q: "L’IA fonctionne-t-elle avec mon logiciel comptable ?",
        r: "Dans la plupart des cas, oui : l’IA se relie au logiciel que vous utilisez déjà. La compatibilité avec votre logiciel est vérifiée avant le devis, pour que vous sachiez ce qui sera possible avant de vous engager. Si votre logiciel ne se relie pas directement, une autre voie, comme l’export de fichiers, est proposée au devis.",
      },
      {
        q: "Quelle tâche administrative automatiser en premier ?",
        r: "Celle qui revient le plus souvent : en général la saisie des factures ou le tri des mails. La Journée IA chiffre le gain de chaque tâche, en heures et en euros, et le rapport recommande l’ordre dans lequel les installer, pour que le premier gain se voie vite.",
      },
    ],
  },
  {
    slug: "ressources-humaines",
    nom: "Ressources humaines",
    carte: "Recruter, accueillir, former",
    teinte: "t2",
    icone: "t-people",
    title: "Automatiser vos tâches RH avec l’IA · Axion-IA.com",
    benefice:
      "Candidatures classées, réponses préparées, arrivées organisées : l’IA allège vos ressources humaines.",
    h1: { avant: "RH et IA : la même équipe accueille ", accent: "mieux", apres: "." },
    appui: "Des candidatures triées, des arrivées préparées.",
    enBref:
      "Côté ressources humaines, l’IA classe les candidatures, prépare les réponses et répond aux questions courantes des équipes. Axion-IA.com l’installe dans vos outils, partout en France, sur devis écrit ; vous décidez, l’IA prépare.",
    scene: [
      ["t-people", "Des candidatures arrivent"],
      ["t-spark", "L’IA les classe"],
      ["t-shield", "Vous choisissez qui rencontrer"],
    ],
    coches: ["CV", "Accueil", "Plannings"],
    tuiles: [
      {
        titre: "Tri des CV reçus",
        texte:
          "Les candidatures sont classées selon le poste, avec les raisons de chaque classement ; vous décidez qui rencontrer.",
        public: "Entreprises qui recrutent",
        icone: "t-people",
      },
      {
        titre: "Réponse aux candidats",
        texte:
          "Accusé de réception, convocation ou refus argumenté : chaque réponse est préparée, vous la relisez.",
        public: "Tous recruteurs",
        icone: "t-mail",
      },
      {
        titre: "Assistant sur vos procédures",
        texte:
          "Vos équipes posent leurs questions RH, informatique ou paie et obtiennent la réponse tirée de vos documents.",
        public: "Entreprises, associations, collectivités",
        icone: "t-chat",
      },
      {
        titre: "Fiches de poste",
        texte:
          "Une fiche de poste claire est rédigée à partir de vos besoins ; vous la relisez avant de la publier.",
        public: "Recruteurs, cabinets",
        icone: "t-doc",
      },
      {
        titre: "Accueil d’un nouveau salarié",
        texte:
          "Une série de messages et de rappels accompagne chaque arrivée, les premiers jours puis les premières semaines.",
        public: "Toutes tailles",
        icone: "t-flag",
      },
      {
        titre: "Plannings et congés",
        texte:
          "Les conflits de planning sont repérés à l’avance et des remplacements sont proposés.",
        public: "Restauration, commerce, santé, industrie",
        icone: "t-bell",
      },
      {
        titre: "Tendances d’absences et de départs",
        texte:
          "Un tableau de synthèse fait ressortir les tendances pour en parler à temps ; le cadre est fixé avec vous.",
        public: "Grandes équipes, services RH",
        icone: "t-chart",
      },
    ],
    exemple: {
      recu: "Une candidature arrive",
      detail: "CV n° 18, poste d’assistante commerciale.",
      prepare: "Fiche préparée par l’IA",
      texte:
        "Expérience en vente et en gestion de dossiers. Deux critères du poste à vérifier : le logiciel de gestion et la disponibilité.",
      etat: "Classée, à valider par vous",
    },
    h2Faq: { avant: "Vos ", accent: "questions", apres: " sur les ressources humaines" },
    contexte: "dans les ressources humaines",
    fin: { avant: "Des candidatures triées, des arrivées ", accent: "préparées", apres: "\u00a0?" },
    faq: [
      {
        q: "Qui décide de retenir un candidat ?",
        r: "Vous. L’IA classe les candidatures et explique chaque classement ; elle ne décide ni d’un refus ni d’une embauche. Chaque réponse aux candidats est préparée puis relue par vous. Les critères de classement sont écrits avec vous avant l’installation, et vous pouvez les modifier à tout moment si votre besoin de recrutement change.",
      },
      {
        q: "Les données des salariés et des candidats sont-elles protégées ?",
        r: "Les données RH sont sensibles : quelles données l’IA lit, où elles sont traitées et qui y accède sont décidés avec vous, puis écrits au devis avant toute installation. Vous savez ainsi précisément ce qui est lu, et par quoi.",
      },
      {
        q: "L’IA peut-elle répondre aux questions de mes salariés sur la paie ?",
        r: "Elle répond à partir de vos documents : règlement intérieur, notes de service, guides internes. Pour une situation personnelle ou un litige, elle transmet à la bonne personne avec le dossier résumé. Vous fixez ces règles avec nous, avant l’installation, et elles sont écrites au devis pour que chacun sache ce que l’assistant peut traiter.",
      },
      {
        q: "Par quelle tâche RH commencer ?",
        r: "Par celle qui occupe le plus votre équipe : souvent le tri des candidatures ou les réponses aux candidats en période de recrutement. La Journée IA chiffre le gain de chaque tâche, en heures et en euros, et son rapport recommande l’ordre d’installation le plus rentable.",
      },
    ],
  },
  {
    slug: "donnees-pilotage",
    nom: "Données et pilotage",
    carte: "Votre activité d’un coup d’œil",
    teinte: "t1",
    icone: "t-chart",
    title: "Automatiser votre pilotage avec l’IA · Axion-IA.com",
    benefice:
      "Chiffres réunis, anomalies signalées, prévisions préparées : l’IA éclaire vos décisions.",
    h1: { avant: "Données et IA : la même équipe pilote ", accent: "plus juste", apres: "." },
    appui: "Votre activité d’un coup d’œil.",
    enBref:
      "L’IA réunit vos chiffres, signale les écarts et prépare des prévisions. Axion-IA.com relie ces automatisations à vos outils, dans les entreprises, associations et administrations, partout en France, sur devis écrit ; vous gardez l’interprétation et la décision.",
    scene: [
      ["t-chart", "Vos chiffres arrivent"],
      ["t-spark", "L’IA les réunit"],
      ["t-shield", "Vous voyez l’essentiel"],
    ],
    coches: ["Tableaux", "Prévisions", "Alertes"],
    tuiles: [
      {
        titre: "Tableau de bord à jour",
        texte:
          "Chaque matin, vos chiffres clés et vos alertes sont réunis au même endroit, tirés de vos outils.",
        public: "Toutes tailles",
        icone: "t-chart",
      },
      {
        titre: "Analyse de vos clients",
        texte: "L’IA indique quels clients rapportent, lesquels coûtent, lesquels s’éloignent.",
        public: "B2B, e-commerce",
        icone: "t-people",
      },
      {
        titre: "Clients à risque",
        texte:
          "Vous êtes alerté quand un client montre des signes de départ, pour le rappeler à temps.",
        public: "Services récurrents",
        icone: "t-bell",
      },
      {
        titre: "Synthèse des retours clients",
        texte:
          "Avis, mails et sondages sont résumés : vous voyez les points qui reviennent le plus.",
        public: "Tous secteurs",
        icone: "t-star",
      },
      {
        titre: "Veille sur la concurrence",
        texte:
          "Un résumé régulier des prix, nouveautés et annonces de vos concurrents arrive dans votre boîte mail.",
        public: "E-commerce, B2B, commerce",
        icone: "t-search",
      },
      {
        titre: "Prévisions de vente",
        texte:
          "Une projection de vos ventes par produit et par client aide à acheter et à planifier.",
        public: "E-commerce, industrie, distribution",
        icone: "t-flag",
      },
      {
        titre: "Détection d’anomalies",
        texte:
          "Une erreur de stock, une dérive de coût ou une variation inhabituelle est signalée tôt.",
        public: "E-commerce, industrie, finance",
        icone: "t-shield",
      },
    ],
    exemple: {
      recu: "Lundi matin",
      detail: "Vos chiffres de la semaine sont à jour.",
      prepare: "Résumé préparé par l’IA",
      texte:
        "Les ventes progressent sur deux produits. Un client important n’a rien commandé depuis deux mois : à rappeler.",
      etat: "Prêt après votre relecture",
    },
    h2Faq: { avant: "Vos ", accent: "questions", apres: " sur le pilotage" },
    contexte: "dans les données et le pilotage",
    fin: { avant: "Votre activité d’un ", accent: "coup d’œil", apres: "\u00a0?" },
    faq: [
      {
        q: "D’où viennent les chiffres du tableau de bord ?",
        r: "Ils viennent de vos outils : comptabilité, CRM, boutique en ligne, tableurs. L’IA les relie et les met à jour ; elle n’invente aucun chiffre. Chaque indicateur indique sa source, ce qui permet de vérifier d’où il vient. En cas d’écart avec votre outil, vous le repérez et vous le faites corriger.",
      },
      {
        q: "Les prévisions sont-elles fiables ?",
        r: "Une prévision reste une estimation, calculée à partir de votre historique. Plus vos données sont complètes, plus elle est utile. Elle aide à décider, elle ne remplace pas votre jugement. La marge d’incertitude est affichée avec chaque projection, afin que vous sachiez quelle confiance lui accorder avant d’acheter ou de planifier.",
      },
      {
        q: "Faut-il des données très propres pour démarrer ?",
        r: "Non. On part de ce que vous avez, même dispersé dans des tableurs ou des exports. Si vos données sont exportables, on peut démarrer, et leur mise en ordre est précisée au devis, avant le début de l’installation, pour que vous sachiez ce qui sera fait et ce qui reste à votre charge.",
      },
      {
        q: "Que mettre en place d’abord pour piloter ?",
        r: "Le plus utile est souvent le tableau de bord : il réunit vos chiffres au même endroit et sert de base aux autres automatisations. La synthèse des retours clients vient ensuite. La Journée IA chiffre chaque gain, en heures et en euros, et classe l’ordre d’installation.",
      },
    ],
  },
  {
    slug: "metier-production",
    nom: "Métier et production",
    carte: "L’IA dans votre métier",
    teinte: "t4",
    icone: "t-helmet",
    title: "Automatiser votre métier avec l’IA · Axion-IA.com",
    benefice:
      "Chiffrage, commandes, tournées, rapports : l’IA prépare le travail propre à votre métier.",
    h1: { avant: "Métier et IA : la même équipe planifie ", accent: "mieux", apres: "." },
    appui: "L’IA dans votre métier.",
    enBref:
      "Chiffrage, commandes, tournées, rapports : l’IA prépare le travail propre à votre métier. Axion-IA.com l’installe dans vos outils, dans les entreprises, associations et administrations, partout en France, sur devis écrit ; le professionnel valide ce qui compte.",
    scene: [
      ["t-mail", "Une demande arrive"],
      ["t-spark", "L’IA prépare le dossier"],
      ["t-shield", "Vous validez"],
    ],
    coches: ["Chantiers", "Tournées", "Stocks"],
    tuiles: [
      {
        titre: "Chiffrage de chantier",
        texte:
          "À partir d’un brief ou de photos, un chiffrage détaillé est préparé ; vous le relisez et l’ajustez.",
        public: "Artisanat, BTP, rénovation",
        icone: "t-helmet",
      },
      {
        titre: "Menus et commandes fournisseurs",
        texte:
          "Menus et commandes sont proposés selon les arrivages, la saison et votre marge cible ; vous validez.",
        public: "Restauration, traiteurs, collectivités",
        icone: "t-box",
      },
      {
        titre: "Relecture de vos pièces juridiques",
        texte:
          "Contrats, CGV et accords sont relus avant signature, et les points à vérifier sont signalés. L’IA ne remplace pas un juriste.",
        public: "Cabinets, professions libérales",
        icone: "t-shield",
      },
      {
        titre: "Aide au diagnostic",
        texte:
          "L’IA propose des pistes à partir des symptômes et de l’historique ; le professionnel décide.",
        public: "SAV, santé, industrie",
        icone: "t-search",
      },
      {
        titre: "Tournées optimisées",
        texte:
          "Les tournées des techniciens ou des livreurs sont organisées pour réduire les trajets.",
        public: "Logistique, dépannage, livraison",
        icone: "t-flag",
      },
      {
        titre: "Rapports clients",
        texte:
          "Un rapport structuré et illustré est préparé à partir de vos notes et de vos photos.",
        public: "Conseil, immobilier, expertise",
        icone: "t-doc",
      },
      {
        titre: "Stocks et inventaire",
        texte: "L’IA prévoit les besoins et signale les ruptures ou les surstocks à traiter.",
        public: "Commerce, restauration, industrie",
        icone: "t-chart",
      },
    ],
    exemple: {
      recu: "Une demande de chiffrage arrive",
      detail: "Brief vocal et trois photos du chantier.",
      prepare: "Chiffrage préparé par l’IA",
      texte:
        "Matériaux, main-d’œuvre et marge sont détaillés ligne par ligne. Un point à vérifier : l’accès au chantier.",
      etat: "Prêt après votre relecture",
    },
    h2Faq: { avant: "Vos ", accent: "questions", apres: " sur votre métier" },
    contexte: "dans votre métier",
    fin: { avant: "L’IA dans ", accent: "votre métier", apres: "\u00a0?" },
    faq: [
      {
        q: "L’IA peut-elle remplacer un diagnostic professionnel ?",
        r: "Non. Elle propose des pistes et retrouve l’historique utile ; la décision reste à la personne qualifiée. Pour la santé et les domaines réglementés, le rôle de l’IA est cadré avec vous avant l’installation et écrit au devis, avec la liste des décisions qui restent à votre charge et celles que l’IA peut seulement préparer.",
      },
      {
        q: "Mon métier est très spécifique : est-ce possible ?",
        r: "Souvent oui, car on part de vos tâches réelles et de vos documents plutôt que d’un modèle générique. Si votre cas demande du sur-mesure, la fiche « IA sur mesure » explique comment c’est abordé, et le devis précise ce qui sera fait.",
      },
      {
        q: "Quels outils de mon métier peuvent être reliés ?",
        r: "Cela dépend de vos logiciels : chiffrage, gestion de stock, planning, caisse. Leur compatibilité est vérifiée avant le devis, pour que vous sachiez ce qui sera possible avant de vous engager. Les connexions retenues, outil par outil, sont listées au devis avant le début de l’installation.",
      },
      {
        q: "Par quelle automatisation de mon métier commencer ?",
        r: "Par la tâche la plus répétée de votre quotidien : souvent le chiffrage ou les rapports clients, qui reviennent à chaque dossier. La Journée IA chiffre le gain de chaque tâche, en heures et en euros, et son rapport recommande l’ordre dans lequel les installer.",
      },
    ],
  },
  {
    slug: "communication-interne",
    nom: "Communication interne",
    carte: "Chacun sait où chercher",
    teinte: "t3",
    icone: "t-chat",
    title: "Automatiser la communication interne · Axion-IA.com",
    benefice:
      "Réponses internes, réunions résumées, documents retrouvés : l’IA aide vos équipes à s’y retrouver.",
    h1: {
      avant: "Communication interne et IA : la même équipe retrouve ",
      accent: "plus vite",
      apres: ".",
    },
    appui: "Chacun sait où chercher.",
    enBref:
      "En communication interne, l’IA répond aux questions courantes, résume les réunions et retrouve vos documents. Axion-IA.com l’installe dans vos outils, dans les entreprises, associations et administrations, partout en France, sur devis écrit ; vos équipes gardent la main.",
    scene: [
      ["t-chat", "Une question arrive"],
      ["t-spark", "L’IA cherche la réponse"],
      ["t-shield", "L’équipe a sa réponse"],
    ],
    coches: ["Procédures", "Réunions", "Traduction"],
    tuiles: [
      {
        titre: "Assistant interne",
        texte:
          "RH, informatique, paie, procédures : vos équipes obtiennent une réponse tirée de vos documents.",
        public: "Toutes tailles",
        icone: "t-chat",
      },
      {
        titre: "Résumé des réunions",
        texte:
          "Décisions, actions et échéances sont résumées pour tous ; vous relisez avant la diffusion.",
        public: "Équipes de direction",
        icone: "t-doc",
      },
      {
        titre: "Traduction des échanges",
        texte:
          "Mails et documents sont traduits pour que des équipes de plusieurs pays se comprennent.",
        public: "Entreprises présentes dans plusieurs pays",
        icone: "t-pen",
      },
      {
        titre: "Recherche dans vos documents",
        texte: "Vos équipes retrouvent vite l’information cherchée dans Drive ou SharePoint.",
        public: "Toutes tailles",
        icone: "t-search",
      },
      {
        titre: "Procédures qualité et conformité",
        texte:
          "Vos procédures internes se consultent en langage naturel, sans parcourir de longs PDF.",
        public: "Industrie, santé, finance",
        icone: "t-shield",
      },
      {
        titre: "Newsletter interne",
        texte:
          "Une lettre interne claire est préparée chaque semaine ; vous la relisez avant l’envoi.",
        public: "Équipes nombreuses, télétravail",
        icone: "t-mail",
      },
    ],
    exemple: {
      recu: "Une question arrive",
      detail: "« Où trouver la note sur les congés ? »",
      prepare: "Réponse préparée par l’IA",
      texte:
        "La note est dans le dossier Ressources humaines, à la page 2. Source : note du mois dernier.",
      etat: "Prête à envoyer après votre relecture",
    },
    h2Faq: { avant: "Vos ", accent: "questions", apres: " sur la communication interne" },
    contexte: "dans la communication interne",
    fin: { avant: "Chacun sait où ", accent: "chercher", apres: "\u00a0?" },
    faq: [
      {
        q: "L’assistant interne peut-il se tromper ?",
        r: "Cela peut arriver, c’est pourquoi chaque réponse indique d’où elle vient : le document et le passage utilisés. Vos équipes peuvent vérifier, et vous corrigez la source si elle est périmée. Pour les sujets sensibles, la réponse renvoie vers la bonne personne plutôt que de trancher à sa place.",
      },
      {
        q: "Qui a accès aux documents lus par l’IA ?",
        r: "Seuls ceux que vous choisissez. L’IA ne lit que les dossiers désignés avec vous et respecte les droits d’accès de chacun : un salarié ne voit pas un document qu’il n’a pas le droit d’ouvrir. Ces règles sont écrites au devis.",
      },
      {
        q: "Nos documents sont dans plusieurs outils : est-ce un problème ?",
        r: "Non. L’IA peut lire plusieurs sources à la fois : Drive, SharePoint, dossiers partagés, messagerie. Les sources reliées sont listées au devis, avec ce que l’IA y lit et qui peut l’interroger. Vous pouvez en ajouter ou en retirer plus tard, d’un commun accord, par avenant au devis.",
      },
      {
        q: "Quel outil de communication interne installer d’abord ?",
        r: "Souvent l’assistant interne, parce qu’il évite à vos équipes les mêmes questions posées chaque semaine, ou le résumé des réunions. La Journée IA chiffre le gain de chaque tâche, en heures et en euros, et son rapport recommande l’ordre d’installation.",
      },
    ],
  },
];

export function fonctionParSlug(slug: string): FonctionV2027 | undefined {
  return FONCTIONS.find((f) => f.slug === slug);
}

/** Méta description d'une fonction : bénéfice + nombre d'automatisations (lu dans les tuiles, jamais tapé). */
export function descriptionFonction(f: FonctionV2027): string {
  return `${f.benefice} ${f.tuiles.length} tâches mises en place, sur devis écrit.`;
}

/** Fin de la 4e réponse de chaque fonction (maquette) : renvoie vers la demande de devis. */
export const PHRASE_AUTRE_TACHE = "Autre tâche ? Décrivez-la dans une demande de devis.";
/** Offres liées, au pied des fiches « fonction » et « brique » (audit GEO et SEO du 25/12/2026). */
export const LIENS_OFFRES = [
  { href: "/fr/journee-ia", libelle: "La Journée IA" },
  { href: "/fr/audit", libelle: "Audit IA" },
  { href: "/fr/formations", libelle: "Formations IA" },
] as const;
export const LIEN_DEVIS = { libelle: "demande de devis", href: "/fr/demande-devis" } as const;

/** Questions d'une fonction : la dernière se termine par la phrase « Autre tâche ? » (une seule fois). */
export function faqFonction(f: FonctionV2027): QuestionFaq[] {
  return f.faq.map((x, i) =>
    i === f.faq.length - 1 && !x.r.includes(PHRASE_AUTRE_TACHE)
      ? { q: x.q, r: `${x.r} ${PHRASE_AUTRE_TACHE}` }
      : { q: x.q, r: x.r },
  );
}
