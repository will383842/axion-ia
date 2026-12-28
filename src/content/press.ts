// Press room fixtures (Sprint correctif 14.6 — page presse).
// Doctrine éditoriale v3 : ton factuel, anti-marketing. Anti-formation strict.
// FR canonical · EN miroir. Parité enforced via tests/content/press.test.ts.

import { CAS_CONCRETS_AFFICHES } from "@/content/preuves-sociales";
import { WILLIAMS_CITATIONS } from "@/content/equipe/williams";
import { FOUNDER } from "@/lib/brand";

// Kit média (G9-10d) : « entreprise française » avec ses collaborateurs, aucun prix,
// aucun résultat chiffré ou promis. Les faits viennent de `content/equipe/williams.ts`.
function pressReleaseLaunchBody(loc: "fr" | "en"): string {
  if (loc === "fr") {
    return `Axion-IA.com, entreprise française d'intelligence artificielle appliquée à l'entreprise, annonce le lancement de sa plateforme axion-ia.com. Le site présente ce que ses collaborateurs proposent aux dirigeants : des formations, du coaching individuel, des audits IA, la mise en place de solutions sur les outils de l'entreprise et des sites web. La démarche avance pas à pas, sur les dossiers de l'entreprise, et le dirigeant décide à chaque étape. Les données sont hébergées dans l'Union européenne.`;
  }
  return `Axion-IA.com, a French company working on artificial intelligence applied to business, announces the launch of its platform axion-ia.com. The site presents what its people offer to business leaders: training, individual coaching, AI audits, solutions set up on the company's own tools and websites. The approach moves step by step, on real files, and the business leader decides at every stage. Data is hosted in the European Union.`;
}

export type PressReleaseTag = "launch" | "partnership" | "study" | "product" | "milestone";

export interface PressRelease {
  slug: string;
  /** ISO date string — used for `datePublished` JSON-LD + sitemap. */
  publishedAt: string;
  tag: PressReleaseTag;
  fr: { title: string; dek: string; body: string };
  en: { title: string; dek: string; body: string };
}

export interface MediaCoverageItem {
  id: string;
  /** Outlet name — displayed as logo placeholder + caption. */
  outlet: string;
  /** External URL to the article (https). */
  url: string;
  publishedAt: string;
  fr: { title: string };
  en: { title: string };
}

export interface PressSpokesperson {
  id: string;
  /** LinkedIn pro URL — used for JSON-LD `sameAs`. */
  linkedinUrl: string;
  /** Languages spoken (interview-ready). */
  languages: ReadonlyArray<"fr" | "en">;
  /** Topical expertise areas — used for JSON-LD `knowsAbout`. */
  knowsAbout: ReadonlyArray<string>;
  /** `bio` = factual 3-line backgrounder (copy-paste). `quote` = an attributable,
   *  ready-to-cite pull quote for journalists (no recontact needed). */
  fr: { name: string; role: string; bio: string; quote: string };
  en: { name: string; role: string; bio: string; quote: string };
}

/**
 * Types de pièces que le kit presse sait servir.
 *
 * 🔑 C'est la LISTE qui fait foi, et le type qui en découle — pas l'inverse. Un
 * test vérifiait l'appartenance à une liste recopiée à la main : elle a péri au
 * premier type ajouté (`color-charter`), en rougissant sur une fixture pourtant
 * légitime. Dérivée d'ici, elle ne peut plus se périmer.
 *
 * Ajouter un type ici oblige aussi à le mapper dans `FIXTURE_KIND_TO_PRISMA`
 * (`src/server/press/queries.ts`) : ce `Record` est exhaustif, donc `tsc` refuse
 * l'oubli.
 */
export const PRESS_KIT_KINDS = [
  "logo",
  "wordmark",
  "photo",
  "brand-book",
  "color-charter",
  "boilerplate",
] as const;

export type PressKitKind = (typeof PRESS_KIT_KINDS)[number];

export interface PressKitAsset {
  id: string;
  /** Asset category — drives card icon + group. */
  kind: PressKitKind;
  /** Public path under `/press-kit/...`. `null` = placeholder, button disabled. */
  fileUrl: string | null;
  /** Format label shown in the badge (e.g. SVG, PNG, PDF). */
  format: string;
  fr: { title: string; description: string };
  en: { title: string; description: string };
}

