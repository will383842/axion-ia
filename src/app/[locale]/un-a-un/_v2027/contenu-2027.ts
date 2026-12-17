/**
 * Le Coaching IA, version 2027 : TOUT le texte du nouveau corps, en un seul endroit (le HTML, le JSON-LD et les
 * métadonnées en dérivent). Source : maquette `21-coaching` + `FICHE-SEO.md` (dépôt des plans, 16/12/2026).
 * Ce fichier ne lit PAS l'ancien `page.tsx`. Les faits sont LUS dans `src/content`, jamais retapés :
 *   · prix de la Journée IA → `pricing.ts` (`JOURNEE_IA_TIER`, `formatTierPrice`) ;
 *   · premier échange       → `PREMIER_CONTACT` (`offre.ts`), jamais une durée ni « Diagnostic IA ».
 * Le coaching est SUR DEVIS : aucun prix, aucun délai chiffré, aucune garantie de résultat.
 */
import { JOURNEE_IA_TIER, formatTierPrice } from "@/content/pricing";

export const CLE_PAGE = "coaching" as const;
export const CHEMIN = "/un-a-un";
export const DATE_MAJ_ISO = "2026-12-16";
export const DATE_MAJ_LISIBLE = "16 décembre 2026";

/** « 1 490 € HT », lu dans `pricing.ts`. */
export const PRIX_JOURNEE_HT: string = formatTierPrice(JOURNEE_IA_TIER, "fr");

/** Le gabarit du layout ajoute « · Axion-IA.com » : le titre rendu est celui de la FICHE-SEO (55 caractères). */
export const TITRE_META = "Coaching IA : dirigeant ou collaborateur";
export const MARQUE_TITRE = " · Axion-IA.com";
export const DESCRIPTION_META =
  "Coaching IA : une journée en tête-à-tête avec un expert, sur vos vraies tâches, et un livrable écrit à votre nom. Dirigeant ou collaborateur. Sur devis.";
export const OG_IMAGE_ALT =
  "Coaching IA : une journée à deux, sur vos vraies tâches. Axion-IA.com.";

export const H1 = {
  avant: "Coaching IA : une journée à deux, sur ",
  accent: "vos",
  apres: " vraies tâches",
} as const;
export const H1_TEXTE = "Coaching IA : une journée à deux, sur vos vraies tâches";

export const FIL = [
  { nom: "Accueil", href: "/" },
  { nom: "Coaching IA", href: CHEMIN },
] as const;

export const EN_BREF =
  "Le Coaching IA d’Axion-IA.com est une journée de travail en tête-à-tête avec un expert, pour un dirigeant ou un collaborateur, sur ses vraies tâches, chez vous ou à distance. Elle donne un livrable écrit à son nom. Sur devis.";

export const ALT_HEROS =
  "Deux personnes face à face autour d’un ordinateur : un expert Axion-IA.com et vous, avec une liste de tâches cochées à côté";
export const PASTILLE_HEROS = "Un expert, vous";

export const PROFILS = {
  titre: { avant: "Coaching IA : dirigeant ou ", accent: "collaborateur" },
  dirigeant: { titre: "Le dirigeant", phrase: "Il repart avec une note de cadrage." },
  collaborateur: {
    titre: "Le collaborateur clé",
    phrase: "Il repart avec un cahier de consignes.",
    lien: { href: "/fr/interventions/coaching-decouverte", libelle: "Le format collaborateur" },
  },
  legende: "tâche préparée par l’IA",
  /** Agenda illustratif : « m » réunion, « r » rendez-vous, « t » tâche, « ia » tâche préparée par l’IA. */
  agendaDirigeant: ["m", "r", "m", "ia", "r", "r", "ia", "m", "m", "ia"],
  agendaCollaborateur: ["t", "ia", "t", "ia", "t", "ia", "t", "ia", "ia", "t"],
  jours: ["L", "M", "M", "J", "V"],
} as const;

