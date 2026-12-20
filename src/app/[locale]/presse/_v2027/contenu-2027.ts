/**
 * Salle de presse et kit média v2027 : tous les textes, au même endroit (maquettes `34-presse`, FICHE-SEO du 16/12/2026).
 *
 * Ce qui est LU des sources, jamais retapé : le prix de la Journée IA (`pricing.ts`), le seuil de remboursement
 * (`journee-ia-commun.ts`), le nom du fondateur (`brand.ts`), les citations (`equipe/williams.ts`).
 * Ce qui n'existe pas n'est pas montré : aucun client, avis, cas, logo de média ni chiffre d'équipe.
 * Le texte à reprendre ne porte pas la règle de remboursement (elle a des conditions : renvoi aux CGV).
 */
import { FOUNDER } from "@/lib/brand";
import { WILLIAMS_CITATIONS } from "@/content/equipe/williams";
import { SEUIL_REMBOURSEMENT_EUR } from "@/content/journee-ia-commun";
import { JOURNEE_IA_TIER, formatAmount, formatTierPrice } from "@/content/pricing";

export const CLE_PAGE = "presse" as const;
export const CHEMIN = "/presse";
export const CHEMIN_KIT = "/presse/kit-media";
export const DATE_MAJ_ISO = "2026-12-19";
export const DATE_MAJ_LISIBLE = "19 décembre 2026";
export const EMAIL_PRESSE = "presse@axion-ia.com";

/** « 1 490 € HT », lu dans `pricing.ts`. */
export const PRIX_HT: string = formatTierPrice(JOURNEE_IA_TIER, "fr");
/** « 10 000 € », lu dans `journee-ia-commun.ts`. */
const SEUIL: string = formatAmount(SEUIL_REMBOURSEMENT_EUR, "fr", { compact: true });

/** Lien mailto : l'objet est encodé ici, une seule fois. */
export const mailto = (objet: string): string =>
  `mailto:${EMAIL_PRESSE}?subject=${encodeURIComponent(objet)}`;

// ── Le pitch : la phrase citable, reprise à l'identique partout (page, texte à copier, JSON-LD) ─────────────────────

export const PITCH = `Axion-IA.com est une start-up française qui met l’IA au travail dans les entreprises, associations, collectivités et organisations. Sa première prestation, la Journée IA : un spécialiste de l’équipe se rend dans les locaux de l’organisation, partout en France, pour auditer les tâches le matin et former les équipes l’après-midi. Prix : ${PRIX_HT}.`;
export const NB_MOTS_PITCH = PITCH.split(/\s+/).length;

// ── Salle de presse /fr/presse ──────────────────────────────────────────────────────────────────────────────────────

export const TITRE_META = "Salle de presse Axion-IA.com : faits, porte-parole, contact";
export const DESCRIPTION_META = `Journalistes : les faits à citer sur Axion-IA.com, un porte-parole en français et en anglais, le kit média et le contact presse.`;
export const OG_IMAGE_ALT = "Salle de presse Axion-IA.com : faits à citer et porte-parole.";

export const FIL = [
  { nom: "Accueil", href: "/" },
  { nom: "Salle de presse", href: CHEMIN },
] as const;

export const H1 = { avant: "Salle de ", accent: "presse", apres: " Axion-IA.com." } as const;
export const SURTITRE = "Journalistes · rédactions · podcasts";

/** « En bref » citable (norme N10 : 40 mots au plus). */
export const EN_BREF =
  "Axion-IA.com, marque d’AXION IA SAS, start-up française, met l’IA au travail dans les entreprises, associations, collectivités et organisations. Cette salle de presse réunit les faits à citer, les communiqués datés et le porte-parole.";

export const TITRE_PITCH = { avant: `Axion-IA.com en ${NB_MOTS_PITCH} `, accent: "mots" } as const;
export const NOTE_PITCH_AVANT =
  "Texte libre de reprise, avec la mention « Axion-IA.com ». La règle de remboursement a des conditions : voir les ";
export const NOTE_PITCH_APRES =
  ". Ce prix et cette règle valent pour la Journée IA ; les autres prestations sont sur devis.";