export interface PressFact {
  id: string;
  fr: { label: string; value: string };
  en: { label: string; value: string };
}

export interface PressFaqEntry {
  id: string;
  fr: { question: string; answer: string };
  en: { question: string; answer: string };
}

// ─────────────────────────────────────────────────────────────────
// PITCH presse — bloc direct-answer 40-80 mots citable LLMs (signal AEO).
// ─────────────────────────────────────────────────────────────────
export interface PressPitchLocale {
  eyebrow: string;
  short: string;
  boilerplate: string;
}

// Le pitch visible sur la page = `short` (paragraphe punchy orienté journalistes,
// ~60 mots, citable AEO/Speakable). `boilerplate` = la version « copier-coller »
// téléchargeable (asset kit presse), volontairement distincte. AUCUNE date de
// création (choix Will 2026-06-23 : ne pas surfacer l'année de fondation).
export const PRESS_PITCH: { fr: PressPitchLocale; en: PressPitchLocale } = {
  fr: {
    eyebrow: "Pitch presse",
    short:
      "Axion-IA.com (AXION IA SAS) est une entreprise française qui aide les dirigeants de TPE et de PME à mettre l'intelligence artificielle en place pas à pas, avec l'équipe qu'ils ont déjà. Ses collaborateurs repèrent avec le dirigeant les tâches où l'IA est utile, la mettent en place sur les outils de l'entreprise, puis forment les équipes pour que l'usage dure, partout en France.",
    boilerplate:
      "Axion-IA.com (AXION IA SAS) est une entreprise française d'intelligence artificielle appliquée à l'entreprise. Fondée et dirigée par Williams Jullin, elle accompagne avec ses collaborateurs les dirigeants de TPE et de PME : Journée IA, mise en place, automatisation, formation et coaching. Sa méthode tient en trois temps : Repérer, Mettre en place, Faire durer. Les données sont hébergées dans l'Union européenne. Contact presse : presse@axion-ia.com.",
  },
  en: {
    eyebrow: "Press pitch",
    short:
      "Axion-IA.com (AXION IA SAS) is a French company that helps leaders of small and medium-sized businesses put artificial intelligence in place step by step, with the team they already have. Its people work with the business leader to spot the tasks where AI is useful, set it up on the company's own tools, then train the teams so that its use lasts, anywhere in France.",
    boilerplate:
      "Axion-IA.com (AXION IA SAS) is a French company working on artificial intelligence applied to business. Founded and led by Williams Jullin, it supports leaders of small and medium-sized businesses with its people: AI Day, implementation, automation, training and coaching. Its method has three steps: spot, set up, make it last. Data is hosted in the European Union. Press contact: presse@axion-ia.com.",
  },
};

// ─────────────────────────────────────────────────────────────────
// FAITS clés — chiffres factuels pour journalistes (carte fact-sheet).
// ─────────────────────────────────────────────────────────────────
export const PRESS_FACTS: ReadonlyArray<PressFact> = [
  {
    id: "scope",
    fr: { label: "Périmètre", value: "Entreprises FR + UE" },
    en: { label: "Scope", value: "FR + EU companies" },
  },
  {
    id: "languages",
    fr: { label: "Langues opérationnelles", value: "FR · EN" },
    en: { label: "Operating languages", value: "FR · EN" },
  },
  {
    id: "hosting",
    fr: { label: "Hébergement", value: "UE (Hetzner Frankfurt)" },
    en: { label: "Hosting", value: "EU (Hetzner Frankfurt)" },
  },
  {
    id: "modules",
    fr: {
      label: "Activités",
      value: "5 — formations, 1-to-1, audit, implémentation, sites web",
    },
    en: {
      label: "Activities",
      value: "5 — training, 1-to-1, audit, implementation, websites",
    },
  },
  {
    id: "founder",
    fr: { label: "Fondateur et dirigeant", value: FOUNDER.fullName },
    en: { label: "Founder and CEO", value: FOUNDER.fullName },
  },
  {
    id: "interview-formats",
    fr: { label: "Formats d'interview", value: "Écrit, audio, vidéo, podcast" },
    en: { label: "Interview formats", value: "Written, audio, video, podcast" },
  },
];