export const DEROULE = {
  titre: { avant: "Le Coaching IA en quatre ", accent: "temps" },
  etapes: [
    { titre: "On prépare", texte: "Votre poste, vos outils." },
    { titre: "On choisit", texte: "Un échange, gratuit, pour les dossiers." },
    { titre: "On travaille", texte: "Une journée à deux, sur du réel." },
    { titre: "Vous recevez", texte: "Un livrable écrit." },
  ],
} as const;

export const LIVRABLES = {
  titre: { avant: "Ce que le Coaching IA vous ", accent: "remet" },
  dirigeant: {
    tag: "Dirigeant",
    titre: "Note de cadrage",
    alt: "Exemple : cinq leviers classés du plus fort au plus faible impact",
    leviers: [
      { nom: "Veille", largeur: 96 },
      { nom: "Appels d’offres", largeur: 78 },
      { nom: "Planning", largeur: 61 },
      { nom: "Stocks", largeur: 46 },
      { nom: "E-mails", largeur: 34 },
    ],
    legende: "Exemple de leviers, classés.",
  },
  collaborateur: {
    tag: "Collaborateur",
    titre: "Cahier de consignes",
    methodes: ["Trier les e-mails", "Préparer les réunions", "Suivre les commandes"],
    legende: "Exemple de méthodes, testées sur vos dossiers.",
  },
} as const;

/** Nombre de personnes de la Journée IA (REGISTRE-FAITS § 2 : jusqu’à 15 personnes formées). */
export const PERSONNES_JOURNEE = 15;

export const CHOIX = {
  titre: { avant: "Une personne, ou toute l’", accent: "équipe", apres: " ?" },
  ici: "Cette page",
  cartes: [
    {
      id: "coaching",
      titre: "Coaching IA",
      qui: "1 personne",
      prix: "Sur devis",
      personnes: 1,
      lien: null,
    },
    {
      id: "journee",
      titre: "La Journée IA",
      qui: `Jusqu’à ${PERSONNES_JOURNEE} personnes`,
      prix: PRIX_JOURNEE_HT,
      personnes: PERSONNES_JOURNEE,
      lien: { href: "/fr/journee-ia", libelle: "Voir la Journée IA" },
    },
    {
      id: "formation",
      titre: "La formation",
      qui: "Un groupe",
      prix: "Sur devis",
      personnes: 8,
      lien: { href: "/fr/formations", libelle: "Voir les formations" },
    },
  ],
} as const;

export const REGULIER = {
  titre: { avant: "Pour durer : le Coaching IA ", accent: "régulier" },
  appui: "Un rendez-vous qui revient, sur devis.",
  lien: { href: "/fr/contact", libelle: "Nous écrire" },
  legende: "un rendez-vous",
  jours: ["L", "M", "M", "J", "V", "S", "D"],
  /** 28 cases ; les rendez-vous tombent un jour par semaine. */
  rendezVous: [2, 9, 16, 23],
} as const;

export const PARTOUT = {
  titre: { avant: "Partout en France, ou à ", accent: "distance" },
  appui: "Chez vous ou en visio.",
  lien: { href: "/fr/implantations", libelle: "Toutes nos régions" },
  /** Liens vers les régions : le maillage de l’ancienne page (couverture nationale) est conservé. */
  regions: "Les régions où nous intervenons",
} as const;

export interface QuestionCoaching {
  q: string;
  r: string;
  /** Fragments de la réponse transformés en liens (le texte brut reste celui du JSON-LD). */
  liens?: ReadonlyArray<{ texte: string; href: string }>;
}

