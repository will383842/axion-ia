/**
 * Sites web IA v2027 : tout le texte du hub et du gabarit des 13 pages (source : maquettes `25-sites-web/`,
 * `GABARIT.md`, `FICHE-SEO.md`). Aucun prix tapé (le seul prix public, celui de la Journée IA, vient de `pricing.ts`),
 * aucun client, aucun chiffre de gain, aucune durée, aucun logo de marque (un monogramme seulement).
 * Titles et meta description des 13 sous-pages : ceux de l'ancienne page, inchangés (lus dans leur `page.tsx`).
 */
import { JOURNEE_IA_TIER, formatTierPrice } from "@/content/pricing";
import type { SitesWebSlug } from "@/content/sites-web";

export const CLE_HUB = "sites-web" as const;
export const CLE_GABARIT = "sites-web-gabarit" as const;
export const CLE_FEUILLE = "sites-web" as const;

export const CHEMIN_HUB = "/sites-web-augmentes";
export const DATE_MAJ_ISO = "2026-12-25";
export const DATE_MAJ_LISIBLE = "25 décembre 2026";

export interface QuestionSw {
  q: string;
  r: string;
  /** Fragment de `r` rendu en lien (même texte dans le JSON-LD, sans balise). */
  lien?: { texte: string; href: string };
}

/* ----------------------------------------------------------------------------------------------- HUB */

export const HUB_TITRE_META = "Chatbot IA : votre site répond aux clients · Axion-IA.com";
export const HUB_DESCRIPTION_META =
  "Un chatbot IA répond à vos clients sur votre site, à partir de vos pages, documents et fiches produit, et cite sa source. S’ajoute à votre site, sur devis.";
export const HUB_OG_ALT =
  "Sites web IA : votre site répond à vos clients, avec vos contenus. Axion-IA.com.";
export const HUB_H1 = {
  avant: "Sites web IA\u00a0: votre site ",
  accent: "répond",
  apres: " à vos clients, même le soir et le week-end",
};
export const HUB_BREF =
  "Un chatbot IA répond à vos visiteurs avec vos contenus et cite sa source. Au besoin, il passe la main.";

/** Exemple d'échange de la fenêtre de chat du héros (une illustration, jamais un vrai client). */
export const HUB_CHAT = {
  q1: "Vous êtes ouverts le samedi\u202f?",
  a1: "Oui, le samedi matin.",
  src: "Source : page Horaires",
  q2: "Je voudrais un devis sur mesure.",
  a2: "Je passe votre demande à une personne de l’équipe.",
};
export const CHAT_ARIA =
  "Exemple d’échange : un visiteur pose une question, l’assistant répond en citant la page source ; pour une demande particulière, il passe la main à une personne.";

export const HUB_TRIO = [
  {
    pic: "t-shield",
    titre: "Votre site reste intact",
    texte: "Design, structure et référencement restent en place.",
  },
  {
    pic: "t-box",
    titre: "Vos outils actuels conservés",
    texte: "L’IA se branche sur les outils que vous utilisez déjà.",
  },
  { pic: "t-pen", titre: "Vous relisez", texte: "Vous ajustez avant la mise en ligne." },
] as const;

export const HUB_BRIQUES: ReadonlyArray<{
  slug: SitesWebSlug;
  voir: string;
  titre: string;
  texte: string;
  teinte: "a" | "b" | "c" | "d";
}> = [
  {
    slug: "chatbot-rag",
    voir: "Voir l’assistant",
    titre: "Un assistant qui répond",
    texte: "Avec vos contenus, source à l’appui.",
    teinte: "a",
  },
  {
    slug: "recherche-semantique",
    voir: "Voir la recherche",
    titre: "Recherche qui comprend",
    texte: "Le client tape ce qu’il cherche.",
    teinte: "b",
  },
  {
    slug: "recommandation",
    voir: "Voir les recommandations",
    titre: "Recommandation de produits",
    texte: "Chaque visiteur voit le bon suivant.",
    teinte: "c",
  },
  {
    slug: "personnalisation",
    voir: "Voir la personnalisation",
    titre: "Personnaliser votre site",
    texte: "Le site s’adapte à qui le visite.",
    teinte: "d",
  },
];

export const PLATEFORMES: ReadonlyArray<{ slug: SitesWebSlug; nom: string; lettre: string }> = [
  { slug: "wordpress", nom: "WordPress", lettre: "W" },
  { slug: "woocommerce", nom: "WooCommerce", lettre: "Wc" },
  { slug: "shopify", nom: "Shopify", lettre: "S" },
  { slug: "prestashop", nom: "PrestaShop", lettre: "P" },
  { slug: "magento", nom: "Magento", lettre: "M" },
  { slug: "sans-refonte", nom: "Autre site", lettre: "+" },
];

export const HUB_PAGE_BLANCHE: ReadonlyArray<{
  slug: SitesWebSlug;
  voir: string;
  pic: string;
  titre: string;
  texte: string;
}> = [
  {
    slug: "plateforme-native",
    voir: "Voir la plateforme",
    pic: "t-box",
    titre: "Une plateforme sur mesure",
    texte: "L’IA pensée dès la conception, sur vos données.",
  },
  {
    slug: "creer-saas-ia",
    voir: "Voir votre idée de produit",
    pic: "t-spark",
    titre: "Votre idée de produit",
    texte: "Construite par étapes, que vous testez.",
  },
  {
    slug: "ux-ui-product-design",
    voir: "Voir le design",
    pic: "t-pen",
    titre: "Le design avant le code",
    texte: "Maquettes et prototype testable.",
  },
];

export const HUB_ETAPES = [
  { titre: "Vous décrivez votre site", texte: "En visio ou par téléphone." },
  { titre: "On cadre le projet avec vous", texte: "Périmètre, briques et devis écrit." },
  { titre: "On construit, vous testez", texte: "Étape par étape, sur vos propres cas." },
  { titre: "Votre assistant est en ligne", texte: "Relais humain réglé, ajustements ensuite." },
] as const;

export const HUB_GARDE_FOUS = [
  { pic: "t-doc", titre: "Il cite ses sources", texte: "Chaque réponse indique sa page." },
  { pic: "t-handshake", titre: "Il passe la main", texte: "Une personne reprend si besoin." },
  { pic: "t-chat", titre: "Il se présente", texte: "Assistant automatique, jamais une personne." },
] as const;

/** Villes de la couverture (pages `par-ville/*` existantes) : les liens du hub vers elles sont conservés. */
export const HUB_VILLES: ReadonlyArray<{ slug: string; nom: string }> = [
  { slug: "paris", nom: "Paris" },
  { slug: "lyon", nom: "Lyon" },
  { slug: "marseille", nom: "Marseille" },
  { slug: "toulouse", nom: "Toulouse" },
  { slug: "bordeaux", nom: "Bordeaux" },
  { slug: "nantes", nom: "Nantes" },
  { slug: "lille", nom: "Lille" },
  { slug: "strasbourg", nom: "Strasbourg" },
  { slug: "rennes", nom: "Rennes" },
  { slug: "saint-etienne", nom: "Saint-Étienne" },
];

export const MICRO_APPEL = "Un échange, en visio ou par téléphone, gratuit et sans engagement.";

const prixJournee = (): string => formatTierPrice(JOURNEE_IA_TIER, "fr");