// ─────────────────────────────────────────────────────────────────
// CHARTE COULEUR — source unique, partagée par la page presse ET la route
// `/api/presse/charte-couleur` qui la sert en téléchargement.
//
// 🔴 Elle vivait dans `PressImages.tsx`, donc invisible depuis une route. Un
// fichier de charte écrit à la main à côté aurait divergé des pastilles
// affichées — exactement le défaut que le boilerplate figé a payé (il
// annonçait « fondé en 2024 » quand le JSON-LD publiait 2026). La charte
// téléchargeable est donc GÉNÉRÉE d'ici, jamais recopiée.
//
// `className` peint réellement la pastille (token CSS de `globals.css`, SSOT
// couleur) ; `hex` est l'information destinée aux journalistes et maquettistes
// — c'est la raison d'être d'une charte : `docs/charte/CHARTE-AXION-IA-COM.md`.
// ─────────────────────────────────────────────────────────────────
export interface BrandColor {
  /** Nom affiché aux journalistes. */
  name: string;
  /** Code HEX officiel, miroir du token `globals.css`. */
  hex: string;
  /** Classe Tailwind qui peint la pastille (la couleur vient du token, pas du hex). */
  className: string;
  /** Teinte très claire → pastille cerclée pour rester visible sur fond ivoire. */
  ring?: boolean;
}

export const BRAND_PALETTE: ReadonlyArray<BrandColor> = [
  // Charte Axion-IA.com § 4, mêmes teintes que `presse/_v2027/contenu-2027.ts` (TEINTES) ; aucun bleu.
  { name: "Orange brique", hex: "#B23F16", className: "bg-terracotta" }, // hex-ok: charte presse
  { name: "Mocha", hex: "#2A2520", className: "bg-mocha" }, // hex-ok: charte presse
  { name: "Ivoire", hex: "#FAF8F3", className: "bg-bg", ring: true }, // hex-ok: charte presse
  { name: "Sable", hex: "#F0E9DA", className: "bg-sand", ring: true }, // hex-ok: charte presse
  { name: "Encre", hex: "#14100E", className: "bg-ink" }, // hex-ok: charte presse
  { name: "Brique foncé", hex: "#8C3010", className: "bg-terracotta-deep" }, // hex-ok: charte presse
  { name: "Pêche", hex: "#F5E3D8", className: "bg-terracotta-soft", ring: true }, // hex-ok: charte presse
  { name: "Texte", hex: "#1A1815", className: "bg-fg" }, // hex-ok: charte presse
];