export const TITRE_FAITS = {
  avant: "Les faits ",
  accent: "clés",
  apres: " sur Axion-IA.com",
} as const;
export type IconeFait =
  "societe" | "personne" | "prestations" | "prix" | "remboursement" | "immatriculation";
export interface Fait {
  icone: IconeFait;
  valeur: string;
  texte: string;
  lien?: { href: string; libelle: string };
  /** Lien à la ligne (maquette : première carte) ou à la suite du texte (troisième). */
  saut?: boolean;
  fort?: boolean;
}
/** Trois faits, comme la maquette. Numéro et siège : renvoyés aux mentions légales (jamais répétés hors d'elles). */
export const FAITS: ReadonlyArray<Fait> = [
  {
    icone: "societe",
    valeur: "AXION IA SAS",
    texte: "Société par actions simplifiée française. Marque : Axion-IA.com. Numéro et siège :",
    lien: { href: "/mentions-legales", libelle: "mentions légales" },
    saut: true,
  },
  {
    icone: "prix",
    valeur: PRIX_HT,
    texte: "Prix de la Journée IA.",
    fort: true,
  },
  {
    icone: "remboursement",
    valeur: "Règle de remboursement",
    texte: `Au moins ${SEUIL} HT de gains identifiés par an. Sinon, la journée est remboursée intégralement. Condition : le décideur et les personnes prévues sont présents pendant l’audit.`,
    lien: { href: "/conditions-generales#article-47", libelle: "CGV art. 47" },
  },
];

export const TITRE_COMMUNIQUES = { avant: "Le communiqué de ", accent: "lancement" } as const;
export const COMMUNIQUES_VIDE_TITRE = "Aucun communiqué pour le moment";
export const COMMUNIQUES_VIDE =
  "Aucun communiqué n’est publié pour le moment. Les prochains s’ajoutent ici, du plus récent au plus ancien.";
export const COMMUNIQUES_SUITE =
  "Les prochains communiqués s’ajoutent ici, du plus récent au plus ancien.";
export const LIRE_COMMUNIQUE = "Lire le communiqué";

export const TITRE_PORTE_PAROLE = { avant: "Qui répond aux ", accent: "journalistes" } as const;
export const PORTE_PAROLE = {
  nom: FOUNDER.fullName,
  role: "Fondateur & CEO d’Axion-IA.com",
  /** Version courte de la citation n° 5 de `WILLIAMS_CITATIONS` (maquette 34-presse du 19/12) : sans le trio ni promesse de chiffre d’affaires. */
  citation: "Le dirigeant décide. Nous mettons tout en place.",
  alt: `Portrait de ${FOUNDER.fullName}, porte-parole d’Axion-IA.com`,
} as const;

export const TITRE_FAQ = {
  avant: "Questions des journalistes sur ",
  accent: "Axion-IA.com",
} as const;
/** Une réponse = une suite de morceaux : du texte, ou un lien. */
export type MorceauReponse = string | { href: string; texte: string };
export interface QuestionPresse {
  q: string;
  r: ReadonlyArray<MorceauReponse>;
}
export const FAQ: ReadonlyArray<QuestionPresse> = [
  {
    q: "Qui est derrière Axion-IA.com ?",
    r: [
      `${FOUNDER.fullName}, Fondateur & CEO d’Axion-IA.com, est aussi le porte-parole d’Axion-IA.com auprès de la presse. L’identité légale, le numéro d’immatriculation et l’adresse figurent dans les `,
      { href: "/mentions-legales", texte: "mentions légales" },
      " de la société. Reprenez ces informations telles quelles dans vos articles de presse.",
    ],
  },
  {
    q: "Quels formats d’interview acceptez-vous ?",
    r: [
      `${FOUNDER.fullName}, porte-parole d’Axion-IA.com, accepte tous les formats d’interview : par écrit, par téléphone ou en visio, en vidéo et en podcast. Écrivez à `,
      { href: mailto("Demande presse"), texte: EMAIL_PRESSE },
      " en indiquant votre média, le sujet, le format souhaité et votre date de bouclage, pour que le porte-parole prépare sa réponse.",
    ],
  },
  {
    q: "Puis-je reprendre vos visuels et textes ?",
    r: [
      "Oui : les visuels et textes d’Axion-IA.com se reprennent. Les logos, la charte couleur, le portrait et les textes prêts à reprendre sont dans le kit média. Les images de la ",
      { href: "/galerie", texte: "galerie d’images" },
      " sont sous licence CC BY 4.0, avec la mention « © Axion-IA.com », sauf les logos et les images à droits réservés.",
    ],
  },
  {
    q: "Information fausse : que faire ?",
    r: [
      "Pour signaler une erreur sur Axion-IA.com, écrivez-nous depuis la ",
      { href: "/corrections", texte: "page Corrections d’Axion-IA.com" },
      " en indiquant l’adresse de la page concernée et ce qui est inexact : nous vérifions, puis nous corrigeons si l’erreur est confirmée. Notre façon de travailler est décrite dans la ",
      { href: "/charte-editoriale", texte: "charte éditoriale" },
      " et sur la page ",
      { href: "/transparence", texte: "Transparence IA" },
      ".",
    ],
  },
];

