/**
 * Corrections, version 2027 : TOUT le texte du nouveau corps, en un seul endroit.
 *
 * Source : maquette `33-methodo-transparence/maquette-corrections.html` + `FICHE-SEO.md` + `A-REPORTER-DANS-LE-CODE.md`
 * (dépôt des plans), reprise mot pour mot. Typographie de la maquette : U+202F avant ? ! ; ; U+00A0 avant : et » et après «.
 * Ce fichier ne lit PAS l'ancien `../page.tsx`.
 * Retiré de l'ancienne page : « 48 heures ouvrées » (aucun délai chiffré, décision de conformité du 17/12) ; l'ancien code
 * garde son texte tant que la clé n'est pas allumée.
 * Changé par rapport à la maquette : `dateModified` du JSON-LD = date de la mention de production (16/12/2026), la maquette
 * portait 2026-12-19 dans le JSON-LD et 16 décembre dans la mention (FICHE-SEO : les deux doivent être égales) ; icônes de
 * cartes (décor) non reprises.
 * ⚠️ L'exemple « Mis à jour le 12 janvier 2027 » et les chiffres 31 % / 34 % sont FICTIFS, écrits comme tels (« Exemple fictif »).
 */
import type { QuestionFaq } from "@/components/pages-2027/socle/Faq";

export const CLE_PAGE = "corrections" as const;
export const CHEMIN = "/corrections";
export const DATE_MAJ_ISO = "2026-12-16";
export const DATE_MAJ_LISIBLE = "16 décembre 2026";

export const ADRESSE_CORRECTIONS = "corrections@axion-ia.com";

/** Message prérempli (3 champs), comme la maquette : l'espace avant « : » y est encodé (%20). */
export const MAILTO_SIGNALER = `mailto:${ADRESSE_CORRECTIONS}?subject=Signalement%20d%E2%80%99erreur&body=Adresse%20de%20la%20page%20%3A%0A%0APhrase%20ou%20chiffre%20en%20cause%20%3A%0A%0ASource%20v%C3%A9rifiable%20%3A%0A`;

// ── Métadonnées (FICHE-SEO) ─────────────────────────────────────────────────────────────────────────────────────────

export const TITRE_META = "Corrections : signaler une erreur · Axion-IA.com";
export const DESCRIPTION_META =
  "Pour signaler une erreur, un chiffre dépassé ou un lien cassé sur Axion-IA.com : nous accusons réception, vérifions les sources et datons la correction.";

// ── Héros ───────────────────────────────────────────────────────────────────────────────────────────────────────────

export const FIL = [
  { nom: "Accueil", href: "/" },
  { nom: "Corrections", href: CHEMIN },
] as const;

export const H1 = { avant: "Corrections : signalez-nous une ", accent: "erreur" } as const;

/** Phrase citable (GEO) : 30 à 45 mots. */
export const EN_BREF =
  "Une erreur, un chiffre dépassé ou un lien cassé sur Axion-IA.com ? Signalez-le par e-mail. Nous accusons réception, vérifions vos sources, corrigeons la page et datons la correction. Cette page s’adresse à tous les lecteurs du site.";

export const LIBELLE_SIGNALER = "Signaler une erreur";

/** Barre commune aux trois pages de confiance (la page courante n'est pas un lien actif). */
export const TRIO = [
  { nom: "Charte éditoriale", href: "/fr/charte-editoriale", courant: false },
  { nom: "Transparence IA", href: "/fr/transparence", courant: false },
  { nom: "Corrections", href: "/fr/corrections", courant: true },
] as const;

export const MODELE = {
  cachet: { haut: "Message", bas: "prérempli" },
  titre: "Modèle de message",
  phrase: "Trois champs : la page, la phrase en cause, votre source.",
  detail: "Le détail",
  champs: [
    { nom: "Adresse de la page", exemple: "axion-ia.com/fr/…" },
    { nom: "Phrase ou chiffre en cause", exemple: "Recopiez-le tel qu’il apparaît." },
    { nom: "Source vérifiable", exemple: "Un lien ou un document." },
  ],
} as const;