// ─────────────────────────────────────────────────────────────────
// PRESS KIT — assets téléchargeables. `fileUrl: null` = placeholder UI disabled.
//
// Plus aucun placeholder ici : une fixture affichée « bientôt disponible » sur une
// page publique est une promesse non tenue faite à la presse. Un test le verrouille
// (`queries.spec.ts`), et vérifie en plus que chaque `fileUrl` existe sur le disque.
//
// Les deux SVG viennent en tête : c'est le format que demande la presse print, et le
// seul qui ne se dégrade pas à l'agrandissement (affiche, kakémono, 4e de couverture).
// ─────────────────────────────────────────────────────────────────
export const PRESS_KIT_ASSETS: ReadonlyArray<PressKitAsset> = [
  {
    id: "logo-vector-color",
    kind: "logo",
    fileUrl: "/images/axion-ia-logo-vectoriel-couleur.svg",
    format: "SVG",
    fr: {
      title: "Logo vectoriel couleur",
      description:
        "Format vectoriel, sans perte à toute taille — impression, affichage grand format, découpe.",
    },
    en: {
      title: "Vector logo, color",
      description: "Vector format, lossless at any size — print, large-format display, cutting.",
    },
  },
  {
    id: "logo-vector-reversed",
    kind: "logo",
    fileUrl: "/images/axion-ia-logo-vectoriel-blanc-fond-sombre.svg",
    format: "SVG",
    fr: {
      title: "Logo vectoriel blanc (fonds sombres)",
      description:
        "Version monochrome blanche, intérieur transparent — à poser sur photo ou fond foncé.",
    },
    en: {
      title: "Vector logo, white (dark backgrounds)",
      description:
        "White monochrome version, transparent interior — for photos or dark backgrounds.",
    },
  },
  {
    id: "logo-primary",
    kind: "logo",
    fileUrl: "/images/axion-ia-logo-horizontal-fond-blanc.webp",
    format: "WebP",
    fr: {
      title: "Logo principal",
      description: "Wordmark Axion-IA.com, version couleur fond blanc.",
    },
    en: {
      title: "Primary logo",
      description: "Axion-IA.com wordmark, color version, white background.",
    },
  },
  {
    id: "logo-monochrome",
    kind: "logo",
    fileUrl: "/images/axion-ia-logo-horizontal-transparent.webp",
    format: "WebP",
    fr: {
      title: "Logo fond transparent",
      description: "Version fond transparent pour intégrations éditorielles.",
    },
    en: {
      title: "Transparent background logo",
      description: "Transparent background version for editorial use.",
    },
  },
  {
    id: "logo-square",
    kind: "logo",
    fileUrl: "/images/axion-ia-logo-full-transparent-toutes-couleurs-fond-versatile.webp",
    format: "WebP",
    fr: {
      title: "Logo carré",
      description: "Format carré fond transparent — vignettes, encadrés, réseaux sociaux.",
    },
    en: {
      title: "Square logo",
      description: "Square format, transparent background — thumbnails, sidebars, social.",
    },
  },
  {
    id: "logo-avatar",
    kind: "logo",
    fileUrl: "/images/axion-ia-logo-format-cercle-avatar-profil-linkedin-reseaux.webp",
    format: "WebP",
    fr: {
      title: "Logo rond (avatar)",
      description: "Version circulaire — avatars, profils, pastilles de crédit.",
    },
    en: {
      title: "Round logo (avatar)",
      description: "Circular version — avatars, profiles, credit badges.",
    },
  },
  {
    id: "founder-photo",
    kind: "photo",
    fileUrl: "/images/axion-ia-fondateur-williams-jullin-portrait-professionnel.jpg",
    format: "JPG",
    fr: {
      title: "Photo fondateur",
      description:
        "Portrait carré 2048 × 2048 px. Tous droits réservés : reproduction sur accord écrit préalable.",
    },
    en: {
      title: "Founder photo",
      description:
        "Square portrait, 2048 × 2048 px. All rights reserved: reproduction requires prior written consent.",
    },
  },
  {
    id: "color-charter",
    kind: "color-charter",
    // Générée depuis `BRAND_PALETTE` ci-dessus : le fichier téléchargé ne peut
    // pas contredire les pastilles affichées sur la page.
    fileUrl: "/api/presse/charte-couleur",
    format: "TXT",
    fr: {
      title: "Charte couleur (HEX + RGB)",
      description:
        "Les huit couleurs officielles, codes HEX et RGB — générés depuis les tokens du site.",
    },
    en: {
      title: "Color charter (HEX + RGB)",
      description: "The eight official colors, HEX and RGB codes — generated from the site tokens.",
    },
  },
  {
    id: "boilerplate",
    kind: "boilerplate",
    // Généré au runtime depuis `PRESS_PITCH` + l'identité légale (SSOT), et non
    // servi comme fichier statique : le TXT figé avait divergé du site (il
    // annonçait « fondé en 2024 » quand le JSON-LD publiait `foundingDate: 2026`).
    fileUrl: "/api/presse/boilerplate",
    format: "TXT",
    fr: {
      title: "Boilerplate FR + EN",
      description: "Paragraphe descriptif copy-paste pour articles et dépêches.",
    },
    en: {
      title: "Boilerplate FR + EN",
      description: "Descriptive paragraph for copy-paste in articles and wires.",
    },
  },
] as const;