/** Final de la maquette : « Une question ? Nous écrire. », une seule action (pas de second lien vers le kit). */
export const APPEL_FINAL_SALLE = {
  titre: { avant: "Une question ? Nous ", accent: "écrire", apres: "." },
  appui: `${FOUNDER.fullName} répond lui-même aux journalistes.`,
  bouton: "Écrire au porte-parole",
  micro: "Écrit, voix, vidéo, podcast.",
  objet: "Demande presse — Axion-IA.com",
} as const;

/** Pied de production de la maquette (rédigé avec l'aide d'une IA, sous la responsabilité du fondateur). */
export const PIED_PRODUCTION = {
  avant: `Rédigé par l’équipe Axion-IA.com avec l’aide d’une IA, sous la responsabilité de ${FOUNDER.fullName}, fondateur. Mis à jour le `,
  lien: { href: "/equipe/williams", texte: "Qui est derrière" },
} as const;

export const ACTIONS_HERO_SALLE = {
  kit: "Voir le kit média",
} as const;

/** Texte de reprise du héros (maquette). Le prix est LU de `pricing.ts`. */
export const HERO_PITCH_DEBUT =
  "La salle de presse d’Axion-IA.com réunit faits, communiqué et porte-parole. Axion-IA.com aide entreprises, associations et collectivités à gagner du temps et de la rentabilité, avec l’IA appliquée à leurs propres tâches.";
export const HERO_PITCH_SUITE = ` Intervention dans les locaux de l’organisation, partout en France. Prix : ${PRIX_HT} (conditions : CGV).`;
export const HERO_NOTE = {
  titre: "À savoir pour les lecteurs",
  texte:
    "Texte libre de reprise, avec la mention « Axion-IA.com ». Ce prix est celui de la Journée IA ; les autres prestations sont sur devis.",
} as const;
export const ALT_LOGO_PREUVE = "Logos Axion-IA.com, à télécharger dans le kit média";
export const LEGENDE_PREUVES = "Portrait du porte-parole, logo, communiqué et parutions";
export const PREUVES = {
  communique: { cle: "Communiqué", valeur: "Lancement" },
  parutions: { cle: "Parutions", valeur: "FormaVerse" },
} as const;

/**
 * « Ce que la presse a publié » : les deux parutions de la maquette `34-presse` (titres et adresses repris tels quels).
 * Aucune date, aucun chapeau : la maquette n'en porte pas. Les adresses ne sont vérifiables nulle part dans le dépôt.
 */