/** 8 questions : le texte visible EST celui du FAQPage. */
export const FAQ_VISIBLES: ReadonlyArray<QuestionCoaching> = [
  {
    q: "Qu’est-ce que le Coaching IA ?",
    r: "Le Coaching IA est une prestation de conseil sur devis : un expert Axion-IA.com travaille une journée avec une seule personne, sur les tâches de son poste, puis remet un livrable écrit. Ce n’est ni une formation collective ni une démonstration d’outils : tout part de vos dossiers réels et de votre quotidien.",
  },
  {
    q: "À qui s’adresse le Coaching IA ?",
    r: "Le Coaching IA s’adresse à deux profils. Le dirigeant, pour reprendre la main sur son temps, sa charge et ses décisions. Le collaborateur clé (secrétaire, comptable, commercial, responsable de service…), pour alléger les tâches qui reviennent sans cesse. Les indépendants et les managers suivent le même déroulé, adapté à leur activité, précisé lors du premier échange.",
  },
  {
    q: "Que se passe-t-il pendant le Coaching IA ?",
    r: "Le Coaching IA se déroule en quatre temps : la préparation de votre poste et de vos outils, un premier échange pour choisir les dossiers, la journée à deux avec un expert Axion-IA.com sur vos vrais dossiers, puis le livrable écrit. On utilise les assistants courants (ChatGPT, Claude, Gemini) ; les délais sont précisés au devis.",
  },
  {
    q: "Que reçois-je après la journée ?",
    r: "Un livrable écrit et nominatif. Pour un dirigeant : une note de cadrage, avec le panorama IA de son secteur, 5 à 10 leviers classés par impact et par urgence, et des scénarios à trois ans. Pour un collaborateur : un cahier de consignes (3 à 5 méthodes testées sur ses dossiers) et un plan d’action.",
  },
  {
    q: "Coaching IA, Journée IA ou formation : que choisir ?",
    r: `Le Coaching IA porte sur une seule personne et son poste. La Journée IA (${PRIX_JOURNEE_HT}) audite vos tâches le matin, dans vos locaux, puis forme jusqu’à ${PERSONNES_JOURNEE} personnes l’après-midi. La formation fait monter un groupe en compétence sur un thème du catalogue. Un échange gratuit aide à choisir.`,
    liens: [
      { texte: "La Journée IA", href: "/fr/journee-ia" },
      { texte: "La formation", href: "/fr/formations" },
    ],
  },
  {
    q: "Où se déroule le Coaching IA ?",
    r: "Le Coaching IA a lieu chez vous, partout en France, ou à distance, ou un mélange des deux, selon votre préférence. Le lieu, les dates et le rythme sont précisés au devis. Pour ancrer les usages dans la durée, un Coaching IA régulier est possible : lui aussi se prépare avec vous et se chiffre sur devis.",
  },
  {
    q: "Combien coûte le Coaching IA ?",
    r: `Le Coaching IA est sur devis : le montant dépend du profil, du format et du lieu. Le seul prix public d’Axion-IA.com est celui de la Journée IA, ${PRIX_JOURNEE_HT}. Pour un coaching, un premier échange gratuit, en visio ou par téléphone et sans engagement, permet de cadrer votre besoin avant tout devis.`,
  },
  {
    q: "Peut-on compter sur un résultat chiffré ?",
    r: "Le Coaching IA est une prestation de conseil : nous nous engageons sur le travail et sur le livrable écrit, pas sur un résultat. Les gains dépendent de vos dossiers et de ce que vous appliquez ensuite. La règle de remboursement d’Axion-IA.com concerne la Journée IA, pas le coaching.",
  },
];

/** Au téléphone, trois questions d’emblée ; les autres sont dans « Plus de questions » (toutes dans le HTML). */
export const FAQ_VISIBLES_D_EMBLEE = 3;
export const FAQ_TITRE = { avant: "Questions sur le Coaching ", accent: "IA" } as const;

export const APPEL_FINAL = {
  titre: { avant: "Quelle tâche allégeons-nous en ", accent: "premier", apres: " ?" },
  ecrire: { href: "/fr/contact", libelle: "Nous écrire" },
  taches: ["Factures", "Planning", "Veille"],
} as const;
