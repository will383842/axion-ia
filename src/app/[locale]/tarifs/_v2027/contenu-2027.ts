/**
 * Tarifs, version 2027 : TOUT le texte du nouveau corps, en un seul endroit.
 *
 * Source : maquette `23-tarifs-a-propos/maquette-tarifs.html` + `FICHE-SEO.md` (dépôt des plans).
 * Ce fichier ne lit PAS l'ancien `../page.tsx`. Les faits d'argent sont LUS dans `src/content`, jamais retapés :
 *   · prix de la Journée IA        → `pricing.ts` (`JOURNEE_IA_TIER`, `formatTierPrice`) ;
 *   · « Sur devis »                → `libelleSurDevis()` (les cinq autres prestations : aucun montant, même si
 *                                    l'interrupteur `PRIX_PUBLICS_AFFICHES` était levé : décision R7 du 08/11) ;
 *   · règle de remboursement       → `REGLE_REMBOURSEMENT` et `CONDITION_GARANTIE` ;
 *   · délai du rapport, effectif   → `DELAI_RAPPORT_JOURS_OUVRES`, `EFFECTIF_MAX` ;
 *   · premier échange              → `PREMIER_CONTACT`, jamais une durée.
 *
 * ÉCARTS VOLONTAIRES avec la maquette (garde R7 `tests/e2e/prix-publics.spec.ts`, qui couvre `/fr/tarifs`) :
 *   · aucun montant TTC (« 1 788 € TTC ») ni prix par personne (« moins de 100 € HT par personne ») : la garde
 *     refuse tout montant autre que le prix de la Journée IA et les deux seuils de conditions ;
 *   · la TVA est dite en mots (« la TVA au taux en vigueur s'ajoute sur les factures »), comme l'ancienne page.
 */
import {
  CONDITION_GARANTIE,
  DELAI_RAPPORT_JOURS_OUVRES,
  REGLE_REMBOURSEMENT,
} from "@/content/journee-ia-commun";
import { EFFECTIF_MAX } from "@/content/formations/effectif";
import { PREMIER_CONTACT } from "@/content/offre";
import { JOURNEE_IA_TIER, formatTierPrice, libelleSurDevis } from "@/content/pricing";
import type { QuestionFaq } from "@/components/pages-2027/socle/Faq";

export const CLE_PAGE = "tarifs" as const;
export const CHEMIN = "/tarifs";
export const DATE_MAJ_ISO = "2026-12-16";
export const DATE_MAJ_LISIBLE = "16 décembre 2026";

/** « 1 490 € HT », lu dans `pricing.ts`. */
export const PRIX_HT: string = formatTierPrice(JOURNEE_IA_TIER, "fr");
/** « Sur devis » (cartes sans prix public). */
export const SUR_DEVIS: string = libelleSurDevis("fr");
/** « Un échange, en visio ou par téléphone, gratuit, sans engagement », première lettre en capitale. */
export const PREMIER_ECHANGE = `${PREMIER_CONTACT.charAt(0).toUpperCase()}${PREMIER_CONTACT.slice(1)}.`;

// ── Métadonnées (FICHE-SEO) ─────────────────────────────────────────────────────────────────────────────────────────

/** Partie propre du titre : le gabarit du site ajoute « · Axion-IA.com ». */
export const TITRE_META = "Tarifs IA entreprise : toutes nos prestations";

export const DESCRIPTION_META = `Tarifs IA entreprise d’Axion-IA.com : Journée IA à ${PRIX_HT}, formations, audit, coaching, mise en place de l’IA et sites web IA sur devis écrit.`;

export const OG_IMAGE_ALT = `Tarifs d’Axion-IA.com : la Journée IA à ${PRIX_HT}, cinq autres prestations sur devis écrit.`;

// ── Héros ───────────────────────────────────────────────────────────────────────────────────────────────────────────

export const FIL = [
  { nom: "Accueil", href: "/" },
  { nom: "Tarifs", href: CHEMIN },
] as const;

/** H1 de la maquette (décision de Will, 19/12 : la maquette fait référence). Le titre de la balise `title` ne change pas. */
export const H1 = {
  avant: "Tarifs IA entreprise\u00a0: des prix clairs, ",
  accent: "des gains concrets",
} as const;
export const APPUI = `Six prestations, dont la Journée IA à ${PRIX_HT}.`;
/** Micro-ligne sous le bouton : « … gratuit et sans engagement » (écriture de la maquette). */
export const MICRO_APPEL = PREMIER_ECHANGE.replace(", sans engagement", " et sans engagement");
/** Libellé du « En bref » replié au téléphone. */
export const EN_BREF_TITRE = "En bref";