/** FAQ du hub : 7 questions, texte visible = FAQPage. Le prix de la Journée IA est LU de `pricing.ts`. */
export function faqHub(): ReadonlyArray<QuestionSw> {
  return [
    {
      q: "Qu’est-ce qu’un chatbot IA pour site web ?",
      r: "Un chatbot IA pour site web est un assistant qui répond à vos visiteurs à partir de vos propres contenus : pages, documents, fiches produit. Il s’ajoute à votre site actuel, sans le remplacer, et se présente toujours comme un assistant automatique. Les garde-fous qui encadrent ses réponses sont détaillés plus haut sur cette page.",
    },
    {
      q: "Faut-il refaire mon site pour ajouter l’IA ?",
      r: "Non, dans la grande majorité des cas. L’assistant s’ajoute à votre site par une extension, un petit module ou une connexion à vos contenus, sans toucher à votre design ni à votre structure. Si votre plateforme est très ancienne ou ne permet aucune connexion, nous vous le disons dès le premier échange, et nous regardons ensemble une autre voie.",
    },
    {
      q: "Sur quels sites l’assistant peut-il être ajouté ?",
      r: "Un chatbot IA peut être ajouté à WordPress, WooCommerce, Shopify, PrestaShop et Magento, mais aussi à un site fait sur mesure : toute plateforme qui permet de lire vos contenus convient. Chaque plateforme a sa page, avec ses particularités, ses extensions et les contenus que l’assistant peut utiliser.",
    },
    {
      q: "Comment évite-t-il d’inventer une réponse ?",
      r: "Un chatbot IA s’appuie sur vos contenus et indique, en général, la page d’où vient sa réponse. Quand la question sort de votre sujet ou qu’il n’a pas l’information, il le dit et transmet la demande à une personne. Vous relisez et ajustez ses réponses avant la mise en ligne, sur vos propres cas.",
    },
    {
      q: "Où passent les données de mes visiteurs ?",
      r: "Les données de vos visiteurs sont celles que l’assistant reçoit quand ils lui écrivent. Vous savez avant de signer comment elles sont traitées : le devis écrit le précise avant tout projet. L’assistant se présente toujours comme un assistant automatique, et jamais comme une personne.",
    },
    {
      q: "Combien coûte un chatbot IA sur mon site ?",
      r: `Un assistant IA sur votre site est facturé sur devis écrit, après un échange sur votre site. Le prix dépend de la plateforme, de la quantité de contenus et des briques choisies : assistant, recherche, recommandation, personnalisation. Le seul prix affiché publiquement par Axion-IA.com est celui de la Journée IA : ${prixJournee()}.`,
    },
    {
      q: "Comment démarrer un chatbot IA sur mon site ?",
      r: "Pour ajouter un chatbot IA à votre site, commencez par un échange, en visio ou par téléphone, gratuit et sans engagement : vous décrivez votre site et les questions que vos visiteurs posent le plus. Pour repérer où l’IA vous fait gagner du temps dans toute l’entreprise, la Journée IA se tient dans vos locaux, partout en France.",
    },
  ];
}

export const HUB_LIENS_FIN: ReadonlyArray<{ texte: string; href: string }> = [
  { texte: "La Journée IA", href: "/fr/journee-ia" },
  { texte: "Mise en place de l’IA", href: "/fr/implementation" },
  { texte: "Audit IA", href: "/fr/audit" },
  { texte: "Nous écrire", href: "/fr/contact?type=sites-web" },
  // Liens du corps de l'ancienne page, absents de la maquette et gardés pour le maillage (FICHE-SEO, « perdus à reporter »).
  { texte: "Formations IA", href: "/fr/formations" },
  { texte: "Coaching IA", href: "/fr/un-a-un" },
  { texte: "Visibilité de l’entreprise", href: "/fr/visibilite-entreprise" },
];

/* ------------------------------------------------------------------------------------ GABARIT (13) */

export interface PageSiteWeb {
  slug: SitesWebSlug;
  /** Nom court : fil d'Ariane, H2 de FAQ, titre de fin. */
  nom: string;
  /** Monogramme de la plateforme (aucun logo de marque). */
  lettre: string;
  variante: "plateforme" | "brique" | "page-blanche";
  h1: { avant: string; accent: string; apres: string };
  /** Phrase citable, 20 mots au plus. */
  bref: string;
  chat: { q1: string; a1: string; src: string; q2: string; a2: string };
  ben: ReadonlyArray<{ pic: string; titre: string; texte: string }>;
  non: { k: string; t: string; d: string };
  oui: { k: string; t: string; d: string };
  etapes: ReadonlyArray<{ titre: string; texte: string }>;
  faq: ReadonlyArray<QuestionSw>;
  /** Pages voisines (slugs), dans l'ordre. */
  voisines: ReadonlyArray<SitesWebSlug>;
  fin: { avant: string; accent: string; apres: string };
}

const NOM_COURT: Record<SitesWebSlug, string> = {
  "chatbot-rag": "Assistant IA",
  "recherche-semantique": "Recherche intelligente",
  recommandation: "Recommandation",
  personnalisation: "Personnalisation",
  "sans-refonte": "Autre site",
  wordpress: "WordPress",
  woocommerce: "WooCommerce",
  shopify: "Shopify",
  prestashop: "PrestaShop",
  magento: "Magento",
  "plateforme-native": "Plateforme sur mesure",
  "creer-saas-ia": "Votre produit en ligne",
  "ux-ui-product-design": "Design UX/UI",
};
export const nomCourt = (s: SitesWebSlug): string => NOM_COURT[s];

const LETTRE: Record<SitesWebSlug, string> = {
  "chatbot-rag": "IA",
  "recherche-semantique": "?",
  recommandation: "+1",
  personnalisation: "Vous",
  "sans-refonte": "+",
  wordpress: "W",
  woocommerce: "Wc",
  shopify: "S",
  prestashop: "P",
  magento: "M",
  "plateforme-native": "□",
  "creer-saas-ia": "□",
  "ux-ui-product-design": "✎",
};
export const lettreDe = (s: SitesWebSlug): string => LETTRE[s];

const CHAT_STANDARD = {
  src: "Source : page du site",
  q2: "Je veux parler à quelqu’un.",
  a2: "Je préviens votre équipe.",
};

const PLATEFORMES_AUTRES = (sauf: SitesWebSlug): SitesWebSlug[] =>
  (
    [
      "wordpress",
      "woocommerce",
      "shopify",
      "prestashop",
      "magento",
      "sans-refonte",
    ] as SitesWebSlug[]
  ).filter((s) => s !== sauf);