// ─────────────────────────────────────────────────────────────────
// COMMUNIQUÉS de presse — fixtures Phase 1.
// Inclut au minimum 1 release réelle datée (lancement plateforme).
// ─────────────────────────────────────────────────────────────────
export const PRESS_RELEASES: ReadonlyArray<PressRelease> = [
  {
    slug: "lancement-plateforme-axion-ia-2026",
    publishedAt: "2026-05-07",
    tag: "launch",
    fr: {
      title: "Axion-IA.com lance sa plateforme axion-ia.com",
      dek: "L’entreprise française ouvre axion-ia.com, un point d'entrée pour les dirigeants qui veulent mettre l'IA en place dans leur entreprise.",
      body: pressReleaseLaunchBody("fr"),
    },
    en: {
      title: "Axion-IA.com launches its platform axion-ia.com",
      dek: "The French company opens axion-ia.com, an entry point for business leaders who want to put AI to work in their company.",
      body: pressReleaseLaunchBody("en"),
    },
  },
  {
    slug: "methode-axionia-quatre-etapes",
    publishedAt: "2026-05-07",
    tag: "milestone",
    fr: {
      title: "Axion-IA.com publie sa méthode en quatre étapes",
      dek: "Cadrage, démonstration, plan chiffré, mise en production — pour passer de l'idée IA au déploiement opérationnel sans POC perdu.",
      body: "Axion-IA.com détaille pour la presse sa méthode propriétaire en quatre étapes. Étape 1 : un premier échange gratuit pour qualifier le besoin. Étape 2 : démonstration sur site ou à distance, sur les vraies données du client. Étape 3 : plan chiffré et classé par priorité. Étape 4 : mise en production. À chaque étape, le dirigeant décide de continuer ou d'arrêter, à partir de ce qu'il a vu sur ses propres dossiers.",
    },
    en: {
      title: "Axion-IA.com publishes its four-step method",
      dek: "Scoping, demonstration, costed plan, production — to go from AI idea to operational deployment without abandoned POCs.",
      body: "Axion-IA.com details its proprietary four-step method for the press. Step 1: free scoping call to qualify the need. Step 2: on-site or remote demonstration on the client's real data. Step 3: prioritized costed plan. Step 4: production deployment. At every step, the business leader decides whether to continue or stop, based on what they have seen on their own files.",
    },
  },
  {
    slug: "souverainete-ue-hebergement-axionia",
    publishedAt: "2026-05-07",
    tag: "study",
    fr: {
      title: "Souveraineté IA : Axion-IA.com confirme l'hébergement UE par défaut",
      dek: "Tous les workloads clients sont hébergés sur Hetzner Frankfurt. Aucun envoi de données sensibles à des tiers sans consentement explicite.",
      body: "Face aux préoccupations croissantes des dirigeants européens sur la souveraineté des données IA, Axion-IA.com confirme une politique d'hébergement UE par défaut. Toute donnée client transite et reste sur Hetzner CPX32 à Frankfurt. Les modèles IA peuvent être hébergés on-premise ou sur infrastructure dédiée si requis. La politique RGPD est strictement appliquée : exercice des droits sous 30 jours, anonymisation systématique des échantillons utilisés en démos, DPO joignable à contact@axion-ia.com.",
    },
    en: {
      title: "AI sovereignty: Axion-IA.com confirms EU hosting by default",
      dek: "All client workloads are hosted on Hetzner Frankfurt. No sensitive data sent to third parties without explicit consent.",
      body: "Faced with growing concerns from European executives about AI data sovereignty, Axion-IA.com confirms a default EU hosting policy. All client data transits through and remains on Hetzner CPX32 in Frankfurt. AI models can be hosted on-premise or on dedicated infrastructure if required. GDPR policy is strictly enforced: rights exercise within 30 days, systematic anonymization of samples used in demos, DPO reachable at contact@axion-ia.com.",
    },
  },
];

// ─────────────────────────────────────────────────────────────────
// COUVERTURE médias — Phase 1 vide. Premières mentions à venir.
// Anti-pattern E-E-A-T : ne JAMAIS fabriquer de couverture inexistante.
// ─────────────────────────────────────────────────────────────────
export const PRESS_MEDIA_COVERAGE: ReadonlyArray<MediaCoverageItem> = [] as const;

// ─────────────────────────────────────────────────────────────────
// PORTE-PAROLE — interview-ready. Photo réelle à fournir Phase 2.
// ─────────────────────────────────────────────────────────────────
/** Citation mise en avant : reprise mot pour mot de la fiche du fondateur. */
const CITATION_PRINCIPALE: string = WILLIAMS_CITATIONS.items[4];

