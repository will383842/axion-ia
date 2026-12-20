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

export const H1 = {
  avant: "Transparence IA : où nous utilisons ",
  accent: "l’IA",
} as const;

/** Phrase citable (GEO) : 40 mots au plus. */
export const EN_BREF =
  "Axion-IA.com rédige les contenus éditoriaux de son site avec l’aide de l’IA générative. Ils sont contrôlés automatiquement avant publication, puis les chiffres sont revérifiés. Cette page s’adresse à tous nos visiteurs.";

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
    { texte: "Rédigés avec l’aide de l’IA", precision: null },
    { texte: "Contrôles automatiques avant publication", precision: null },
    { texte: "Chiffres revérifiés après la mise en ligne", precision: null },
    { texte: "Relecture humaine sur signalement", precision: null },
  ],
} as const;

// ── Qui fait quoi ───────────────────────────────────────────────────────────────────────────────────────────────────

export const QUI = {
  ia: {
    titre: "L’IA",
    lignes: [
      "Prépare les premiers jets : articles, fiches villes, FAQ, guides.",
      "Contrôle chaque contenu automatiquement.",
      "Revérifie les chiffres après publication.",
    ],
  },
  equipe: {
    titre: "L’équipe",
    lignes: [
      "Rédige avec l’aide de l’IA et répond des contenus publiés.",
      "Relit si un contrôle bloque, ou sur signalement.",
      "Répond à vos messages, sans filtre d’IA.",
    ],
  },
} as const;

// ── Vos données et vos droits ───────────────────────────────────────────────────────────────────────────────────────

/** Vrai quand l'annonce de l'enregistrement des rendez-vous est allumée : les phrases de `textesPagesIa` changent alors. */
const ANNONCE = textesPagesIa("fr").trFaqLlm !== textesPagesIa("fr", false).trFaqLlm;

export const DONNEES = {
  /** Phrase de la maquette, sous le bouton. */
  six: "Accès, rectification, effacement, opposition, portabilité, limitation : vous les exercez depuis Mes données.",
  /** Phrase tenue par `textesPagesIa` : affichée seulement une fois l'annonce de l'enregistrement des rendez-vous allumée. */
  annonce: ANNONCE ? textesPagesIa("fr").trDroitsIa : null,
  bouton: { href: "/fr/mes-donnees", libelle: "Exercer mes droits" },
  liens: [
    { href: "/fr/politique-confidentialite", libelle: "Politique de confidentialité" },
    { href: "/fr/sous-processeurs", libelle: "Nos prestataires d’IA" },
  ],
} as const;

// ── Ce que nous ne faisons pas ──────────────────────────────────────────────────────────────────────────────────────

export const NE_FAISONS_PAS = [
  "Les décisions qui vous concernent restent humaines.",
  "Un contenu écrit avec l’IA est présenté comme tel.",
] as const;

// ── Questions (texte visible = FAQPage) ─────────────────────────────────────────────────────────────────────────────

export const FAQ: ReadonlyArray<QuestionFaq> = [
  {
    q: "Mes données vont-elles dans un modèle d’IA ?",
    r: `${
      ANNONCE
        ? textesPagesIa("fr").trFaqLlm
        : "Les consignes envoyées aux modèles ne contiennent aucune donnée personnelle de visiteur, donc vos données n’y entrent pas."
    } Vous pouvez vous opposer à tout traitement de vos données par un modèle d’IA en écrivant à contact@axion-ia.com ou depuis la page Mes données.`,
  },
  {
    q: "Le règlement européen sur l’IA vous concerne-t-il ?",
    r: "Nous pourrions être concernés par l’article 50 du règlement européen sur l’IA, qui peut demander de la transparence. Par précaution, nous indiquons ce qui est écrit avec l’aide de l’IA. Nous utilisons l’IA générative pour produire des contenus, pas pour prendre des décisions qui touchent vos droits.",
  },
  {
    q: "Comment exercer mes droits ?",
    r: "Vous exercez vos droits depuis la page Mes données ou en écrivant à contact@axion-ia.com. Vous avez les droits d’accès, de rectification, d’effacement, d’opposition, de portabilité et de limitation. L’autorité compétente est la CNIL, auprès de laquelle vous pouvez introduire une réclamation.",
  },
  {
    q: "Un humain relit-il les contenus écrits avec l’IA ?",
    r: "Une personne relit un contenu écrit avec l’IA quand un contrôle bloque, et sur signalement ; la relecture humaine n’est pas systématique. Chaque contenu passe des contrôles automatiques avant publication, et les chiffres sont revérifiés après la mise en ligne. Pour signaler une erreur, voir la page Corrections.",
  },
];

// ── Dernier écran ───────────────────────────────────────────────────────────────────────────────────────────────────

export const MICRO_FIN = "Un échange, en visio ou par téléphone, gratuit et sans engagement.";

export const FIN = {
  titre: { avant: "Une question sur notre usage de ", accent: "l’IA", apres: " ?" },
  appui: "L’équipe répond sans filtre d’IA.",
  contact: { href: "/fr/contact", libelle: "Nous écrire" },
} as const;
