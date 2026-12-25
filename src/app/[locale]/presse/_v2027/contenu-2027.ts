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
export const DATE_MAJ_ISO = "2026-12-16";
export const DATE_MAJ_LISIBLE = "16 décembre 2026";
export const EMAIL_PRESSE = "presse@axion-ia.com";

/** « 1 490 € HT », lu dans `pricing.ts`. */
export const PRIX_HT: string = formatTierPrice(JOURNEE_IA_TIER, "fr");
/** « 10 000 € », lu dans `journee-ia-commun.ts`. */
const SEUIL: string = formatAmount(SEUIL_REMBOURSEMENT_EUR, "fr", { compact: true });

/** Lien mailto : l'objet est encodé ici, une seule fois. */
export const mailto = (objet: string): string =>
  `mailto:${EMAIL_PRESSE}?subject=${encodeURIComponent(objet)}`;

// ── Le pitch : la phrase citable, reprise à l'identique partout (page, texte à copier, JSON-LD) ─────────────────────

export const PITCH = `Axion-IA.com est une entreprise française qui met l’IA au travail dans les entreprises, associations, collectivités et organisations. Sa première prestation, la Journée IA : un spécialiste de l’équipe se rend dans les locaux de l’organisation, partout en France, pour auditer les tâches le matin et former les équipes l’après-midi. Prix : ${PRIX_HT}.`;
export const NB_MOTS_PITCH = PITCH.split(/\s+/).length;

// ── Salle de presse /fr/presse ──────────────────────────────────────────────────────────────────────────────────────

export const TITRE_META = "Salle de presse Axion-IA.com : faits, communiqués, contact";
export const DESCRIPTION_META = `Journalistes : Axion-IA.com en ${NB_MOTS_PITCH} mots, des faits à citer, communiqués datés, porte-parole en français et en anglais, contact presse.`;
export const OG_IMAGE_ALT =
  "Salle de presse Axion-IA.com : faits à citer, communiqués datés et porte-parole.";

export const FIL = [
  { nom: "Accueil", href: "/" },
  { nom: "Salle de presse", href: CHEMIN },
] as const;

export const H1 = { avant: "Salle de ", accent: "presse", apres: " Axion-IA.com." } as const;
export const SURTITRE = "Journalistes · rédactions · podcasts";