export const TITRE_PARUTIONS = {
  avant: "Ce que la presse a ",
  accent: "publié",
  apres: " sur Axion-IA.com",
} as const;
export interface Parution {
  sujet: string;
  href: string;
  libelle: string;
  aria: string;
}
export const PARUTIONS: ReadonlyArray<Parution> = [
  {
    sujet: "L’IA et le résultat des entreprises",
    href: "https://formaverse.fr/article/domaines/data-ia-cybersecurite/ia-et-resultat-des-entreprises",
    libelle: "Lire sur FormaVerse",
    aria: "Lire sur FormaVerse, l’article sur le résultat des entreprises",
  },
  {
    sujet: "L’IA et la masse salariale",
    href: "https://formaverse.fr/article/domaines/data-ia-cybersecurite/ia-et-masse-salariale",
    libelle: "Lire sur FormaVerse",
    aria: "Lire sur FormaVerse, l’article sur la masse salariale",
  },
];
export const ACTIONS_PORTE_PAROLE = {
  interview: "Demander une interview",
  fiche: `Fiche de ${FOUNDER.fullName}`,
} as const;

// ── Kit média /fr/presse/kit-media ──────────────────────────────────────────────────────────────────────────────────

export const TITRE_META_KIT = "Kit média Axion-IA.com : logos, couleurs, portrait, contact";
export const DESCRIPTION_META_KIT =
  "Kit média Axion-IA.com : logos en vectoriel, couleurs de la marque, portrait du fondateur, textes à copier, contact presse en français et en anglais.";
export const OG_IMAGE_ALT_KIT =
  "Kit média Axion-IA.com : logos, couleurs, portrait du fondateur et contact presse.";

export const FIL_KIT = [
  { nom: "Accueil", href: "/" },
  { nom: "Salle de presse", href: CHEMIN },
  { nom: "Kit média", href: CHEMIN_KIT },
] as const;

export const H1_KIT = {
  avant: "Kit ",
  accent: "média",
  apres: " et contact presse Axion-IA.com",
} as const;
/** Chapeau du héros (maquette) : la première phrase partout, la suite réservée à l’ordinateur. */
export const LEAD_KIT_DEBUT =
  "Axion-IA.com aide entreprises, associations et collectivités, partout en France, à gagner du temps et de la rentabilité grâce à l’IA.";
export const LEAD_KIT_SUITE =
  " Ce kit média réunit les logos, les couleurs, le portrait du fondateur, les textes à copier et le contact presse.";
export const EN_BREF_KIT = `${LEAD_KIT_DEBUT}${LEAD_KIT_SUITE}`;
export const ACTIONS_HERO_KIT = { voir: "Voir le kit", contact: "Contacter la presse" } as const;
export const PREUVES_KIT = {
  legende: "Contenu du kit : portrait, logos et couleurs",
  portrait: {
    titre: "Portrait",
    detail: "Fichier carré, aperçu recadré",
    alt: `Aperçu recadré du portrait de ${FOUNDER.fullName}, fichier du kit média`,
  },
  logoBlanc: "Logo Axion-IA.com blanc, pour fond sombre",
  logoCouleur: "Logo Axion-IA.com à télécharger en SVG",
  teintes: "Couleurs de la marque : orange brique, mocha, ivoire, sable",
} as const;