export const PAGES: Readonly<Record<SitesWebSlug, PageSiteWeb>> = {
  wordpress: {
    slug: "wordpress",
    nom: "WordPress",
    lettre: "W",
    variante: "plateforme",
    h1: {
      avant: "Votre site ",
      accent: "WordPress",
      apres: " répond à vos visiteurs, même le soir",
    },
    bref: "Un assistant IA répond avec vos articles WordPress et cite sa source. Au besoin, il passe la main.",
    chat: {
      q1: "Avez-vous un article sur les retours\u202f?",
      a1: "Oui, voici l’article sur le sujet.",
      src: "Source : article du blog",
      q2: "Je veux parler à quelqu’un.",
      a2: "Je préviens votre équipe.",
    },
    ben: [
      {
        pic: "t-doc",
        titre: "Des réponses ancrées",
        texte: "Vos articles et pages, source citée.",
      },
      {
        pic: "t-bolt",
        titre: "Léger pour le site",
        texte: "Un module léger, testé sur vos pages clés.",
      },
    ],
    non: {
      k: "Refaire",
      t: "Un site qui marche, à refaire",
      d: "Une refonte met votre référencement en jeu.",
    },
    oui: {
      k: "Ajouter",
      t: "Un assistant par-dessus",
      d: "L’IA se greffe sur l’existant, sans toucher à ce qui marche.",
    },
    etapes: [
      {
        titre: "On regarde votre WordPress",
        texte: "Thème, extensions, contenus : ce qui sert de source.",
      },
      {
        titre: "On prépare vos contenus",
        texte: "Articles, pages, FAQ deviennent la source des réponses.",
      },
      {
        titre: "On l’ajoute proprement",
        texte: "Un module léger, sans conflit, testé sur vos propres cas.",
      },
      { titre: "On met en ligne", texte: "Relais humain réglé, puis ajustements." },
    ],
    faq: [
      {
        q: "Faut-il changer de thème ou d’extensions ?",
        r: "Non, il n’est pas nécessaire de changer de thème ni d’extensions : l’assistant s’ajoute par-dessus votre WordPress existant, sans toucher à votre thème ni à vos extensions. Votre site garde son apparence, ses pages et son référencement, avec un assistant en plus pour répondre à vos visiteurs.",
      },
      {
        q: "Le chatbot IA lit-il mes articles et mes pages WordPress ?",
        r: "Oui : un chatbot IA sur WordPress prend vos articles, vos pages et votre FAQ comme source de ses réponses. Il s’appuie sur ces contenus, indique en général la page d’où vient la réponse et dit quand il ne sait pas, avant de passer la main à une personne de votre équipe.",
      },
      {
        q: "Le chatbot ralentit-il mon site WordPress ?",
        r: "Un chatbot IA sur WordPress est ajouté comme un module léger. Dites-nous, lors de l’échange, quelles pages de votre WordPress comptent le plus pour vos visiteurs : nous les testons en priorité, avant la mise en ligne, avec votre équipe.",
      },
      {
        q: "Et si j’ai WooCommerce ?",
        r: "L’assistant peut s’appuyer sur vos fiches produit et vos pages pour répondre aux questions de vos clients. Une page est consacrée à WooCommerce, avec ses particularités de boutique.",
        lien: { texte: "WooCommerce", href: "/fr/sites-web-augmentes/woocommerce" },
      },
      {
        q: "Fonctionne-t-il avec mes extensions WordPress ?",
        r: "Oui, dans la plupart des cas : il s’ajoute sans modifier vos extensions. Si l’une d’elles gère des contenus particuliers, comme des traductions, des formulaires ou des abonnements, dites-le lors de l’échange : nous regardons ensemble ce que l’assistant peut lire sur votre site.",
      },
    ],
    voisines: [...PLATEFORMES_AUTRES("wordpress"), "chatbot-rag", "recherche-semantique"],
    fin: { avant: "Votre WordPress répond, ", accent: "vos équipes avancent", apres: "" },
  },

  woocommerce: {
    slug: "woocommerce",
    nom: "WooCommerce",
    lettre: "Wc",
    variante: "plateforme",
    h1: {
      avant: "Votre boutique ",
      accent: "WooCommerce",
      apres: " répond à vos clients, même le soir",
    },
    bref: "Un assistant IA répond avec vos fiches produit WooCommerce et cite sa source. Au besoin, il passe la main.",
    chat: {
      q1: "Ce modèle existe en bleu\u202f?",
      a1: "Oui, voici la fiche produit.",
      src: "Source : fiche produit",
      q2: "Je veux modifier ma commande.",
      a2: "Je transmets votre demande à l’équipe.",
    },
    ben: [
      { pic: "t-cart", titre: "Des fiches qui répondent", texte: "Vos produits, source citée." },
      {
        pic: "t-people",
        titre: "Le relais humain reste",
        texte: "Une personne reprend les cas délicats.",
      },
    ],
    non: {
      k: "Refaire",
      t: "Une boutique à reconstruire",
      d: "Changer de boutique met vos ventes en jeu.",
    },
    oui: {
      k: "Ajouter",
      t: "Un assistant dans la boutique",
      d: "L’IA se greffe sur votre WooCommerce, sans toucher au tunnel de commande.",
    },
    etapes: [
      {
        titre: "On regarde votre boutique",
        texte: "Catalogue, extensions, pages d’aide : ce qui sert de source.",
      },
      {
        titre: "On prépare vos fiches",
        texte: "Produits, livraison et retours deviennent la source des réponses.",
      },
      {
        titre: "On l’ajoute sans toucher au panier",
        texte: "Un module léger, testé sur vos parcours d’achat.",
      },
      { titre: "On met en ligne", texte: "Relais humain réglé, puis ajustements." },
    ],
    faq: [
      {
        q: "L’assistant lit-il mes fiches produit WooCommerce ?",
        r: "Oui : un assistant IA sur WooCommerce prend vos fiches produit, vos pages de livraison et de retours comme source de ses réponses. Il indique en général la page d’où vient sa réponse et dit quand il ne sait pas, avant de passer la main à une personne.",
      },
      {
        q: "Touche-t-il à mon tunnel de commande ?",
        r: "Non. L’assistant répond aux questions des visiteurs, mais il ne modifie ni votre panier ni votre paiement. Votre tunnel de commande reste tel qu’il est, et nous testons l’ajout sur vos parcours d’achat avant la mise en ligne avec votre équipe.",
      },
      {
        q: "Peut-il répondre sur l’état d’une commande ?",
        r: "Cela dépend de ce que votre boutique permet de lire. Dites-nous, lors de l’échange, quelles questions vos clients posent le plus : nous regardons ensemble ce que l’assistant peut traiter seul, et ce qu’il doit transmettre à une personne.",
      },
      {
        q: "Fonctionne-t-il avec mes extensions WooCommerce ?",
        r: "Dans la plupart des cas, oui : il s’ajoute sans modifier vos extensions. Si l’une d’elles gère des produits particuliers, comme des abonnements ou des variantes, signalez-le lors de l’échange pour que nous regardions ce qu’il peut lire.",
      },
      {
        q: "Et si mon site est seulement sous WordPress ?",
        r: "Une page décrit l’ajout d’un assistant à un site WordPress sans boutique, avec vos articles et vos pages comme source de réponses, et sans toucher à votre thème ni à vos extensions.",
        lien: {
          texte: "ajout d’un assistant à un site WordPress",
          href: "/fr/sites-web-augmentes/wordpress",
        },
      },
    ],
    voisines: [...PLATEFORMES_AUTRES("woocommerce"), "recommandation"],
    fin: {
      avant: "Votre boutique WooCommerce répond, ",
      accent: "vos équipes avancent",
      apres: "",
    },
  },

  shopify: {
    slug: "shopify",
    nom: "Shopify",
    lettre: "S",
    variante: "plateforme",
    h1: {
      avant: "Votre boutique ",
      accent: "Shopify",
      apres: " répond à vos clients, même le soir",
    },
    bref: "Un assistant IA répond avec vos fiches produit Shopify et cite sa source. Au besoin, il passe la main.",
    chat: {
      q1: "Livrez-vous en point relais\u202f?",
      a1: "Oui, voici la page Livraison.",
      src: "Source : page Livraison",
      q2: "Mon colis n’est pas arrivé.",
      a2: "Je préviens votre équipe.",
    },
    ben: [
      {
        pic: "t-cart",
        titre: "Des réponses sur vos produits",
        texte: "Fiches et pages d’aide, source citée.",
      },
      {
        pic: "t-bolt",
        titre: "Votre thème ne change pas",
        texte: "L’assistant s’ajoute à la boutique existante.",
      },
    ],
    non: {
      k: "Refaire",
      t: "Une boutique à refaire",
      d: "Changer de thème ou de boutique met vos ventes en jeu.",
    },
    oui: {
      k: "Ajouter",
      t: "Un assistant dans la boutique",
      d: "L’IA s’ajoute à votre Shopify, sans toucher à votre thème.",
    },
    etapes: [
      {
        titre: "On regarde votre boutique",
        texte: "Thème, applications, pages d’aide : ce qui sert de source.",
      },
      {
        titre: "On prépare vos contenus",
        texte: "Fiches produit, livraison et retours deviennent la source.",
      },
      {
        titre: "On l’ajoute proprement",
        texte: "Un module léger, testé sur vos parcours d’achat.",
      },
      { titre: "On met en ligne", texte: "Relais humain réglé, puis ajustements." },
    ],
    faq: [
      {
        q: "Faut-il changer de thème Shopify ?",
        r: "Non. L’assistant s’ajoute à votre boutique existante, sans changer votre thème ni votre structure. Votre boutique garde son apparence et son référencement, avec un assistant en plus pour répondre à vos clients pendant qu’ils parcourent vos produits.",
      },
      {
        q: "Que lit l’assistant dans ma boutique Shopify ?",
        r: "Il lit ce que vous choisissez de lui confier : fiches produit, pages de livraison, de retours et d’aide. Il s’appuie sur ces contenus, indique en général la page d’où vient sa réponse, et dit quand il ne sait pas.",
      },
      {
        q: "Est-ce compatible avec mes applications Shopify ?",
        r: "Dans la plupart des cas, oui : il s’ajoute sans remplacer vos applications. Si l’une d’elles gère des avis, des abonnements ou des traductions, signalez-le lors de l’échange : nous regardons ensemble ce que l’assistant peut lire.",
      },
      {
        q: "Peut-il suivre une commande ?",
        r: "Cela dépend de ce que vous voulez lui ouvrir. Par défaut, il répond sur vos contenus et transmet à une personne les demandes qui touchent une commande précise. Nous en parlons lors de l’échange, à partir des questions que vos clients posent.",
      },
      {
        q: "Et pour un thème très personnalisé ?",
        r: "Un thème très personnalisé se regarde au cas par cas. Décrivez-le lors de l’échange : nous vous disons si l’ajout est simple, ou si une autre voie est préférable, avant tout devis.",
      },
    ],
    voisines: [...PLATEFORMES_AUTRES("shopify"), "recommandation"],
    fin: { avant: "Votre Shopify répond, ", accent: "vos équipes avancent", apres: "" },
  },

  prestashop: {
    slug: "prestashop",
    nom: "PrestaShop",
    lettre: "P",
    variante: "plateforme",
    h1: {
      avant: "Votre boutique ",
      accent: "PrestaShop",
      apres: " répond à vos clients, même le soir",
    },
    bref: "Un assistant IA répond avec vos fiches produit PrestaShop et cite sa source. Au besoin, il passe la main.",
    chat: {
      q1: "Avez-vous cette taille en stock\u202f?",
      a1: "Voici la fiche du produit.",
      src: "Source : fiche produit",
      q2: "Je veux un devis pour une grosse commande.",
      a2: "Je passe votre demande à l’équipe.",
    },
    ben: [
      { pic: "t-cart", titre: "Des fiches qui répondent", texte: "Votre catalogue, source citée." },
      {
        pic: "t-globe",
        titre: "Fiches dans plusieurs langues",
        texte: "Le catalogue peut être traduit avec vous.",
      },
    ],
    non: {
      k: "Refaire",
      t: "Une boutique à migrer",
      d: "Migrer un catalogue met vos ventes en jeu.",
    },
    oui: {
      k: "Ajouter",
      t: "Un assistant dans la boutique",
      d: "L’IA s’ajoute à votre PrestaShop, sans migration.",
    },
    etapes: [
      {
        titre: "On regarde votre PrestaShop",
        texte: "Version, modules, catalogue : ce qui sert de source.",
      },
      {
        titre: "On prépare vos fiches",
        texte: "Produits, livraison et retours deviennent la source.",
      },
      {
        titre: "On l’ajoute proprement",
        texte: "Un module léger, testé sur vos parcours d’achat.",
      },
      { titre: "On met en ligne", texte: "Relais humain réglé, puis ajustements." },
    ],
    faq: [
      {
        q: "Faut-il migrer ma boutique PrestaShop ?",
        r: "Non. L’assistant s’ajoute à votre PrestaShop actuel, sans migration ni changement de thème. Si votre version est très ancienne, nous vous le disons dès le premier échange et nous regardons ensemble la meilleure voie pour votre boutique.",
      },
      {
        q: "L’assistant lit-il mon catalogue PrestaShop ?",
        r: "Oui : il peut s’appuyer sur vos fiches produit, vos catégories et vos pages d’aide. Il indique en général la page d’où vient sa réponse et dit quand il ne sait pas, avant de passer la main à une personne de votre équipe.",
      },
      {
        q: "Peut-on aussi enrichir ou traduire les fiches produit ?",
        r: "C’est une autre brique, que nous pouvons étudier avec vous : rédiger ou traduire des fiches produit avec l’IA, que votre équipe relit avant publication. Elle se décide après l’échange, selon la taille de votre catalogue.",
      },
      {
        q: "Est-ce compatible avec mes modules PrestaShop ?",
        r: "Dans la plupart des cas, oui : l’assistant s’ajoute sans remplacer vos modules. Si l’un d’eux gère des contenus particuliers, signalez-le lors de l’échange pour que nous regardions ce que l’assistant peut lire.",
      },
      {
        q: "Et si j’ai une boutique multilingue ?",
        r: "Dites-nous les langues de votre boutique lors de l’échange. L’assistant doit répondre dans la langue du visiteur à partir de contenus qui existent dans cette langue : nous regardons ensemble ce qui est déjà prêt et ce qu’il reste à préparer.",
      },
    ],
    voisines: [...PLATEFORMES_AUTRES("prestashop"), "recommandation"],
    fin: { avant: "Votre PrestaShop répond, ", accent: "vos équipes avancent", apres: "" },
  },

  magento: {
    slug: "magento",
    nom: "Magento",
    lettre: "M",
    variante: "plateforme",
    h1: {
      avant: "Votre boutique ",
      accent: "Magento",
      apres: " répond à vos clients, même le soir",
    },
    bref: "Un assistant IA répond avec votre catalogue Magento et cite sa source. Au besoin, il passe la main.",
    chat: {
      q1: "Je cherche une pièce compatible.",
      a1: "Voici les fiches qui correspondent.",
      src: "Source : fiche produit",
      q2: "Je veux un tarif pour mon compte.",
      a2: "Je transmets votre demande à l’équipe.",
    },
    ben: [
      { pic: "t-search", titre: "Retrouver le bon produit", texte: "Même dans un gros catalogue." },
      {
        pic: "t-people",
        titre: "Des conseils par compte",
        texte: "Utile pour vos clients professionnels.",
      },
    ],
    non: {
      k: "Refaire",
      t: "Une plateforme à reconstruire",
      d: "Reconstruire un gros catalogue met vos ventes en jeu.",
    },
    oui: {
      k: "Ajouter",
      t: "Un assistant par-dessus",
      d: "L’IA s’ajoute à votre Magento, sans toucher à ce qui tourne.",
    },
    etapes: [
      {
        titre: "On regarde votre Magento",
        texte: "Version, extensions, catalogue : ce qui sert de source.",
      },
      {
        titre: "On prépare vos contenus",
        texte: "Fiches, attributs et pages d’aide deviennent la source.",
      },
      { titre: "On l’ajoute proprement", texte: "Un module testé sur vos parcours d’achat." },
      { titre: "On met en ligne", texte: "Relais humain réglé, puis ajustements." },
    ],
    faq: [
      {
        q: "L’assistant tient-il avec un gros catalogue Magento ?",
        r: "C’est précisément un cas où il aide : un visiteur décrit ce qu’il cherche, et l’assistant retrouve les fiches qui correspondent. La taille de votre catalogue se regarde lors de l’échange, pour choisir la bonne façon de le préparer.",
      },
      {
        q: "Peut-il s’adapter à mes clients professionnels ?",
        r: "Oui, c’est une piste fréquente : des conseils et des réponses selon le compte du client. Elle se décide avec vous, selon ce que votre Magento permet de lire et ce que vous voulez ouvrir à l’assistant.",
      },
      {
        q: "Faut-il migrer vers une autre plateforme ?",
        r: "Non. L’assistant s’ajoute à votre Magento actuel, sans migration. Si votre version ou vos extensions posent problème, nous vous le disons dès le premier échange, avant tout devis.",
      },
      {
        q: "Est-ce compatible avec mes extensions et mon ERP ?",
        r: "Dans la plupart des cas, il s’ajoute sans modifier vos extensions. Si votre catalogue vient d’un outil de gestion ou d’un ERP, dites-le lors de l’échange : nous regardons ensemble d’où l’assistant peut lire les informations.",
      },
      {
        q: "Qui s’occupe de l’ajout ?",
        r: "Notre équipe, avec la vôtre : vous décrivez votre boutique, nous préparons et ajoutons l’assistant, puis vous le testez sur vos propres cas avant la mise en ligne.",
        lien: { texte: "vous décrivez votre boutique", href: "/fr/appel" },
      },
    ],
    voisines: [...PLATEFORMES_AUTRES("magento"), "recommandation"],
    fin: { avant: "Votre Magento répond, ", accent: "vos équipes avancent", apres: "" },
  },

  "sans-refonte": {
    slug: "sans-refonte",
    nom: "Autre site",
    lettre: "+",
    variante: "plateforme",
    h1: { avant: "Ajouter l’IA à son site ", accent: "sans refonte", apres: ", quel qu’il soit" },
    bref: "Un assistant IA s’ajoute à votre site actuel et répond avec vos contenus. Au besoin, il passe la main.",
    chat: {
      ...CHAT_STANDARD,
      q1: "Où trouver vos tarifs de livraison\u202f?",
      a1: "Voici la page concernée.",
      src: "Source : page du site",
    },
    ben: [
      {
        pic: "t-shield",
        titre: "Votre site ne change pas",
        texte: "Design et référencement restent en place.",
      },
      {
        pic: "t-bolt",
        titre: "Un ajout, pas une refonte",
        texte: "L’IA se greffe sur ce qui existe.",
      },
    ],
    non: {
      k: "Refaire",
      t: "Un site à tout reprendre",
      d: "Une refonte met votre référencement en jeu.",
    },
    oui: {
      k: "Ajouter",
      t: "Un assistant par-dessus",
      d: "L’IA se greffe sur l’existant, sans toucher à ce qui marche.",
    },
    etapes: [
      { titre: "On regarde votre site", texte: "Technologie, contenus : ce qui sert de source." },
      { titre: "On cherche la bonne voie", texte: "Module, connexion ou lecture de vos pages." },
      { titre: "On l’ajoute proprement", texte: "Testé sur vos pages clés avec votre équipe." },
      { titre: "On met en ligne", texte: "Relais humain réglé, puis ajustements." },
    ],
    faq: [
      {
        q: "Mon site est fait sur mesure : est-ce possible ?",
        r: "Oui, dans la plupart des cas. Toute plateforme qui permet de lire vos contenus convient, qu’elle soit connue ou développée pour vous. Décrivez-la lors de l’échange : nous vous disons si l’ajout est simple ou s’il demande une autre voie.",
      },
      {
        q: "Faut-il toucher au code de mon site ?",
        r: "Le moins possible. L’assistant s’ajoute en général par un petit module ou une connexion, sans reprendre votre design ni votre structure. Ce point se précise lors de l’échange, selon la façon dont votre site est fait.",
      },
      {
        q: "Que se passe-t-il si mon site est très ancien ?",
        r: "Nous vous le disons dès le premier échange, avant tout devis. Si l’ajout n’est pas raisonnable, nous regardons ensemble une autre voie, plutôt que de vous proposer quelque chose de fragile.",
      },
      {
        q: "Mon référencement est-il touché ?",
        r: "L’ajout se fait sans changer vos pages ni leurs adresses. Votre référencement reste en place : c’est justement l’intérêt d’ajouter un assistant plutôt que de refaire le site.",
      },
      {
        q: "Quelles briques peut-on ajouter ?",
        r: "Un assistant qui répond, une recherche qui comprend, des recommandations de produits, une personnalisation du site. Chacune a sa page et se choisit selon ce que vos visiteurs cherchent le plus.",
        lien: { texte: "Un assistant qui répond", href: "/fr/sites-web-augmentes/chatbot-rag" },
      },
    ],
    voisines: ["wordpress", "woocommerce", "shopify", "prestashop", "magento", "plateforme-native"],
    fin: { avant: "Votre site répond, ", accent: "vos équipes avancent", apres: "" },
  },

  "chatbot-rag": {
    slug: "chatbot-rag",
    nom: "Assistant IA",
    lettre: "IA",
    variante: "brique",
    h1: { avant: "Un assistant IA qui ", accent: "répond", apres: " avec vos documents" },
    bref: "Un assistant IA répond avec vos documents et cite sa source. Au besoin, une personne prend le relais.",
    chat: {
      q1: "Quelle est votre politique de retour\u202f?",
      a1: "Voici ce que dit votre page Retours.",
      src: "Source : page Retours",
      q2: "Je veux parler à quelqu’un.",
      a2: "Je préviens votre équipe.",
    },
    ben: [
      {
        pic: "t-doc",
        titre: "Des réponses sourcées",
        texte: "Les réponses peuvent indiquer leur page.",
      },
      {
        pic: "t-handshake",
        titre: "Il sait passer la main",
        texte: "Hors sujet, une personne reprend.",
      },
    ],
    non: {
      k: "Inventer",
      t: "Un assistant qui devine",
      d: "Il répond sans source, et vous ne savez pas d’où vient la réponse.",
    },
    oui: {
      k: "Citer sa source",
      t: "Un assistant qui s’appuie",
      d: "Il répond avec vos documents et indique la page d’où vient la réponse.",
    },
    etapes: [
      { titre: "On rassemble vos documents", texte: "Pages, PDF, fiches : ce qui sert de source." },
      {
        titre: "On règle ce qu’il peut dire",
        texte: "Les sujets permis, et quand passer la main.",
      },
      { titre: "On le teste avec vous", texte: "Sur vos vraies questions, avant l’ouverture." },
      { titre: "On l’ajoute à votre site", texte: "Relais humain réglé, puis ajustements." },
    ],
    faq: [
      {
        q: "Quels documents l’assistant peut-il utiliser ?",
        r: "Vos pages, vos documents et vos fiches produit : tout ce que vous décidez de lui confier. Vous choisissez les sources, nous les préparons avec vous, et l’assistant s’en tient à elles pour répondre à vos visiteurs.",
      },
      {
        q: "Que répond-il quand il ne sait pas ?",
        r: "Il le dit, puis il transmet la demande à une personne de votre équipe. Il ne cherche pas à combler un vide : c’est le réglage le plus important, et nous le testons avec vous sur vos vraies questions avant l’ouverture.",
      },
      {
        q: "Comment est-il présenté à mes visiteurs ?",
        r: "Toujours comme un assistant automatique, jamais comme une personne. Chaque réponse peut indiquer la page d’où elle vient, pour que le visiteur puisse vérifier par lui-même.",
      },
      {
        q: "Qui met à jour ses connaissances ?",
        r: "Lorsque vos pages ou vos documents changent, ses réponses doivent suivre. Nous réglons avec vous la façon de le faire, simple pour votre équipe, au moment de l’échange puis lors des ajustements.",
      },
      {
        q: "Quelle différence avec un chatbot interne ?",
        r: "Cette page décrit l’assistant du site public, pour vos visiteurs. Un chatbot interne, pour vos équipes, relève de la mise en place de l’IA dans l’entreprise.",
        lien: { texte: "mise en place de l’IA dans l’entreprise", href: "/fr/implementation" },
      },
    ],
    voisines: [
      "recherche-semantique",
      "recommandation",
      "personnalisation",
      "wordpress",
      "sans-refonte",
    ],
    fin: { avant: "Votre site, avec un assistant ", accent: "en plus", apres: "" },
  },

  "recherche-semantique": {
    slug: "recherche-semantique",
    nom: "Recherche intelligente",
    lettre: "?",
    variante: "brique",
    h1: {
      avant: "Une recherche intelligente qui ",
      accent: "comprend",
      apres: " ce que vos clients cherchent",
    },
    bref: "La recherche comprend la demande du client. Elle retrouve la bonne page ou le bon produit.",
    chat: {
      q1: "Une idée pour un enfant de dix ans",
      a1: "Voici trois idées de votre catalogue.",
      src: "Source : fiches produit",
      q2: "Je cherche un conseil personnalisé.",
      a2: "Je transmets à l’équipe.",
    },
    ben: [
      {
        pic: "t-search",
        titre: "Trouver sans les bons mots",
        texte: "Le client décrit, la recherche comprend.",
      },
      {
        pic: "t-cart",
        titre: "Moins de recherches vides",
        texte: "Un résultat utile plutôt qu’une page vide.",
      },
    ],
    non: {
      k: "Mots exacts",
      t: "Chercher par mots exacts",
      d: "Une faute ou un synonyme, et le client ne trouve rien.",
    },
    oui: {
      k: "Comprendre",
      t: "Comprendre la demande",
      d: "La recherche saisit l’intention, même mal formulée.",
    },
    etapes: [
      {
        titre: "On regarde votre recherche actuelle",
        texte: "Ce que vos visiteurs tapent, ce qu’ils trouvent.",
      },
      {
        titre: "On prépare votre catalogue ou vos pages",
        texte: "Ce qui doit pouvoir être retrouvé.",
      },
      { titre: "On branche la recherche", texte: "Testée sur de vraies requêtes de vos clients." },
      {
        titre: "On met en ligne",
        texte: "Réglages ensuite, d’après ce que les visiteurs cherchent.",
      },
    ],
    faq: [
      {
        q: "Qu’est-ce qu’une recherche qui comprend ?",
        r: "C’est une recherche qui ne dépend plus des mots exacts. Un client écrit comme il parle, avec une faute ou un synonyme, et la recherche retrouve quand même la page ou le produit qui correspond à ce qu’il veut dire.",
      },
      {
        q: "Faut-il remplacer ma recherche actuelle ?",
        r: "Pas forcément. Selon votre plateforme, la nouvelle recherche remplace la zone de recherche existante ou s’ajoute à côté. Nous regardons votre site lors de l’échange pour choisir l’option la plus simple pour vos visiteurs.",
      },
      {
        q: "Pour quels sites est-ce utile ?",
        r: "Surtout les sites où l’on cherche beaucoup : boutiques avec un catalogue, sites de documentation, sites d’information. Si vos visiteurs posent souvent la même question faute de trouver, c’est un bon signe.",
      },
      {
        q: "Comment juge-t-on si elle fonctionne ?",
        r: "Sur de vraies requêtes de vos clients, que nous testons avec vous avant la mise en ligne. Vous voyez ce que la recherche retrouve, et vous pouvez demander des réglages.",
      },
      {
        q: "Peut-on y ajouter un assistant ?",
        r: "Oui, les deux se complètent : la recherche retrouve la bonne page, l’assistant explique et répond à la question. Une page décrit l’assistant qui répond avec vos documents.",
        lien: {
          texte: "l’assistant qui répond avec vos documents",
          href: "/fr/sites-web-augmentes/chatbot-rag",
        },
      },
    ],
    voisines: ["chatbot-rag", "recommandation", "personnalisation", "woocommerce", "sans-refonte"],
    fin: { avant: "Votre site, avec une recherche qui ", accent: "comprend", apres: "" },
  },

  recommandation: {
    slug: "recommandation",
    nom: "Recommandation",
    lettre: "+1",
    variante: "brique",
    h1: { avant: "Recommander le ", accent: "bon produit", apres: " suivant à chaque visiteur" },
    bref: "Votre site recommande des produits à chaque visiteur. Il propose le suivant le plus pertinent.",
    chat: {
      q1: "J’ai pris cette perceuse.",
      a1: "Voici des forets qui vont avec.",
      src: "Source : fiche produit",
      q2: "Je veux un conseil sur mesure.",
      a2: "Je passe la main à l’équipe.",
    },
    ben: [
      {
        pic: "t-cart",
        titre: "Le bon produit suivant",
        texte: "Selon ce que le visiteur regarde.",
      },
      {
        pic: "t-chart",
        titre: "Un panier mieux rempli",
        texte: "Des suggestions qui ont du sens.",
      },
    ],
    non: {
      k: "Pour tous",
      t: "La même vitrine pour tous",
      d: "Chaque visiteur voit les mêmes produits, quoi qu’il cherche.",
    },
    oui: {
      k: "Au bon moment",
      t: "Le bon produit suivant",
      d: "Les suggestions suivent ce que le visiteur regarde.",
    },
    etapes: [
      { titre: "On regarde votre catalogue", texte: "Produits, familles, liens entre eux." },
      { titre: "On choisit où recommander", texte: "Fiche produit, panier, page d’accueil." },
      { titre: "On branche et on teste", texte: "Sur vos vraies pages, avec votre équipe." },
      {
        titre: "On met en ligne",
        texte: "Réglages ensuite, d’après ce que les visiteurs regardent.",
      },
    ],
    faq: [
      {
        q: "Comment l’IA choisit-elle les produits à proposer ?",
        r: "Elle s’appuie sur votre catalogue et sur ce que le visiteur regarde : famille de produit, usage, compléments. Vous gardez la main sur ce qui peut être recommandé et sur ce qui ne doit jamais l’être.",
      },
      {
        q: "Faut-il beaucoup de données sur mes clients ?",
        r: "Non, pas forcément. Une recommandation peut partir du produit regardé, sans connaître le visiteur. Ce que nous utilisons se précise avec vous lors de l’échange, et le devis écrit le détaille.",
      },
      {
        q: "Où les recommandations apparaissent-elles ?",
        r: "Sur les fiches produit, dans le panier, sur la page d’accueil ou dans un e-mail : cela se choisit avec vous. Nous commençons en général par un seul endroit, pour mesurer ce qui aide vraiment vos visiteurs.",
      },
      {
        q: "Est-ce compatible avec ma boutique ?",
        r: "Dans la plupart des cas, oui : le module s’ajoute à votre boutique existante, sans la refaire. Nous regardons votre plateforme lors de l’échange, avant tout devis.",
      },
      {
        q: "Peut-on le combiner avec un assistant ?",
        r: "Oui : l’assistant répond aux questions, la recommandation suggère la suite. Les deux briques se décident séparément selon ce que vos visiteurs demandent.",
        lien: { texte: "l’assistant", href: "/fr/sites-web-augmentes/chatbot-rag" },
      },
    ],
    voisines: ["recherche-semantique", "personnalisation", "chatbot-rag", "shopify", "woocommerce"],
    fin: { avant: "Votre boutique, avec le bon produit ", accent: "au bon moment", apres: "" },
  },

  personnalisation: {
    slug: "personnalisation",
    nom: "Personnalisation",
    lettre: "Vous",
    variante: "brique",
    h1: {
      avant: "Personnaliser son site avec l’IA : ",
      accent: "chaque visiteur",
      apres: " voit le bon message",
    },
    bref: "Votre site adapte son message à qui le visite. Chaque visiteur voit un message pertinent pour son parcours.",
    chat: {
      q1: "Je viens pour la première fois.",
      a1: "Voici un parcours pour bien démarrer.",
      src: "Source : pages du site",
      q2: "Je suis déjà client.",
      a2: "Voici ce qui vous concerne.",
    },
    ben: [
      {
        pic: "t-people",
        titre: "Un message par profil",
        texte: "Nouveau visiteur ou client habitué.",
      },
      {
        pic: "t-spark",
        titre: "Votre site reste le même",
        texte: "Seuls les messages s’adaptent.",
      },
    ],
    non: {
      k: "Pour tous",
      t: "Le même message pour tous",
      d: "Un nouveau visiteur et un client voient la même chose.",
    },
    oui: {
      k: "Pour chacun",
      t: "Un message par visiteur",
      d: "Le site s’adapte à qui le visite, sans refaire ses pages.",
    },
    etapes: [
      {
        titre: "On définit vos profils",
        texte: "Qui visite votre site, et ce que chacun cherche.",
      },
      { titre: "On choisit les messages à adapter", texte: "Titres, offres, parcours." },
      { titre: "On branche et on teste", texte: "Sur vos vraies pages, avec votre équipe." },
      { titre: "On met en ligne", texte: "Réglages ensuite, d’après les parcours des visiteurs." },
    ],
    faq: [
      {
        q: "Qu’appelle-t-on personnaliser un site avec l’IA ?",
        r: "C’est faire varier certains messages selon le visiteur : un nouveau venu, un client, quelqu’un qui a regardé tel produit. Votre site garde sa structure, seuls des éléments choisis s’adaptent à la personne qui le visite.",
      },
      {
        q: "Faut-il identifier chaque visiteur ?",
        r: "Non, pas nécessairement. Une personnalisation peut partir de ce que le visiteur regarde pendant sa visite. Ce qui est utilisé se précise avec vous lors de l’échange, et le devis écrit le détaille avant tout projet.",
      },
      {
        q: "Que peut-on adapter ?",
        r: "Des titres, des mises en avant, des parcours, des suggestions. Nous commençons en général par un seul message, pour voir ce qui aide vraiment vos visiteurs avant d’aller plus loin.",
      },
      {
        q: "Mon site doit-il être refait ?",
        r: "Non. La personnalisation s’ajoute à votre site actuel, sans refaire vos pages. Selon votre plateforme, elle passe par un module ou une connexion : nous regardons cela lors de l’échange.",
      },
      {
        q: "Comment est-elle contrôlée ?",
        r: "Vous relisez les messages avant la mise en ligne, et vous gardez la main sur ce qui peut varier. Rien ne change sans que votre équipe l’ait validé.",
      },
    ],
    voisines: ["recommandation", "recherche-semantique", "chatbot-rag", "shopify", "sans-refonte"],
    fin: { avant: "Votre site, avec un message ", accent: "pour chacun", apres: "" },
  },

  "plateforme-native": {
    slug: "plateforme-native",
    nom: "Plateforme sur mesure",
    lettre: "□",
    variante: "page-blanche",
    h1: {
      avant: "Une plateforme ",
      accent: "sur mesure",
      apres: " avec l’IA pensée dès le départ",
    },
    bref: "Une plateforme sur mesure est construite sur vos données. L’IA y est pensée dès la conception.",
    chat: {
      q1: "Où en est mon dossier\u202f?",
      a1: "Voici son état, d’après vos données.",
      src: "Source : votre dossier",
      q2: "Je veux modifier une décision.",
      a2: "Je transmets à votre équipe.",
    },
    ben: [
      { pic: "t-box", titre: "Conçue pour votre métier", texte: "Vos règles, vos données." },
      { pic: "t-shield", titre: "Vous gardez la main", texte: "Vous testez à chaque étape." },
    ],
    non: {
      k: "Après coup",
      t: "L’IA ajoutée après coup",
      d: "Un outil existant auquel on colle une fonction.",
    },
    oui: {
      k: "Dès la conception",
      t: "L’IA pensée dès la conception",
      d: "Chaque écran est dessiné autour de ce que l’IA sait faire.",
    },
    etapes: [
      { titre: "On décrit votre besoin", texte: "Ce que la plateforme doit permettre." },
      { titre: "On dessine l’essentiel", texte: "Maquettes simples, que vous validez." },
      { titre: "On construit par étapes", texte: "Vous testez à chaque étape." },
      { titre: "On met en ligne", texte: "Relais humain réglé, puis évolutions." },
    ],
    faq: [
      {
        q: "Quand choisir une plateforme sur mesure ?",
        r: "Quand aucun outil existant ne convient : votre métier a des règles particulières, ou l’IA doit être au centre de l’usage plutôt qu’ajoutée à côté. Si un site existant peut suffire, nous vous le disons dès l’échange.",
      },
      {
        q: "Qu’est-ce qu’une plateforme pensée avec l’IA dès le départ ?",
        r: "C’est une plateforme dont les écrans, les données et les parcours sont conçus autour de ce que l’IA peut faire, et non l’inverse. L’IA n’est pas un module ajouté : elle fait partie de la façon dont l’outil est construit.",
      },
      {
        q: "Comment se déroule la construction ?",
        r: "Par étapes, que vous testez à chacune. Nous commençons par l’essentiel, vous donnez votre avis sur du concret, puis nous continuons. Rien n’est livré d’un bloc à la fin sans que vous l’ayez vu.",
      },
      {
        q: "À qui appartient la plateforme ?",
        r: "Les conditions de propriété et d’exploitation sont écrites dans le devis, avant tout projet. Nous en parlons lors de l’échange pour que vous sachiez précisément ce que vous recevez.",
      },
      {
        q: "Et si je veux d’abord un simple assistant ?",
        r: "C’est souvent une bonne première étape. Une page décrit l’ajout d’un assistant à un site existant, sans repartir de zéro.",
        lien: {
          texte: "l’ajout d’un assistant à un site existant",
          href: "/fr/sites-web-augmentes/sans-refonte",
        },
      },
    ],
    voisines: ["creer-saas-ia", "ux-ui-product-design", "sans-refonte", "chatbot-rag"],
    fin: { avant: "Votre plateforme, pensée avec l’IA ", accent: "dès le départ", apres: "" },
  },

  "creer-saas-ia": {
    slug: "creer-saas-ia",
    nom: "Votre produit en ligne",
    lettre: "□",
    variante: "page-blanche",
    h1: { avant: "Créer une plateforme en ligne avec l’IA, ", accent: "sur mesure", apres: "" },
    bref: "Votre idée de produit en ligne devient une plateforme avec l’IA. Elle est construite par étapes, que vous testez.",
    chat: {
      q1: "Peux-tu résumer ce dossier\u202f?",
      a1: "Voici le résumé de votre dossier.",
      src: "Source : votre dossier",
      q2: "Je veux le valider.",
      a2: "Je passe la main à votre équipe.",
    },
    ben: [
      {
        pic: "t-spark",
        titre: "Une idée qui prend forme",
        texte: "Du premier écran à l’outil en ligne.",
      },
      {
        pic: "t-monitor",
        titre: "Vous testez à chaque étape",
        texte: "Sur du concret, pas sur un plan.",
      },
    ],
    non: {
      k: "Tout d’un coup",
      t: "Tout construire d’un bloc",
      d: "On découvre le résultat à la fin, quand c’est trop tard.",
    },
    oui: {
      k: "Par étapes",
      t: "Construire par étapes",
      d: "Vous voyez et testez chaque étape avant la suivante.",
    },
    etapes: [
      { titre: "On précise votre idée", texte: "Pour qui, pour quoi, avec quelles données." },
      { titre: "On dessine un premier écran", texte: "Que vous testez avant d’aller plus loin." },
      { titre: "On construit par étapes", texte: "Chaque étape est visible et testable." },
      { titre: "On met en ligne", texte: "Relais humain réglé, puis évolutions." },
    ],
    faq: [
      {
        q: "Je n’ai qu’une idée : par où commencer ?",
        r: "Par un échange, où vous décrivez ce que la plateforme doit permettre et à qui elle s’adresse. Nous vous disons ce qui est raisonnable de construire en premier, et ce qui peut attendre.",
      },
      {
        q: "Faut-il un cahier des charges ?",
        r: "Non. Nous partons de vos mots et de vos exemples, puis nous les transformons en écrans simples que vous validez. Un document complet n’est pas un prérequis pour commencer.",
      },
      {
        q: "Comment l’IA est-elle intégrée ?",
        r: "Elle est pensée dès la conception : ce qu’elle fait, ce qu’elle ne fait pas, quand une personne reprend la main. Vous testez ces choix sur des écrans réels avant de poursuivre la construction.",
      },
      {
        q: "Combien cela coûte-t-il ?",
        r: "Un projet de plateforme est établi sur devis écrit, après l’échange : il dépend de ce que vous voulez construire. Pour une offre à prix affiché, voir la Journée IA, détaillée sur sa page.",
        lien: { texte: "la Journée IA", href: "/fr/journee-ia" },
      },
      {
        q: "Et si l’idée change en cours de route ?",
        r: "C’est l’intérêt de construire par étapes : vous voyez et testez chaque étape, et vous pouvez corriger la suivante. Les changements se discutent avec vous, devis à l’appui.",
      },
    ],
    voisines: ["plateforme-native", "ux-ui-product-design", "sans-refonte", "chatbot-rag"],
    fin: { avant: "Votre idée de produit, ", accent: "construite par étapes", apres: "" },
  },

  "ux-ui-product-design": {
    slug: "ux-ui-product-design",
    nom: "Design UX/UI",
    lettre: "✎",
    variante: "page-blanche",
    h1: { avant: "Le design UX/UI ", accent: "pensé pour vos visiteurs", apres: ", avant le code" },
    bref: "Vous testez des maquettes et un prototype avant le code. Votre site est pensé pour ses visiteurs.",
    chat: {
      q1: "Peut-on tester ce parcours\u202f?",
      a1: "Oui, sur le prototype cliquable.",
      src: "Source : prototype",
      q2: "Je veux changer cet écran.",
      a2: "Je note votre demande pour l’équipe.",
    },
    ben: [
      { pic: "t-pen", titre: "Des maquettes claires", texte: "Vous voyez avant de décider." },
      {
        pic: "t-people",
        titre: "Testé avec de vrais visiteurs",
        texte: "Le prototype se teste avant le code.",
      },
    ],
    non: {
      k: "Coder d’abord",
      t: "Coder d’abord, corriger ensuite",
      d: "On découvre les défauts une fois le site construit.",
    },
    oui: {
      k: "Maquette d’abord",
      t: "Tester une maquette d’abord",
      d: "Les défauts se corrigent quand c’est encore simple.",
    },
    etapes: [
      { titre: "On comprend vos visiteurs", texte: "Qui ils sont, ce qu’ils cherchent." },
      { titre: "On dessine les écrans clés", texte: "Maquettes que vous validez." },
      {
        titre: "On assemble un prototype",
        texte: "Cliquable, testable par vos équipes et vos visiteurs.",
      },
      { titre: "On passe la main au code", texte: "Ou à votre équipe, avec des maquettes prêtes." },
    ],
    faq: [
      {
        q: "Pourquoi dessiner avant de coder ?",
        r: "Parce qu’un défaut se corrige à bas coût sur une maquette, et plus difficilement dans un site déjà construit. Vous voyez le parcours, vous le testez, puis nous passons au code avec moins de surprises.",
      },
      {
        q: "Qu’est-ce qu’un prototype testable ?",
        r: "Une version cliquable des écrans clés, sans le code derrière. Vos équipes et quelques visiteurs peuvent la parcourir pour dire ce qui est clair, et ce qui ne l’est pas, avant toute construction.",
      },
      {
        q: "Le design est-il lié à un projet d’IA ?",
        r: "Pas forcément. Le design peut servir un site classique, une plateforme ou un projet où l’IA a sa place. Nous regardons votre besoin lors de l’échange, sans imposer l’IA là où elle n’apporte rien.",
      },
      {
        q: "Peut-on seulement faire le design ?",
        r: "Oui. Vous pouvez recevoir les maquettes et le prototype, puis confier le code à votre équipe ou à un autre prestataire. Ce choix se décide avec vous, avant le devis.",
      },
      {
        q: "Et après le design ?",
        r: "Si vous le souhaitez, nous construisons ce que nous avons dessiné, par étapes que vous testez. Une page décrit cette construction sur mesure.",
        lien: {
          texte: "construction sur mesure",
          href: "/fr/sites-web-augmentes/plateforme-native",
        },
      },
    ],
    voisines: ["plateforme-native", "creer-saas-ia", "sans-refonte", "chatbot-rag"],
    fin: { avant: "Votre site, dessiné ", accent: "avant le code", apres: "" },
  },
};

