/**
 * Méthodologie, version 2027 : TOUT le texte du nouveau corps, en un seul endroit.
 *
 * Source : maquette `33-methodo-transparence/maquette-methodologie.html` + `FICHE-SEO.md` (dépôt des plans).
 * Ce fichier ne lit PAS l'ancien `../page.tsx`. Les faits sont LUS dans le code, jamais retapés :
 *   · délai du rapport     → `DELAI_RAPPORT_JOURS_OUVRES` (`journee-ia-commun.ts`) ;
 *   · règle de remboursement → `SEUIL_REMBOURSEMENT_EUR` (seuil) ; l'article des CGV est cité par son numéro ;
 *   · Bras droit IA        → `BRAS_DROIT_IA.ligne` (rien d'autre : aucune fonction) ;
 *   · premier échange      → `PREMIER_CONTACT` (via `BoutonAppel`), jamais une durée.
 *
 * Retirés de l'ancienne page (INVENTAIRE § 3) : délais chiffrés de mise en place, « audit en 5 jours », « ROI », durée et
 * coût du HowTo, « intervenant senior », renvoi vers les cas concrets (éteints), photos de banque.
 */
import {
  DELAI_RAPPORT_JOURS_OUVRES,
  REGLE_REMBOURSEMENT,
  SEUIL_REMBOURSEMENT_EUR,
} from "@/content/journee-ia-commun";
import { BRAS_DROIT_IA } from "@/content/bras-droit-ia";
import { formatAmount } from "@/content/pricing";
import type { QuestionFaq } from "@/components/pages-2027/socle/Faq";

export const CLE_PAGE = "methodologie" as const;
export const CHEMIN = "/methodologie";
/** `dateModified` = date de conception (FICHE-SEO) ; la vraie date de mise en ligne la remplacera à la bascule. */
export const DATE_MAJ_ISO = "2026-12-16";
export const DATE_MAJ_LISIBLE = "16 décembre 2026";

// ── Métadonnées (FICHE-SEO) ─────────────────────────────────────────────────────────────────────────────────────────

/** Titre ABSOLU : « Axion-IA.com » est déjà dans le titre. */
export const TITRE_META = "Méthodologie IA entreprise : 4 temps · Axion-IA.com";
export const DESCRIPTION_META =
  "Méthodologie IA entreprise d’Axion-IA.com en 4 temps : la Journée IA chez vous, un rapport chiffré, la mise en place, des gains que vous pouvez recompter.";

// ── Héros ───────────────────────────────────────────────────────────────────────────────────────────────────────────

export const FIL = [
  { nom: "Accueil", href: "/" },
  { nom: "Méthodologie", href: CHEMIN },
] as const;

export const PUBLICS = ["Entreprises", "associations", "collectivités", "administrations"] as const;

export const H1 = {
  avant: "Méthodologie IA en entreprise : de l’audit aux gains ",
  accent: "mesurés",
} as const;

/** Phrase citable (GEO) : 40 mots au plus. */
export const EN_BREF =
  "La méthode d’Axion-IA.com pour toute organisation tient en quatre temps : la Journée IA dans vos locaux, partout en France, puis un rapport chiffré. Suivent la mise en place sur devis et des gains à recompter.";

export const MICRO = "Un échange, en visio ou par téléphone, gratuit et sans engagement.";

export const LIEN_JOURNEE = { href: "/fr/journee-ia", libelle: "Voir la Journée IA" } as const;

// ── Les 4 temps ─────────────────────────────────────────────────────────────────────────────────────────────────────

export const TEMPS = [
  {
    nom: "La Journée IA",
    appui: "Audit le matin, formation l’après-midi, chez vous.",
    detail:
      "Un spécialiste de l’équipe Axion-IA.com vient dans vos locaux, partout en France. Le soir, vous savez déjà où vous gagnez : vos priorités sont classées.",
    livre: "Vos priorités classées",
    lien: null,
  },
  {
    nom: "Le rapport chiffré",
    appui: "Vos gains, tâche par tâche, en heures et en euros.",
    detail: `Sous ${DELAI_RAPPORT_JOURS_OUVRES} jours ouvrés : les gains sur 12 mois, les tâches classées et un plan d’action sur 90 jours.`,
    livre: "Plan sur 90 jours",
    lien: null,
  },
  {
    nom: "La mise en place",
    appui: "L’IA branchée sur vos outils, sur devis.",
    detail:
      "Nous décidons avec vous ce qui vaut la peine d’être mis en place, puis nous le branchons à vos outils. Le délai est précisé au devis.",
    livre: "Un devis écrit",
    lien: { href: "/fr/implementation", libelle: "Voir la mise en place" },
  },
  {
    nom: "Les gains mesurés",
    appui: "Vos gains, que vous recomptez vous-même.",
    detail:
      "Chaque gain est chiffré tâche par tâche : vous pouvez recompter vous-même les heures et les coûts économisés.",
    livre: "Gains recomptables",
    lien: null,
  },
] as const;