export const PRESS_SPOKESPERSONS: ReadonlyArray<PressSpokesperson> = [
  {
    id: "will",
    linkedinUrl: "https://www.linkedin.com/in/williamsjullin/",
    languages: ["fr", "en"],
    knowsAbout: [
      "Operational artificial intelligence",
      "AI implementation in SMEs",
      "AI audit methodology",
      "AI cost assessment",
      "EU data sovereignty",
    ],
    fr: {
      name: FOUNDER.fullName,
      // Voix « nous » (audit GEO 2026-11-11) : la fonction vient de `FOUNDER`, et la bio ne
      // promet plus que Williams intervient lui-même sur chaque mission.
      role: FOUNDER.roleLineFr,
      // Biographie courte du kit média.
      bio: "Williams Jullin est le fondateur et dirigeant d'Axion-IA.com, entreprise française. Après plus de trente ans de direction d'entreprises, il se consacre à l'intelligence artificielle appliquée à l'entreprise.",
      quote: CITATION_PRINCIPALE,
    },
    en: {
      name: FOUNDER.fullName,
      role: FOUNDER.roleLineEn,
      bio: "Williams Jullin is the founder and CEO of Axion-IA.com, a French company. After more than thirty years running companies, he has focused on artificial intelligence applied to business.",
      // EN = miroir FR (locale EN désactivée, aucun travail de traduction — Will).
      quote: CITATION_PRINCIPALE,
    },
  },
] as const;

// ─────────────────────────────────────────────────────────────────
// KIT MÉDIA — textes prêts à reprendre sur le porte-parole et l'entreprise.
// FR seulement (locale EN désactivée). Faits : `content/equipe/williams.ts`.
// La biographie courte est `PRESS_SPOKESPERSONS[0].fr.bio`.
// ─────────────────────────────────────────────────────────────────
export const PRESS_KIT_MEDIA = {
  titres: ["Expert IA", "Architecte IA", "Spécialiste de l'IA appliquée à l'entreprise"],
  biographieLongue: [
    "Williams Jullin est le fondateur et dirigeant d'Axion-IA.com, entreprise française qui aide les dirigeants de TPE et de PME à mettre l'intelligence artificielle en place dans leur entreprise.",
    "Il dirige des entreprises depuis plus de trente ans. Il a dirigé plusieurs entités et de grandes équipes, en France et à l'international. Il connaît de l'intérieur les contraintes d'un dirigeant : la rentabilité à protéger, le temps qui manque, les équipes à embarquer sans les brusquer.",
    "Il se consacre entièrement à l'intelligence artificielle appliquée à l'entreprise : assistants, agents, automatisation, intégration de l'IA dans les outils existants.",
    "Il a fondé Axion-IA.com pour donner aux TPE et PME ce qu'il aurait voulu avoir comme dirigeant : des collaborateurs qui disent où l'IA est utile, puis s'occupent de la mettre en place. La méthode tient en trois temps : Repérer, Mettre en place, Faire durer.",
  ],
  citations: WILLIAMS_CITATIONS.items.filter((c) => c !== CITATION_PRINCIPALE),
  presentations: [
    {
      titre: "Axion-IA.com en une phrase",
      texte:
        "Axion-IA.com est une entreprise française qui aide les dirigeants de TPE et de PME à mettre l'intelligence artificielle en place pas à pas, avec l'équipe qu'ils ont déjà.",
    },
    { titre: "Présentation complète", texte: PRESS_PITCH.fr.boilerplate },
  ],
} as const;