export const SLUGS_GABARIT = Object.keys(PAGES) as SitesWebSlug[];

/**
 * Titre et description des 13 sous-pages : COPIE EXACTE de celles de leur `page.tsx` (inchangés, indexés).
 * Un test lit les 13 `page.tsx` et refuse tout écart. Servent au WebPage / Service du JSON-LD de la nouvelle version ;
 * les métadonnées de la page elles-mêmes restent celles de l'ancien code (`buildProductMetadata` inchangé).
 */
export const META_PAGES: Readonly<Record<SitesWebSlug, { titre: string; description: string }>> = {
  wordpress: {
    titre: "Assistant IA pour WordPress : vos articles · Axion-IA.com",
    description:
      "Votre site est sur WordPress ? Un assistant IA répond à vos visiteurs avec vos articles, pages et FAQ, sans toucher à votre thème ni à vos extensions.",
  },
  woocommerce: {
    titre: "IA pour WooCommerce : assistant, fiches · Axion-IA.com",
    description:
      "L’IA sur votre boutique WooCommerce, sans la migrer. Un assistant d’achat répond à vos clients, les fiches produit sont préparées, la recherche les comprend.",
  },
  shopify: {
    titre: "IA pour Shopify : un assistant d’achat · Axion-IA.com",
    description:
      "Un assistant d’achat IA sur votre boutique Shopify. Il répond aux questions sur vos produits et oriente vers le bon article, sans toucher à votre thème.",
  },
  prestashop: {
    titre: "IA pour PrestaShop : fiches traduites · Axion-IA.com",
    description:
      "Votre boutique PrestaShop en plusieurs langues. L’IA génère et traduit les fiches produit et aide vos clients à trouver le bon article. Parlez-nous-en.",
  },
  magento: {
    titre: "IA pour Magento : le bon produit trouvé · Axion-IA.com",
    description:
      "Vos clients trouvent le bon produit dans un gros catalogue Magento. Recherche qui comprend la demande, conseils par compte B2B, fiches enrichies.",
  },
  "sans-refonte": {
    titre: "Ajouter l’IA à son site sans refonte · Axion-IA.com",
    description:
      "Vous voulez l’IA sur votre site, pas un nouveau site. Nous ajoutons un assistant, une recherche ou des tâches automatiques, sans casser ce qui marche.",
  },
  "chatbot-rag": {
    titre: "Assistant IA qui répond avec vos documents · Axion-IA.com",
    description:
      "Un assistant IA répond à vos visiteurs avec vos documents. Il cite ses sources et passe la main à une personne s’il ne sait pas. Ajouté à votre site.",
  },
  "recherche-semantique": {
    titre: "Recherche intelligente pour site e-commerce · Axion-IA.com",
    description:
      "Un client tape « robe pour un mariage en été » : votre site comprend et propose les bons produits. Recherche intelligente pour votre site e-commerce.",
  },
  recommandation: {
    titre: "Recommandation de produits par l’IA · Axion-IA.com",
    description:
      "Votre site propose à chaque visiteur les produits qui vont avec ce qu’il regarde. Recommandation par l’IA, sans cookie tiers. Parlez-nous de votre boutique.",
  },
  personnalisation: {
    titre: "Personnaliser son site avec l’IA, pour chacun · Axion-IA.com",
    description:
      "Votre site montre à chaque visiteur le message qui lui correspond. Personnaliser son site avec l’IA, sans cookie tiers : parlez-nous de votre projet.",
  },
  "plateforme-native": {
    titre: "Plateforme SaaS sur mesure avec IA intégrée · Axion-IA.com",
    description:
      "Une plateforme SaaS sur mesure où l’IA n’est pas ajoutée après coup. Elle est pensée dès la conception, sur vos données métier. Parlez-nous de votre produit.",
  },
  "creer-saas-ia": {
    titre: "Créer une plateforme en ligne avec l’IA · Axion-IA.com",
    description:
      "Vous avez une idée de produit où l’IA est centrale ? Nous la construisons avec vous par étapes, et vous testez chaque étape avant de passer à la suivante.",
  },
  "ux-ui-product-design": {
    titre: "Design UX/UI & product design sur mesure · Axion-IA.com",
    description:
      "Agence UX/UI : recherche utilisateur, wireframes, design system, maquettes Figma et prototype testable pour sites, apps et plateformes SaaS. Devis 48 h.",
  },
};