export const TITRE_LOGOS = { avant: "Les ", accent: "logos", apres: " Axion-IA.com" } as const;
export interface LogoKit {
  fichier: string;
  alt: string;
  nom: string;
  detail: string;
  fond: "ivoire" | "brique";
  bouton: string;
}
export const LOGOS: ReadonlyArray<LogoKit> = [
  {
    fichier: "/images/axion-ia-logo-vectoriel-couleur.svg",
    alt: "Logo Axion-IA.com en couleur, présenté sur fond ivoire",
    nom: "Couleur",
    detail: "Sur ivoire, blanc, sable et mocha. SVG.",
    fond: "ivoire",
    bouton: "Logo couleur (SVG)",
  },
  {
    fichier: "/images/axion-ia-logo-vectoriel-blanc-fond-sombre.svg",
    alt: "Logo Axion-IA.com en blanc, présenté sur fond orange brique",
    nom: "Blanc",
    detail: "Sur orange brique et photo sombre. SVG.",
    fond: "brique",
    bouton: "Logo blanc (SVG)",
  },
];
export const LOGO_LARGEUR = 1229;
export const LOGO_HAUTEUR = 521;
export const REGLES_LOGO: ReadonlyArray<{
  titre: string;
  texte: string;
  icone: "ban" | "ruler" | "shield";
}> = [
  { titre: "Ne pas le toucher", texte: "Ni déformer, ni recolorer, ni ombrer.", icone: "ban" },
  {
    titre: "Assez grand",
    texte: "96 px de large au moins à l’écran, 25 mm à l’impression.",
    icone: "ruler",
  },
  {
    titre: "De l’air autour",
    texte: "Un vide égal à la hauteur de la pastille, tout autour.",
    icone: "shield",
  },
];
export const AUTRES_FORMATS_TITRE = "Autres formats (WebP, carré, avatar)";
export const AUTRES_FORMATS: ReadonlyArray<{
  nom: string;
  detail: string;
  bouton: string;
  fichier: string;
}> = [
  {
    nom: "Logo rectangle, version claire",
    detail: "WebP, fond blanc",
    bouton: "Rectangle clair, WebP",
    fichier: "/images/axion-ia-logo-horizontal-fond-blanc.webp",
  },
  {
    nom: "Logo rectangle, fond transparent",
    detail: "WebP, à placer sur fond clair ou sombre",
    bouton: "Rectangle transparent, WebP",
    fichier: "/images/axion-ia-logo-horizontal-transparent.webp",
  },
  {
    nom: "Logo carré",
    detail: "WebP",
    bouton: "Logo carré, WebP",
    fichier: "/images/axion-ia-logo-full-transparent-toutes-couleurs-fond-versatile.webp",
  },
  {
    nom: "Avatar des réseaux",
    detail: "WebP, rond",
    bouton: "Avatar des réseaux, WebP",
    fichier: "/images/axion-ia-logo-format-cercle-avatar-profil-linkedin-reseaux.webp",
  },
];

export const TITRE_COULEURS = {
  avant: "Les ",
  accent: "couleurs",
  apres: " de la marque Axion-IA.com",
} as const;
/** Palette de la charte (§ 4), les six couleurs de la maquette. La COULEUR de la pastille vient d'un jeton (classe) ; le code HEX n'est qu'un texte. */
export interface Teinte {
  nom: string;
  hex: string;
  classe: string;
}
export const TEINTES: ReadonlyArray<Teinte> = [
  { nom: "Orange brique", hex: "#b23f16", classe: "brique" }, // hex-ok: charte § 4, code affiché aux journalistes
  { nom: "Mocha", hex: "#2a2520", classe: "mocha" }, // hex-ok: charte § 4
  { nom: "Ivoire", hex: "#faf8f3", classe: "ivoire" }, // hex-ok: charte § 4
  { nom: "Sable", hex: "#f0e9da", classe: "sable" }, // hex-ok: charte § 4
  { nom: "Brique foncé", hex: "#8c3010", classe: "foncee" }, // hex-ok: charte § 4
  { nom: "Pêche", hex: "#f5e3d8", classe: "peche" }, // hex-ok: charte § 4
];
export const NOTE_COULEURS = {
  avant: "Le bleu n’est pas une couleur de la marque. Fichier texte complet (HEX et RVB) : ",
  lien: { href: "/api/presse/charte-couleur", texte: "charte couleur" },
  apres: ". Polices : Manrope et Fraunces.",
} as const;

export const TITRE_PORTRAIT = {
  avant: "Le ",
  accent: "portrait",
  apres: " du fondateur d’Axion-IA.com",
} as const;
export const PORTRAIT = {
  fichier: "/images/axion-ia-fondateur-williams-jullin-portrait-professionnel.jpg",
  alt: `Portrait professionnel de ${FOUNDER.fullName}, fichier du kit à télécharger`,
  boutonLong: "Télécharger le portrait (JPG)",
  boutonCourt: "Portrait (JPG)",
  note: "Fichier JPG carré (l’aperçu est recadré) de 2 048 × 2 048 px, environ 450 Ko. Usage éditorial presse, avec la mention « © Axion-IA.com ».",
} as const;

export const TITRE_TEXTES = {
  avant: "Des textes ",
  accent: "à copier",
  apres: " sur Axion-IA.com",
} as const;
const PHRASE =
  "Axion-IA.com est une start-up française qui aide entreprises, associations et collectivités à gagner du temps et de la rentabilité, en mettant l’IA au travail sur leurs propres tâches.";