/** « En bref » citable (norme N10 : 40 mots au plus). */
export const EN_BREF =
  "Axion-IA.com, entreprise française, met l’IA au travail dans les entreprises, associations, collectivités et organisations. Cette salle de presse réunit les faits à citer, les communiqués datés et le porte-parole.";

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
  fort?: boolean;
}
/** Trois faits, comme la maquette. Numéro et siège : renvoyés aux mentions légales (jamais répétés hors d'elles). */
export const FAITS: ReadonlyArray<Fait> = [
  {
    icone: "societe",
    valeur: "Axion-IA.com",
    texte: "Société par actions simplifiée française. Raison sociale, numéro et siège :",
    lien: { href: "/mentions-legales", libelle: "mentions légales" },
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
/** Aucun communiqué publié : le titre n'en promet pas un. */
export const TITRE_COMMUNIQUES_VIDE = { avant: "Les ", accent: "communiqués" } as const;
export const COMMUNIQUES_VIDE =
  "Aucun communiqué n’est publié pour le moment. Les prochains s’ajoutent ici, du plus récent au plus ancien.";
export const COMMUNIQUES_SUITE =
  "Les prochains communiqués s’ajoutent ici, du plus récent au plus ancien.";
export const LIRE_COMMUNIQUE = "Lire le communiqué";

export const TITRE_PORTE_PAROLE = { avant: "Qui répond aux ", accent: "journalistes" } as const;
export const PORTE_PAROLE = {
  nom: FOUNDER.fullName,
  role: "Fondateur et dirigeant d’Axion-IA.com",
  /** Citation n° 5 de `WILLIAMS_CITATIONS` : la seule qui ne porte ni le trio ni une promesse de chiffre d’affaires. */
  citation: WILLIAMS_CITATIONS.items[4],
  formats: ["Français · English", "Écrit", "Voix et podcast", "Vidéo"],
  alt: `Portrait de ${FOUNDER.fullName}, fondateur et dirigeant d’Axion-IA.com`,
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
    q: "Qui est derrière Axion-IA.com\u202f?",
    r: [
      "Axion-IA.com est la marque d’une société par actions simplifiée française, qui met l’IA au travail dans les entreprises, associations, collectivités et organisations. ",
      `${FOUNDER.fullName} en est le fondateur et le dirigeant. La raison sociale, le numéro d’immatriculation et le siège figurent dans les `,
      { href: "/mentions-legales", texte: "mentions légales" },
      ", que vous pouvez citer telles quelles.",
    ],
  },
  {
    q: "Acceptez-vous les interviews écrites, audio, vidéo et podcast\u202f?",
    r: [
      `Oui. ${FOUNDER.fullName} répond en français et en anglais, par écrit, par téléphone ou en visio, en vidéo comme en podcast. Écrivez à `,
      { href: mailto("Demande presse"), texte: EMAIL_PRESSE },
      " en indiquant votre média, le sujet et votre date de bouclage : nous vous répondons par e-mail.",
    ],
  },
  {
    q: "Puis-je reprendre vos visuels et vos textes\u202f?",
    r: [
      "Oui, sauf les photos du fondateur : tous droits réservés, reproduction sur accord écrit préalable. Les logos en vectoriel, la charte couleur et les textes prêts à reprendre sont dans le ",
      { href: CHEMIN_KIT, texte: "kit média" },
      ". Les images de la ",
      { href: "/galerie", texte: "galerie" },
      " sont sous licence CC BY 4.0, avec la mention «\u00a0© Axion-IA.com\u00a0», hors logos et images à droits réservés. Les images faites par IA n’annoncent aucune licence.",
    ],
  },
  {
    q: "Proposez-vous des exclusivités\u202f?",
    r: [
      "Oui, sous réserve de réciprocité éditoriale. Écrivez à ",
      { href: mailto("Exclusivité"), texte: EMAIL_PRESSE },
      " avec l’objet «\u00a0Exclusivité\u00a0», en précisant votre média et votre sujet. Les conditions se fixent ensemble, média par média, par écrit et avant toute publication.",
    ],
  },
  {
    q: "Une information sur vous est fausse\u00a0: que faire\u202f?",
    r: [
      "Écrivez-nous depuis la page ",
      { href: "/corrections", texte: "Corrections" },
      ", en indiquant l’adresse de la page et l’information inexacte : nous vérifions, puis nous corrigeons. Notre façon de travailler est décrite dans la ",
      { href: "/charte-editoriale", texte: "charte éditoriale" },
      " et sur la page ",
      { href: "/transparence", texte: "Transparence IA" },
      ".",
    ],
  },
];

/** Final de la maquette : « Une question ? Nous écrire. », une seule action (pas de second lien vers le kit). */
export const APPEL_FINAL_SALLE = {
  titre: { avant: "Une question\u202f? Nous ", accent: "écrire", apres: "." },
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
export const HERO_PITCH_SUITE = ` Intervention dans les locaux de l’organisation, partout en France. Prix\u00a0: ${PRIX_HT} (conditions\u00a0: CGV).`;
export const HERO_NOTE = {
  titre: "À savoir pour les lecteurs",
  texte:
    "Texte libre de reprise, avec la mention «\u00a0Axion-IA.com\u00a0». Ce prix est celui de la Journée IA ; les autres prestations sont sur devis.",
} as const;
export const ALT_LOGO_PREUVE = "Logos Axion-IA.com, à télécharger dans le kit média";
export const LEGENDE_PREUVES = "Portrait du porte-parole, logo, communiqué et parutions";
export const LEGENDE_PREUVES_SANS_COMMUNIQUE = "Portrait du porte-parole, logo et parutions";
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
  fiche: "Voir sa fiche",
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

export const H1_KIT = { avant: "Kit ", accent: "média", apres: " et contact presse." } as const;
export const SURTITRE_KIT = "Logos · couleurs · portrait · textes";
export const EN_BREF_KIT =
  "Le kit média d’Axion-IA.com réunit les logos en vectoriel, les couleurs de la marque, le portrait du fondateur et des textes prêts à copier. Contact presse en français et en anglais.";
export const ACTIONS_HERO_KIT = { voir: "Voir le kit", contact: "Contacter la presse" } as const;

export const TITRE_LOGOS = { avant: "Les ", accent: "logos", apres: " Axion-IA.com" } as const;
export interface LogoKit {
  fichier: string;
  alt: string;
  nom: string;
  detail: string;
  fond: "ivoire" | "brique";
}
export const LOGOS: ReadonlyArray<LogoKit> = [
  {
    fichier: "/images/axion-ia-logo-vectoriel-couleur.svg",
    alt: "Logo Axion-IA.com en couleur, sur fond ivoire",
    nom: "Couleur",
    detail: "Sur ivoire, blanc, sable et mocha. SVG.",
    fond: "ivoire",
  },
  {
    fichier: "/images/axion-ia-logo-vectoriel-blanc-fond-sombre.svg",
    alt: "Logo Axion-IA.com en blanc, sur fond orange brique",
    nom: "Blanc",
    detail: "Sur orange brique et photo sombre. SVG.",
    fond: "brique",
  },
];
export const LOGO_LARGEUR = 1229;
export const LOGO_HAUTEUR = 521;
export const REGLES_LOGO: ReadonlyArray<{ titre: string; texte: string }> = [
  {
    titre: "Ne pas le toucher",
    texte: "Ni déformer, ni recolorer, ni ajouter d’ombre ou de contour.",
  },
  { titre: "Assez grand", texte: "96 px de large au moins à l’écran, 25 mm à l’impression." },
  { titre: "De l’air autour", texte: "Un vide égal à la hauteur de la pastille, tout autour." },
];
export const AUTRES_FORMATS_TITRE = "Autres formats (WebP, rond, carré)";
export const AUTRES_FORMATS: ReadonlyArray<{ nom: string; fichier: string }> = [
  {
    nom: "Logo principal, fond blanc",
    fichier: "/images/axion-ia-logo-horizontal-fond-blanc.webp",
  },
  { nom: "Logo, fond transparent", fichier: "/images/axion-ia-logo-horizontal-transparent.webp" },
  {
    nom: "Logo carré",
    fichier: "/images/axion-ia-logo-full-transparent-toutes-couleurs-fond-versatile.webp",
  },
  {
    nom: "Logo rond (avatar)",
    fichier: "/images/axion-ia-logo-format-cercle-avatar-profil-linkedin-reseaux.webp",
  },
];

export const TITRE_COULEURS = { avant: "Les ", accent: "couleurs" } as const;
/** Palette de la charte (§ 4). La COULEUR de la pastille vient d'un jeton (classe) ; le code HEX n'est qu'un texte. */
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
  { nom: "Encre", hex: "#14100e", classe: "encre" }, // hex-ok: charte § 4
  { nom: "Brique foncé", hex: "#8c3010", classe: "foncee" }, // hex-ok: charte § 4
  { nom: "Pêche", hex: "#f5e3d8", classe: "peche" }, // hex-ok: charte § 4
  { nom: "Texte", hex: "#1a1815", classe: "texte" }, // hex-ok: charte § 4
];
export const NOTE_COULEURS =
  "Le bleu n’est pas une couleur de la marque. Polices : Manrope et Fraunces.";

export const TITRE_PORTRAIT = { avant: "Le ", accent: "portrait" } as const;
export const PORTRAIT = {
  fichier: "/images/axion-ia-fondateur-williams-jullin-portrait-professionnel.jpg",
  bouton: "Télécharger le portrait (JPG)",
  note: "Tous droits réservés : reproduction sur accord écrit préalable. Mention : «\u00a0© Axion-IA.com\u00a0». Format carré, 2\u202f048\u00a0×\u00a02\u202f048\u00a0px.",
} as const;

export const TITRE_TEXTES = {
  avant: "Des textes ",
  accent: "à copier",
  apres: " sur Axion-IA.com",
} as const;
const PHRASE =
  "Axion-IA.com est une entreprise française qui met l’IA au travail dans les entreprises, associations, collectivités et organisations.";
const BIO_COURTE = `${FOUNDER.fullName} est le fondateur et dirigeant d’Axion-IA.com, entreprise française. Après plus de trente ans de direction d’entreprises, il se consacre à l’intelligence artificielle appliquée à l’entreprise.`;
const BIO_LONGUE = [
  `${FOUNDER.fullName} est le fondateur et dirigeant d’Axion-IA.com, entreprise française qui met l’intelligence artificielle au travail dans les entreprises, associations, collectivités et organisations.`,
  "Il dirige des entreprises depuis plus de trente ans, en France et à l’international. Il connaît de l’intérieur les contraintes d’un dirigeant : la rentabilité à protéger, le temps qui manque, les équipes à embarquer sans les brusquer.",
  "Il se consacre à l’intelligence artificielle appliquée à l’entreprise : des assistants qui prennent une tâche en charge du début à la fin, et l’IA branchée sur les outils existants. Axion-IA.com est une entreprise avec ses équipes : ses spécialistes interviennent dans les entreprises, dans leurs locaux.",
] as const;
export interface TexteACopier {
  titre: string;
  /** Paragraphes ; `replie` = repliable au téléphone (texte long). */
  paragraphes: ReadonlyArray<string>;
  replie?: boolean;
  /** Citations (les deux dernières de la fiche), affichées en blockquote. */
  citations?: ReadonlyArray<string>;
  note?: { avant: string; lien: { href: string; texte: string }; apres: string };
}
export const TEXTES: ReadonlyArray<TexteACopier> = [
  { titre: "Axion-IA.com en une phrase", paragraphes: [PHRASE] },
  {
    titre: "Présentation complète",
    paragraphes: [PITCH],
    replie: true,
    note: {
      avant: "La règle de remboursement a des conditions : voir les ",
      lien: { href: "/conditions-generales", texte: "conditions générales" },
      apres: ".",
    },
  },
  { titre: "Biographie courte", paragraphes: [BIO_COURTE] },
  { titre: "Biographie longue", paragraphes: BIO_LONGUE, replie: true },
  {
    titre: `Citations de ${FOUNDER.fullName}`,
    paragraphes: [],
    citations: [WILLIAMS_CITATIONS.items[4], WILLIAMS_CITATIONS.items[3]],
  },
  {
    titre: "Titres à utiliser",
    paragraphes: [
      "Fondateur et dirigeant d’Axion-IA.com · Spécialiste de l’IA appliquée à l’entreprise",
    ],
  },
];
export const RESUME_REPLI = "Lire le texte";

export const TITRE_VISUELS = { avant: "Des visuels ", accent: "réutilisables" } as const;
export const LIENS_VISUELS: ReadonlyArray<{ href: string; titre: string; texte: string }> = [
  {
    href: "/galerie",
    titre: "Voir la banque d’images",
    texte:
      "Licence CC BY 4.0, avec la mention «\u00a0© Axion-IA.com — axion-ia.com\u00a0». Hors logos et images à droits réservés. Les images faites par IA n’annoncent aucune licence.",
  },
  { href: CHEMIN, titre: "Salle de presse", texte: "Faits, communiqués datés, porte-parole." },
];

export const TITRE_CONTACT = {
  avant: "Contact ",
  accent: "presse",
  apres: " Axion-IA.com",
} as const;
export const CONTACT_PUCES = ["Français · English", "Écrit, voix, vidéo, podcast"] as const;
export const CONTACT_FORMULAIRE_TITRE = "Envoyer une demande presse";
export const CONTACT_CONFIDENTIALITE = {
  avant: "Vos données servent à répondre à votre demande. ",
  lien: { href: "/politique-confidentialite", texte: "Confidentialité" },
  apres: ".",
} as const;

export const APPEL_FINAL_KIT = {
  titre: { avant: "Besoin des faits ", accent: "à citer", apres: "\u202f?" },
  appui: "La salle de presse réunit les faits, les communiqués datés et le porte-parole.",
} as const;

// ── Reprises de l'ancienne salle de presse (allumage, 21/12/2026) ────────────────────────────────────────────────────
// Tout ce que montrait l'ancienne page et que la maquette n'avait pas : filtres des communiqués, PDF, identité légale,
// bio et coordonnées du porte-parole, étude, retombées, banque d'images, formulaire. Aucun délai de réponse affiché.

export const FILTRES = {
  titre: "Filtrer les communiqués",
  region: "Région",
  secteur: "Secteur",
  audience: "Audience",
  toutesRegions: "Toutes les régions",
  tousSecteurs: "Tous les secteurs",
  toutesAudiences: "Toutes",
  audienceGenerale: "Grand public",
  audienceFondateur: "Fondateur",
  appliquer: "Appliquer",
  reinitialiser: "Réinitialiser",
  aucunResultat: "Aucun communiqué ne correspond à ce filtre.",
} as const;
export const TELECHARGER_PDF = "Télécharger le PDF";

export const FAITS_LEGAUX = {
  titre: "Identité légale",
  raisonSociale: "Raison sociale",
  /** La raison sociale ne s'écrit que dans les mentions légales et les CGV (audit GEO du 22/12/2026, S11). */
  raisonSocialeLien: "Voir les mentions légales",
  immatriculation: "Immatriculation",
  siren: "SIREN",
  siege: "Siège social",
} as const;

export const PORTE_PAROLE_PLUS = {
  bioTitre: "Biographie courte",
  langues: "Langues d’interview",
  expertise: "Domaines d’expertise",
  linkedin: "LinkedIn",
  linkedinUrl: "https://www.linkedin.com/in/williamsjullin/",
  telecharger: "Télécharger le portrait",
  portraitFichier: "/images/axion-ia-fondateur-williams-jullin-portrait-professionnel.jpg",
  mention:
    "Portrait en haute résolution. Tous droits réservés : reproduction sur accord écrit préalable.",
  langueCodes: ["FR", "EN"],
  expertises: [
    "IA opérationnelle",
    "Mise en place de l’IA en entreprise",
    "Méthode d’audit IA",
    "Chiffrage des coûts de l’IA",
    "Souveraineté des données en Europe",
  ],
} as const;

export const ETUDE = {
  surtitre: "Étude Axion-IA.com",
  description:
    "Axion-IA.com mène l’Observatoire de l’IA dans les entreprises en France, une étude indépendante en données ouvertes (CC BY 4.0) sur la maturité, les usages, les budgets et les freins à l’IA. Les résultats chiffrés sont publiés au fil de l’enquête, une fois l’échantillon significatif.",
  echantillon: "Sur un échantillon de",
} as const;

export const COUVERTURE = {
  titre: { avant: "Retombées ", accent: "presse", apres: " récentes" },
  lire: "Lire l’article",
} as const;

export const BANQUE = {
  titre: { avant: "La banque d’", accent: "images", apres: " Axion-IA.com" },
  texte:
    "Visuels sous licence CC BY 4.0, avec la mention «\u00a0© Axion-IA.com — axion-ia.com\u00a0». Hors logos et images à droits réservés. Les images faites par IA n’annoncent aucune licence.",
  bouton: "Voir la galerie",
} as const;

export const DOCUMENTS_KIT = {
  titre: { avant: "Documents du ", accent: "kit", apres: " média" },
} as const;

export const FORMULAIRE_SALLE = {
  titre: { avant: "Envoyer une ", accent: "demande presse" },
  appui:
    "Interview, kit média, citation, podcast, vérification d’un fait : décrivez votre demande, nous vous répondons par e-mail.",
  objet: "Demande presse — Axion-IA.com",
} as const;