// ── Sections ────────────────────────────────────────────────────────────────────────────────────────────────────────

export const PARCOURS = {
  titre: { avant: "Après votre signalement : 4 ", accent: "étapes" },
  etiquette: "Les 4 étapes d’une correction",
  etapes: [
    { titre: "Vous signalez", texte: "Par e-mail." },
    { titre: "Accusé de réception", texte: null },
    { titre: "Nous vérifions", texte: "Avec nos sources et les vôtres." },
    { titre: "Correction datée", texte: "La page porte « Mis à jour le »." },
  ],
} as const;

export const PERIMETRE = {
  titre: { avant: "Ce qui est une ", accent: "correction" },
  oui: {
    titre: "Oui, c’est une correction",
    phrase: "Erreur de fait, chiffre, citation ou lien.",
    cas: [
      "Une erreur factuelle",
      "Un chiffre obsolète",
      "Une citation mal attribuée",
      "Un lien cassé",
    ],
  },
  non: {
    titre: "Autre demande",
    phrase: "Opinion, données ou sujet : d’autres adresses.",
    cas: [
      {
        avant: "Un désaccord d’opinion : ",
        lien: "lire la charte éditoriale",
        href: "/fr/charte-editoriale",
      },
      {
        avant: "Retirer une donnée vous concernant : ",
        lien: "Mes données",
        href: "/fr/mes-donnees",
      },
      { avant: "Proposer un sujet : ", lien: "contact général", href: "/fr/contact" },
    ],
  },
} as const;

export const AFFICHAGE = {
  titre: { avant: "Une correction se ", accent: "voit" },
  points: [
    "Une bande « Mis à jour le » affiche la date sur la page.",
    "L’ancien chiffre reste lisible, barré.",
    "Le chiffre corrigé le suit, surligné.",
  ],
  exemple: {
    etiquette: "Exemple fictif",
    bande: "Mis à jour le 12 janvier 2027.",
    ancien: "31 %",
    nouveau: "34 %",
    suite: " des entreprises utilisent l’IA.",
  },
} as const;

// ── Questions (texte visible = FAQPage) ─────────────────────────────────────────────────────────────────────────────

export const TITRE_FAQ = "Questions sur les corrections";

export const FAQ: ReadonlyArray<QuestionFaq> = [
  {
    q: "Qu’est-ce qu’une correction ?",
    r: "Une correction concerne une erreur factuelle, un chiffre obsolète, une citation mal attribuée ou un lien cassé. Un désaccord d’opinion relève d’un autre sujet : la charte éditoriale ou le contact général. Au contact général, l’équipe lit vos remarques et vous répond.",
  },
  {
    q: "Que mettre dans mon message ?",
    r: "Votre message indique l’adresse de la page, la phrase ou le chiffre en cause, et une source vérifiable (un lien ou un document). Le bouton « Signaler une erreur » ouvre un message déjà préparé avec ces trois champs : il vous reste à les remplir et à l’envoyer.",
  },
  {
    q: "Comment une correction est-elle traitée ?",
    r: `Une correction suit trois temps : nous accusons réception à ${ADRESSE_CORRECTIONS}, vérifions les sources, puis corrigeons la page. Elle porte alors la mention « Mis à jour le » suivie de la date, pour que chacun voie quand la correction a eu lieu. Vous recevez une confirmation écrite dès que votre signalement est pris en compte.`,
  },
  {
    q: "Et si je conteste une opinion ?",
    r: "Un désaccord sur une opinion n’est pas une erreur factuelle, donc il ne déclenche pas de correction. Nous vous invitons à lire la charte éditoriale, qui explique comment nous écrivons. Vous pouvez aussi écrire au contact général : l’équipe lit votre message et vous répond.",
  },
];

// ── Dernier écran ───────────────────────────────────────────────────────────────────────────────────────────────────

export const FIN = {
  titre: { avant: "Vous avez repéré une ", accent: "erreur", apres: " ?" },
  micro: "Avec la page et votre source.",
  contact: { href: "/fr/contact", libelle: "Nous écrire" },
} as const;