// ─────────────────────────────────────────────────────────────────
// FAQ presse — questions journalistes (FAQPage JSON-LD via FaqAccordion).
// ─────────────────────────────────────────────────────────────────
const ALL_PRESS_FAQ: ReadonlyArray<PressFaqEntry> = [
  {
    id: "company",
    fr: {
      question: "Quelle est la structure juridique d'Axion-IA.com ?",
      answer:
        "Axion-IA.com est une société par actions simplifiée (SAS) française. La facturation est émise en euros, hors taxes, avec la TVA applicable selon le régime en vigueur et la résidence du client.",
    },
    en: {
      question: "What is Axion-IA.com's legal structure?",
      answer:
        "Axion-IA.com is a French simplified joint-stock company (SAS). Invoicing is in euros, excluding tax, with VAT applied according to the applicable regime and the client's residence.",
    },
  },
  {
    id: "clients",
    fr: {
      question: "Qui sont vos clients types ?",
      answer:
        "Axion-IA.com accompagne les artisans, les TPE et les PME, les associations et les collectivités. La méthode s'adapte à l'échelle, mais reste identique : démo sur données réelles, plan chiffré, mise en production rapide.",
    },
    en: {
      question: "Who are your typical clients?",
      answer:
        "Axion-IA.com serves companies of all sizes — sole traders, small businesses, SMEs, associations, federations, local authorities, public administrations. The method adapts to scale but remains identical: demo on real data, costed plan, fast production deployment.",
    },
  },
  {
    id: "case-studies",
    fr: {
      question: "Pouvez-vous fournir des cas concrets pour articles ?",
      answer:
        "Oui. Plusieurs cas documentés sont disponibles sur axion-ia.com/cas-concrets — industrie, retail, juridique, banque, TPE — avec contexte, problème, solution et chiffres post-livraison. Sur demande, nous mettons en relation avec des clients prêts à témoigner.",
    },
    en: {
      question: "Can you provide concrete cases for articles?",
      answer:
        "Yes. Several documented cases are available on axion-ia.com/case-studies — industry, retail, legal, banking, small business — with context, problem, solution and post-delivery figures. Upon request, we connect journalists with clients willing to speak.",
    },
  },
  {
    id: "interview-format",
    fr: {
      question: "Acceptez-vous les interviews vidéo et podcast ?",
      answer:
        "Oui. Williams Jullin, fondateur, est disponible pour interviews écrites, vocales (téléphone, Zoom, Google Meet), vidéo (studio ou visio HD) et podcast. Langues : FR et EN.",
    },
    en: {
      question: "Do you accept video and podcast interviews?",
      answer:
        "Yes. Williams Jullin, founder, is available for written, voice (phone, Zoom, Google Meet), video (studio or HD video call) and podcast interviews. Languages: FR and EN.",
    },
  },
  {
    id: "data-policy",
    fr: {
      question: "Comment Axion-IA.com traite-t-elle les données clients ?",
      answer:
        "Hébergement UE par défaut sur Hetzner Frankfurt. Aucun envoi de données sensibles à des tiers sans consentement explicite. Politique RGPD complète, exercice des droits sous 30 jours, anonymisation systématique des échantillons utilisés en démos.",
    },
    en: {
      question: "How does Axion-IA.com handle client data?",
      answer:
        "EU hosting by default on Hetzner Frankfurt. No sensitive data sent to third parties without explicit consent. Full GDPR policy, rights exercise within 30 days, systematic anonymization of samples used in demos.",
    },
  },
  {
    id: "exclusives",
    fr: {
      question: "Proposez-vous des exclusivités presse ?",
      answer:
        "Oui, sous réserve de réciprocité éditoriale. Pour les annonces produits ou études sectorielles, Axion-IA.com peut accorder une fenêtre d'embargo de 24 à 72 h à un média lead. Contact : presse@axion-ia.com avec sujet « Exclusivité ».",
    },
    en: {
      question: "Do you offer press exclusives?",
      answer:
        'Yes, subject to editorial reciprocity. For product announcements or sector studies, Axion-IA.com can grant a 24 to 72-hour embargo window to a lead media outlet. Contact: presse@axion-ia.com with subject "Exclusive".',
    },
  },
] as const;

/** Sans l'entrée « cas concrets » tant que les cas sont éteints (2026-11-08). */
export const PRESS_FAQ: ReadonlyArray<PressFaqEntry> = ALL_PRESS_FAQ.filter(
  (e) => CAS_CONCRETS_AFFICHES || e.id !== "case-studies",
);

// ─────────────────────────────────────────────────────────────────
// HELPERS — accès slug pour /presse/[slug] (Phase 2, sprint suivant).
// ─────────────────────────────────────────────────────────────────
export function getPressRelease(slug: string): PressRelease | undefined {
  return PRESS_RELEASES.find((r) => r.slug === slug);
}

export function getAllPressReleaseSlugs(): string[] {
  return PRESS_RELEASES.map((r) => r.slug);
}
