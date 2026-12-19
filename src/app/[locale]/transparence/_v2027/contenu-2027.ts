/**
 * Transparence IA, version 2027 : TOUT le texte du nouveau corps, en un seul endroit.
 *
 * Source : maquette `33-methodo-transparence/maquette-transparence.html` + `FICHE-SEO.md` + `INVENTAIRE.md` (dépôt des plans).
 * Ce fichier ne lit PAS l'ancien `../page.tsx`. Les phrases sur les données personnelles et l'IA viennent de
 * `textesPagesIa("fr")` (`visio-annonce-textes.ts`), comme l'ancienne page : elles basculent avec l'annonce de
 * l'enregistrement des rendez-vous, sans que cette page ait à être retouchée.
 *
 * Retirés de l'ancienne page (INVENTAIRE § 3) : noms de modèles et d'éditeurs, « 9 générateurs », « SSOT », « ADR 0024 »,
 * « system prompt », liste des mots interdits internes, articles 26, 52 et 53 du règlement (non vérifiés), « conforme à
 * l'article 50 » (jamais « conforme à l'AI Act »), signature répétée du fondateur (une seule mention, sur la charte).
 * ⚠️ À FAIRE RELIRE PAR LE JURISTE avant la bascule : la référence à l'article 50 du règlement européen sur l'IA.
 * ⚠️ DÉLAI DE CORRECTION : volontairement ABSENT (48 h ouvrées sur la page Corrections, 5 jours dans l'ancienne FAQ ;
 * question 1 à Williams, sans réponse). La FAQ renvoie vers Corrections.
 * ⚠️ « L'origine IA est lisible par les machines dans les données structurées » (maquette) : NON REPRIS, aucune trace
 * vérifiée dans le code des pages éditoriales.
 */
import { textesPagesIa } from "@/content/visio-annonce-textes";
import type { QuestionFaq } from "@/components/pages-2027/socle/Faq";

export const CLE_PAGE = "transparence" as const;
export const CHEMIN = "/transparence";
export const DATE_MAJ_ISO = "2026-12-16";
export const DATE_MAJ_LISIBLE = "16 décembre 2026";

// ── Métadonnées (FICHE-SEO) ─────────────────────────────────────────────────────────────────────────────────────────

export const TITRE_META = "Transparence IA : où nous utilisons l’IA · Axion-IA.com";
export const DESCRIPTION_META =
  "Les contenus d’Axion-IA.com sont rédigés avec l’aide de l’IA, contrôlés avant publication, revérifiés ensuite. Article 50, vos données, vos droits.";

// ── Héros ───────────────────────────────────────────────────────────────────────────────────────────────────────────

export const FIL = [
  { nom: "Accueil", href: "/" },
  { nom: "Transparence IA", href: CHEMIN },
] as const;

export const PUCE = "Article 50 · règlement européen sur l’IA";

export const H1 = {
  avant: "Transparence IA : où nous utilisons ",
  accent: "l’IA",
} as const;

/** Phrase citable (GEO) : 40 mots au plus. */
export const EN_BREF =
  "Les contenus éditoriaux d’Axion-IA.com sont rédigés avec l’aide de l’IA générative, contrôlés automatiquement avant publication, puis revérifiés ; une personne relit quand un contrôle bloque. Vous gardez tous vos droits sur vos données.";

/** Barre commune aux trois pages de confiance (la page courante n'est pas un lien actif). */
export const TRIO = [
  { nom: "Charte éditoriale", href: "/fr/charte-editoriale", courant: false },
  { nom: "Transparence IA", href: "/fr/transparence", courant: true },
  { nom: "Corrections", href: "/fr/corrections", courant: false },
] as const;

export const ETIQUETTE = {
  titre: "Étiquette de transparence",
  sous: "Contenus éditoriaux du site",
  lignes: [
    { texte: "Rédigés avec l’aide de l’IA", precision: "Articles, fiches villes, FAQ, guides." },
    { texte: "Contrôles automatiques avant publication", precision: null },
    { texte: "Chiffres revérifiés après la mise en ligne", precision: null },
    { texte: "Relecture humaine", precision: "Quand un contrôle bloque, et sur signalement." },
  ],
} as const;