/** « En bref » citable : 40 mots au plus (N10). */
export const EN_BREF = `Les tarifs d’Axion-IA.com : la Journée IA coûte ${PRIX_HT}, dans vos locaux, partout en France, jusqu’à ${EFFECTIF_MAX} personnes formées. Formations, audit, coaching, mise en place de l’IA et sites web IA : sur devis écrit.`;

// ── Les six prestations, à égalité ──────────────────────────────────────────────────────────────────────────────────

export type IconePrestation =
  "journee" | "formations" | "audit" | "coaching" | "mise-en-place" | "sites-web";

export interface Prestation {
  id: string;
  icone: IconePrestation;
  nom: string;
  /** Adresse SANS préfixe de locale. */
  href: string;
  /** Montant lu de `pricing.ts` pour la Journée IA ; « Sur devis » pour les cinq autres. */
  prix: string;
  /** Mode de prix, sous le prix (vide pour les prestations sur devis). */
  mode: string;
  benefice: string;
  lien: string;
  /** Texte pour la FAQ « quelle prestation choisir ? » et le JSON-LD. */
  description: string;
}

export const PRESTATIONS: ReadonlyArray<Prestation> = [
  {
    id: "journee-ia",
    icone: "journee",
    nom: "La Journée IA",
    href: "/journee-ia",
    prix: PRIX_HT,
    mode: `la journée · jusqu’à ${EFFECTIF_MAX} personnes formées`,
    benefice: "Audit le matin, équipes formées l’après-midi, chez vous.",
    lien: "Voir la Journée IA",
    description: JOURNEE_IA_TIER.descriptionFr,
  },
  {
    id: "formations",
    icone: "formations",
    nom: "Formations IA",
    href: "/formations",
    prix: SUR_DEVIS,
    mode: "",
    benefice: "Vos équipes repartent avec des usages concrets.",
    lien: "Voir les Formations IA",
    description: "Formations IA pour les équipes, sur leurs propres tâches.",
  },
  {
    id: "audit",
    icone: "audit",
    nom: "Audit IA",
    href: "/audit",
    prix: SUR_DEVIS,
    mode: "",
    benefice: "Voyez où l’IA vous fait gagner des heures.",
    lien: "Voir l’Audit IA",
    description: "Audit IA sur mesure : savoir où l’IA rapporte avant d’acheter un outil.",
  },
  {
    id: "coaching",
    icone: "coaching",
    nom: "Coaching IA",
    href: "/un-a-un",
    prix: SUR_DEVIS,
    mode: "",
    benefice: "Un expert, en tête-à-tête, sur vos vraies tâches.",
    lien: "Voir le Coaching IA",
    description: "Coaching IA individuel, sur vos propres tâches.",
  },
  {
    id: "mise-en-place",
    icone: "mise-en-place",
    nom: "Mise en place de l’IA",
    href: "/implementation",
    prix: SUR_DEVIS,
    mode: "",
    benefice: "L’IA branchée sur vos outils, vos tâches automatisées.",
    lien: "Voir la Mise en place de l’IA",
    description: "Mise en place de l’IA : automatisations et intégrations sur vos outils.",
  },
  {
    id: "sites-web",
    icone: "sites-web",
    nom: "Sites web IA",
    href: "/sites-web-augmentes",
    prix: SUR_DEVIS,
    mode: "",
    benefice: "Un site qui répond à vos visiteurs, même le soir.",
    lien: "Voir les Sites web IA",
    description: "Sites web augmentés par l’IA.",
  },
];

export const TITRE_PRESTATIONS = {
  avant: "Toutes nos prestations, ",
  accent: "en un coup d’œil",
} as const;
export const NOTE_HT = `Prix hors taxes. Les devis sont écrits, après ${PREMIER_CONTACT.replace(", sans engagement", " et sans engagement")}.`;
export const LIEN_CGV = { texte: "CGV, article 47.10", href: "/conditions-generales" } as const;

// ── Du premier échange au devis ─────────────────────────────────────────────────────────────────────────────────────

export const TITRE_ETAPES = { avant: "Du premier échange ", accent: "à la mise en route" } as const;
export const ETAPES: ReadonlyArray<string> = ["Un échange", "Un devis écrit", "Votre signature"];