const PRESENTATION = `${PHRASE} Sa prestation phare est la Journée IA. Un collaborateur d’Axion-IA.com se rend dans les locaux de l’organisation, partout en France, pour auditer les tâches le matin et former les équipes l’après-midi. Prix : ${PRIX_HT} (conditions : CGV).`;
const TITRE_FONDATEUR = "Fondateur & CEO d’Axion-IA.com";
const BIO_COURTE = `${FOUNDER.fullName} est Fondateur & CEO d’Axion-IA.com, start-up française. Il se consacre à l’intelligence artificielle appliquée à l’entreprise.`;
const BIO_LONGUE = [
  `${FOUNDER.fullName} est Fondateur & CEO d’Axion-IA.com. Axion-IA.com est une start-up française qui met l’intelligence artificielle au travail dans les entreprises, associations, collectivités et organisations.`,
  "Il s’adresse aux dirigeants : la rentabilité à protéger, le temps qui manque, les équipes à embarquer sans les brusquer.",
  "Il se consacre à l’intelligence artificielle appliquée à l’entreprise : des assistants qui s’occupent d’une tâche du début à la fin. L’IA est branchée sur les outils déjà en place. Axion-IA.com est une entreprise avec ses équipes : un collaborateur d’Axion-IA.com intervient dans les locaux de ses clients.",
] as const;
export interface TexteACopier {
  titre: string;
  /** Paragraphes ; sans `volet`, ils sont affichés tels quels. */
  paragraphes: ReadonlyArray<string>;
  /** Libellé du volet (« Lire le texte ») : fermé au téléphone, ouvert à l’ordinateur (`ouvert` : toujours ouvert). */
  volet?: string;
  ouvert?: boolean;
  large?: boolean;
  /** Citations, affichées en blockquote. */
  citations?: ReadonlyArray<string>;
}
export const TEXTES: ReadonlyArray<TexteACopier> = [
  {
    titre: "Axion-IA.com en une phrase",
    paragraphes: [PHRASE],
    volet: "Lire le texte",
    ouvert: true,
    large: true,
  },
  {
    titre: "Présentation complète",
    paragraphes: [PRESENTATION],
    volet: "Lire le texte",
    large: true,
  },
  { titre: "Titres à utiliser", paragraphes: [TITRE_FONDATEUR] },
  { titre: "Biographie courte", paragraphes: [BIO_COURTE], volet: "Lire le texte" },
  { titre: "Biographie longue", paragraphes: BIO_LONGUE, volet: "Lire le texte", large: true },
  {
    titre: `Citations de ${FOUNDER.fullName}`,
    paragraphes: [],
    volet: "Lire les citations",
    large: true,
    citations: ["Le dirigeant décide. Nous mettons tout en place.", WILLIAMS_CITATIONS.items[3]],
  },
];

export const TITRE_VISUELS = {
  avant: "La ",
  accent: "galerie",
  apres: " d’images d’Axion-IA.com",
} as const;
export const LIEN_GALERIE = {
  href: "/galerie",
  titre: "Voir la galerie d’images",
  texte: "CC BY 4.0, avec la mention « © Axion-IA.com », hors logos et droits réservés.",
} as const;

export const TITRE_CONTACT = {
  avant: "Contact ",
  accent: "presse",
  apres: " Axion-IA.com",
} as const;
export const CONTACT_QUESTION = {
  avant: "Une question ? ",
  lien: "Nous écrire",
  apres: ".",
} as const;
export const CONTACT_REPONSE = {
  nom: FOUNDER.fullName,
  texte: "répond lui-même aux journalistes.",
} as const;
export const CONTACT_STATUT =
  "Les collaborateurs d’Axion-IA.com exercent sous leur propre statut professionnel.";
export const CONTACT_CONFIDENTIALITE = {
  avant: "Vos données servent à vous répondre : ",
  lien: { href: "/politique-confidentialite", texte: "politique de confidentialité" },
  apres: ".",
} as const;
export const CONTACT_MICRO = "Écrit, voix, vidéo, podcast.";