// ── Qui fait quoi ───────────────────────────────────────────────────────────────────────────────────────────────────

export const QUI = {
  ia: {
    titre: "L’IA",
    lignes: [
      "Rédige les contenus éditoriaux : articles, fiches villes, FAQ, guides.",
      "Revérifie les chiffres après la mise en ligne.",
    ],
  },
  equipe: {
    titre: "L’équipe",
    lignes: [
      "Fixe la voix et les règles du site.",
      "Signe les articles (voir la charte).",
      "Relit quand un contrôle bloque un contenu, et sur signalement.",
      "Répond à vos messages, sans filtre d’IA.",
    ],
  },
  note: "La relecture humaine n’est pas systématique sur l’ensemble de la production. Nous le disons clairement.",
} as const;

// ── Vos données et vos droits ───────────────────────────────────────────────────────────────────────────────────────

export const DONNEES = {
  /** Phrase tenue par `textesPagesIa` : elle suit l'annonce de l'enregistrement des rendez-vous. */
  sous: textesPagesIa("fr").trDroitsIa,
  droits: ["Accès", "Rectification", "Effacement", "Opposition", "Portabilité", "Limitation"],
  bouton: { href: "/fr/mes-donnees", libelle: "Exercer mes droits" },
  liens: [
    { href: "/fr/politique-confidentialite", libelle: "Politique de confidentialité" },
    { href: "/fr/sous-processeurs", libelle: "Nos prestataires d’IA" },
  ],
} as const;

// ── Ce que nous ne faisons pas ──────────────────────────────────────────────────────────────────────────────────────

export const NE_FAISONS_PAS = [
  "Aucune décision automatisée qui vous concerne.",
  "Aucun contenu d’IA présenté comme écrit à la main.",
  "Aucune donnée de visiteur dans les consignes qui écrivent nos contenus.",
] as const;

// ── Questions (texte visible = FAQPage) ─────────────────────────────────────────────────────────────────────────────

export const FAQ: ReadonlyArray<QuestionFaq> = [
  {
    q: "Mes données vont-elles dans un modèle d’IA ?",
    r: `${textesPagesIa("fr").trFaqLlm} Vous pouvez vous opposer à tout traitement de vos données par un modèle d’IA en écrivant à contact@axion-ia.com ou depuis la page Mes données.`,
  },
  {
    q: "Êtes-vous concernés par le règlement européen sur l’IA ?",
    r: "Oui, au titre de l’article 50 (transparence) : nous indiquons ce qui est écrit avec l’aide de l’IA. Nous utilisons l’IA générative pour produire des contenus, pas pour prendre des décisions qui touchent vos droits.",
  },
  {
    q: "Comment exercer mes droits sur mes données ?",
    r: "Depuis la page Mes données ou en écrivant à contact@axion-ia.com. Vous avez les droits d’accès, de rectification, d’effacement, d’opposition, de portabilité et de limitation. L’autorité compétente est la CNIL.",
  },
  {
    q: "Les contenus écrits avec l’IA sont-ils relus par un humain ?",
    r: "Pas systématiquement. Chaque contenu passe des contrôles automatiques avant publication, et les chiffres sont revérifiés après la mise en ligne. Une personne relit quand un contrôle bloque un contenu, et sur signalement. Pour signaler une erreur, voir la page Corrections.",
  },
  {
    q: "Qui répond quand je vous écris ?",
    r: "L’équipe Axion-IA.com répond directement, sans filtre d’IA : un message écrit à contact@axion-ia.com ou depuis la page de contact est lu et traité par une personne de l’équipe.",
  },
];

// ── Dernier écran ───────────────────────────────────────────────────────────────────────────────────────────────────

export const FIN = {
  titre: { avant: "Une question sur notre usage de ", accent: "l’IA", apres: " ?" },
  appui: "L’équipe Axion-IA.com répond directement, sans filtre d’IA.",
  contact: { href: "/fr/contact", libelle: "Nous écrire" },
  charte: { href: "/fr/charte-editoriale", libelle: "Lire la charte éditoriale" },
} as const;