// ── FAQ : huit questions, texte visible = FAQPage ───────────────────────────────────────────────────────────────────

export const FAQ_TITRE = { avant: "Vos questions sur les ", accent: "tarifs" } as const;
/** Signature de la FAQ (maquette) : l’auteur, puis la date. La date reste celle du JSON-LD (`DATE_MAJ_ISO`). */
export const SIGNATURE_FAQ = {
  auteur: "Williams Jullin",
  lien: "/equipe/williams",
  fonction: "fondateur d’Axion-IA.com",
} as const;

export const FAQ: ReadonlyArray<QuestionFaq> = [
  {
    q: "Quelles prestations propose Axion-IA.com, et à quel prix ?",
    r: `Axion-IA.com propose la Journée IA, les formations IA, l’audit IA, le coaching IA, la mise en place de l’IA et les sites web IA. Un seul prix est affiché : la Journée IA, ${PRIX_HT}. Les cinq autres prestations se font sur devis écrit, établi hors taxes après ${PREMIER_CONTACT}.`,
  },
  {
    q: "Quelle prestation choisir ?",
    r: `Pour voir où l’IA vous fait gagner des heures et former vos équipes en une journée : la Journée IA. Pour monter en compétence sur un thème : les formations IA. Pour mesurer où l’IA vous rapporte avant d’acheter un outil : l’audit IA. Pour travailler à deux sur vos vraies tâches : le coaching IA. Pour relier l’IA à vos outils : la mise en place de l’IA. Pour un site qui répond à vos visiteurs, même le soir : les sites web IA. ${PREMIER_ECHANGE}`,
  },
  {
    q: "Combien coûte la Journée IA, et pour combien de personnes ?",
    r: `La Journée IA coûte ${PRIX_HT}, quel que soit le nombre de personnes présentes, jusqu’à ${EFFECTIF_MAX} : le prix est forfaitaire. Elle comprend l’audit, la formation, une attestation par personne formée et un rapport chiffré sous ${DELAI_RAPPORT_JOURS_OUVRES} jours ouvrés. Rien ne se paie en ligne : vous recevez un devis écrit.`,
  },
  {
    q: "Pourquoi les autres prestations sont-elles sur devis ?",
    r: `Les tarifs d’Axion-IA.com hors Journée IA sont sur devis parce que deux entreprises n’ont jamais le même besoin : taille de l’équipe, outils en place, objectifs. Nous chiffrons donc après un échange, plutôt que d’afficher une grille qui ne vous correspondrait pas. ${PREMIER_ECHANGE}`,
  },
  {
    q: "Comment obtenir un devis ?",
    r: `Pour obtenir un devis Axion-IA.com, réservez un appel : vous exposez votre besoin, puis vous recevez un devis écrit, établi hors taxes. Il décrit ce que nous faisons, le prix et les conditions de règlement. Vous pouvez aussi nous écrire par la page contact. Chaque demande est lue et traitée par un membre de l’équipe, jamais par un robot.`,
  },
  {
    q: "Les prix sont-ils hors taxes ?",
    r: `Oui. Les prix d’Axion-IA.com sont hors taxes : la TVA au taux en vigueur s’ajoute sur les factures. La Journée IA est à ${PRIX_HT}, et les devis des autres prestations sont eux aussi établis hors taxes, avec la TVA indiquée à part.`,
  },
  {
    q: "Comment se règle une prestation ?",
    r: "Chaque prestation se règle sur devis écrit, par virement. Rien n’est à payer en ligne. Les conditions de règlement figurent au devis, que vous recevez avant toute signature : vous savez donc ce que vous réglez, et à quelle échéance, avant de vous engager.",
  },
  {
    q: "Que se passe-t-il si la Journée IA ne rapporte pas assez ?",
    r: `${REGLE_REMBOURSEMENT.phrase} ${CONDITION_GARANTIE}`,
  },
];

// ── Appel final ─────────────────────────────────────────────────────────────────────────────────────────────────────

export const APPEL_FINAL = {
  /** Maquette 23 (bandeau de nuit) : le gain d'abord, l'appel ensuite. */
  titre: { avant: "Des heures rendues chaque semaine\u00a0? ", accent: "Parlons-en." },
  ecrire: { libelle: "Nous écrire", href: "/contact" },
} as const;