// ── Chaque gain se calcule ──────────────────────────────────────────────────────────────────────────────────────────

export const CALCUL = {
  sous: "Tâche par tâche, sur 12 mois.",
  /** Chaîne de la formule : le dernier maillon est le résultat. */
  maillons: ["Une tâche", "Sa fréquence", "Son temps", "Des heures par an", "Des euros par an"],
  titreExemples: "Des tâches de toute l’entreprise : on part de vos dossiers.",
  exemples: [
    "Veille réglementaire",
    "Appels d’offres",
    "Factures fournisseurs",
    "Planning des équipes",
    "Tri des candidatures",
    "Réponses aux e-mails",
  ],
} as const;

// ── Le Bras droit IA : la phrase validée, rien d'autre ──────────────────────────────────────────────────────────────

export const BRAS_DROIT = {
  titre: { avant: "Le Bras droit IA, votre assistant ", accent: "intelligent" },
  phrase: BRAS_DROIT_IA.ligne,
  evolue: "Un outil qui évolue : de nouveaux outils s’y ajoutent au fil du temps.",
} as const;

// ── Notre façon de travailler ───────────────────────────────────────────────────────────────────────────────────────

export const FACON = [
  "Nous partons de vos vraies tâches.",
  "Vous décidez vous-même de chaque étape.",
  "Chaque gain se recompte avec vos chiffres.",
] as const;

/** « 10 000 € » (mise en forme de `formatAmount`) ; la phrase y ajoute « HT ». */
const SEUIL = formatAmount(SEUIL_REMBOURSEMENT_EUR, "fr", { compact: true });

export const REGLE = {
  phrase: `Au moins ${SEUIL}\u00a0HT de gains identifiés par an.`,
  suite: "Sinon, la journée est remboursée intégralement.",
  /** Condition de présence, lue à la source (jamais retapée). */
  presence: REGLE_REMBOURSEMENT.condition,
  cgv: { href: "/fr/conditions-generales#article-47", libelle: "CGV, art. 47.10" },
} as const;

// ── Questions fréquentes (texte visible = FAQPage) ──────────────────────────────────────────────────────────────────

export const FAQ: ReadonlyArray<QuestionFaq> = [
  {
    q: "Par où commencer ?",
    r: "La Journée IA est le point de départ. Un spécialiste de l’équipe Axion-IA.com audite vos tâches et vos documents le matin. L’après-midi, il forme jusqu’à 15 personnes. Le soir, il fait le point avec le dirigeant : vos priorités sont classées.",
  },
  {
    q: "Des données rangées requises ?",
    r: "Non, la méthode ne demande pas de données propres ni rangées : vous les gardez telles quelles. Nous travaillons sur vos documents tels qu’ils sont : PDF scannés, tableurs bricolés, boîtes e-mail. Une tâche inexploitable en l’état devient une conclusion du rapport chiffré, pas un prérequis.",
  },
  {
    q: "S’arrêter après le rapport ?",
    r: "Oui, vous pouvez vous arrêter après le rapport chiffré. Chaque étape se décide séparément : vous choisissez à chaque fois de continuer ou non, sans engagement long terme. La mise en place, par exemple, ne démarre que sur un devis écrit que vous avez accepté, jamais avant.",
  },
  {
    q: "Comment chiffrer les gains ?",
    r: "Chaque gain est calculé tâche par tâche, sur 12 mois : la tâche, la fréquence à laquelle elle revient, le temps qu’elle prend, puis le coût de ce temps. Vous retrouvez ce calcul dans le rapport chiffré et vous pouvez le recompter avec vos propres chiffres.",
  },
];

// ── Dernier écran ───────────────────────────────────────────────────────────────────────────────────────────────────

export const APPEL_FINAL = {
  titre: { avant: "Des gains mesurés ? ", accent: "Parlons-en." },
} as const;
