/**
 * Fiche de connaissances « Journée IA » pour le générateur de contenu.
 *
 * Source unique des faits que les consignes de génération donnent au modèle quand le sujet
 * touche la Journée IA. Le texte est CONSTRUIT à partir de `src/content/journee-ia-commun.ts`
 * (délai, règle unique de remboursement) et de `pricing.ts` (prix) : aucun
 * chiffre n'est écrit ici, donc la fiche suit les constantes.
 *
 * Deux blocs : les FAITS (`construireFicheJourneeIA`) et les INTERDITS (`INTERDITS_JOURNEE_IA`).
 * Les interdits sont énoncés à part : la fiche elle-même n'en contient aucun
 * (`trouveInterdits(fiche)` rend `[]`, verrouillé par le test).
 */

import {
  CONDITION_GARANTIE,
  GARANTIE_PHRASE,
  JETON_PRIX,
  REGLE_REMBOURSEMENT,
  remplacerJetons,
  seuilGarantieEur,
} from "@/content/journee-ia-commun";
import { JOURNEE_IA_TIER, PRIX_JOURNEE_IA_OUTRE_MER_ETRANGER_HT } from "@/content/pricing";
import { motifInterdit, normaliserPourControle } from "@/lib/contenu/interdits-publication";
import { JETON_PRIX_JOURNEE_IA } from "../brand/consigne-prix";

export interface InterditJourneeIA {
  /** Ce que la consigne montre au modèle. */
  readonly libelle: string;
  /** Motif sur texte normalisé (minuscules, sans accents, espaces simples). */
  readonly motif: RegExp;
  /**
   * Motif PARTAGÉ (source unique `interdits-publication.ts`), appliqué au texte normalisé par
   * `normaliserPourControle` : les barrières de code ne sont pas redéfinies ici.
   */
  readonly partage?: RegExp;
}

/** L'ancien seuil (3 fois le prix HT, abandonné le 11/12/2026) : il ne doit plus jamais être écrit. */
const ANCIEN_SEUIL_CHIFFRES = String(3 * (JOURNEE_IA_TIER.priceFlat ?? 0));
const ANCIEN_SEUIL_TEXTE = ANCIEN_SEUIL_CHIFFRES.replace(/\B(?=(\d{3})+$)/g, "\u202f");
const SEUIL_TEXTE = String(seuilGarantieEur()).replace(/\B(?=(\d{3})+$)/g, "\u202f");

/** Ce que le modèle ne doit jamais écrire à propos de la Journée IA. */
export const INTERDITS_JOURNEE_IA: readonly InterditJourneeIA[] = [
  {
    libelle:
      "toute mention du déplacement, de l'hébergement ou des repas (frais, inclus, offert, pris en charge)",
    // Motifs partagés ; le motif local ne garde que « inclut le deplacement » (verbe + nom) et « frais kilométriques ».
    motif: /inclut le deplacement|frais kilometriques/,
    partage: new RegExp(
      `${motifInterdit("frais-deplacement").source}|${motifInterdit("frais-venue").source}`,
    ),
  },
  {
    libelle: "tout prix barré ou prix « avant »",
    // Le motif local garde ce que la source commune ne vise pas : « barre » seul, prix initial,
    // promotionnel, remise chiffrée.
    motif: /\bbarre|prix initial|anciennement|prix promotionnel|remise de \d/,
    partage: motifInterdit("prix-barre"),
  },
  {
    libelle: "tout multiple du prix comme règle de remboursement (« 3 fois », « 5 fois », « x5 »…)",
    motif: /\b[35] ?fois\b|\b(?:trois|cinq) fois\b|\b[35] ?x\b|\bx ?[35]\b|\b[35] ?×|quintuple/,
    partage: motifInterdit("multiple-garantie"),
  },
  {
    // L'ancien seuil (3 × le prix) : abandonné, la règle unique est le seuil fixe de `REGLE_REMBOURSEMENT`.
    libelle: `« ${ANCIEN_SEUIL_TEXTE} € » (ancien seuil de remboursement, abandonné)`,
    motif: new RegExp(
      `(?<!\\d)${ANCIEN_SEUIL_CHIFFRES.replace(/(\d)(?=(\d{3})+$)/g, "$1[ .,]?")}(?!\\d)`,
    ),
  },
  {
    // Décision du 13/12/2026 : le prix outre-mer / étranger vit dans les CGV (art. 47.5), jamais dans un contenu.
    libelle: `tout autre prix que ${remplacerJetons(JETON_PRIX)} pour la Journée IA`,
    motif: new RegExp(
      `(?<!\\d)${String(PRIX_JOURNEE_IA_OUTRE_MER_ETRANGER_HT).replace(/(\d)(?=(\d{3})+$)/g, "$1[ .,]?")}(?!\\d)`,
    ),
  },
  { libelle: "« aucun gain garanti »", motif: /aucun gain (?:n est |est )?(?:jamais )?garanti/ },
  {
    libelle: "des gains garantis ou promis à l'avance",
    motif:
      /(?:gains?|economies|resultats?|roi|retour sur investissement) (?:sont |est )?(?:garantis?|promis|assures?)|garantie? de gains?|garantissons? (?:des |les )?(?:gains|economies|resultats)/,
  },
  {
    libelle: "réservation ou paiement en ligne direct",
    motif:
      /(?:reserv\w*|pay\w*|regl\w*|achet\w*|command\w*) (?:[a-z]+ ){0,4}en ligne|(?:paiement|reservation|achat) en ligne|(?:reserv\w*|pay\w*) directement|carte bancaire/,
  },
  { libelle: "tout acompte", motif: /acompte|arrhes/ },
  {
    libelle: "toute condition d'annulation",
    motif: /annulation|annul(?:er|ez|e|ee|es)\b|retractation|report de la journee/,
  },
];

function normaliser(texte: string): string {
  return texte
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/['’]/g, " ")
    .replace(/[\s  ]+/g, " ");
}

/** Libellés des interdits présents dans un texte (`[]` si aucun). */
export function trouveInterdits(texte: string): string[] {
  const n = normaliser(texte);
  const np = normaliserPourControle(texte);
  return INTERDITS_JOURNEE_IA.filter((i) => i.motif.test(n) || (i.partage?.test(np) ?? false)).map(
    (i) => i.libelle,
  );
}

/** Les faits, construits depuis les constantes. */
export function construireFicheJourneeIA(): string {
  const prix = remplacerJetons(JETON_PRIX);
  return [
    "FICHE JOURNÉE IA — faits à respecter à la lettre :",
    "- Format : une seule journée en présentiel, dans les locaux de l'entreprise, partout en France : le matin, audit de toute l'entreprise, service par service (ce qui la freine, ce qui lui coûte, ce qui peut lui rapporter plus) ; l'après-midi, formation des équipes sur leurs tâches. Jamais un nombre de tâches, de priorités ou d'axes.",
    "- Audience : les TPE, PME, associations, fédérations, collectivités et administrations, de la personne seule à la PME avec direction financière, ressources humaines et informatique, sans prérequis.",
    `- Prix : prix unique, un seul montant jamais comparé à un autre. À écrire par le jeton \`${JETON_PRIX_JOURNEE_IA}\` (résolu au rendu en « ${prix} »), jamais recopié en chiffres.`,
    `- Rapport : remis après la journée (aucun délai annoncé dans les textes publics).`,
    `- Remboursement : ${GARANTIE_PHRASE} Les gains identifiés sont une estimation du rapport, jamais une promesse. Le seuil est un montant fixe (${SEUIL_TEXTE} € HT par an), jamais un multiple du prix.`,
    `- ${CONDITION_GARANTIE} Citer cette condition chaque fois que le remboursement est cité.`,
    "- Pour le paiement, la réservation et les modalités contractuelles : renvoyer au devis écrit et à l'échange avec l'équipe, sans rien détailler.",
  ].join("\n");
}

/**
 * Faits de RÉFÉRENCE pour le juge de fidélité (relecture, pas rédaction) : même source
 * unique que `construireFicheJourneeIA`, sans consigne de rédaction ni jeton. Lève si une
 * donnée est illisible (le contrôle échoue alors fermé : relecture humaine).
 * Zone / acompte : formulés d'après les pages et les CGV (`legal.ts`, art. 47.6 ; le déplacement est un sujet interdit,
 * décision du dirigeant) ; le nom de la ville du siège ne s'écrit jamais.
 */
export function faitsJourneeIAPourRelecture(): string {
  if (JOURNEE_IA_TIER.priceFlat == null) {
    throw new Error("prix de la Journée IA illisible (priceFlat absent)");
  }
  seuilGarantieEur();
  const prix = remplacerJetons(JETON_PRIX);
  if (!/\d/.test(prix)) throw new Error("prix de la Journée IA non affichable");
  if (
    !Number.isInteger(REGLE_REMBOURSEMENT.seuilGainsEur) ||
    REGLE_REMBOURSEMENT.seuilGainsEur <= 0
  ) {
    throw new Error("seuil de remboursement illisible");
  }
  if (
    !GARANTIE_PHRASE.includes(SEUIL_TEXTE.replace("\u202f", " ")) &&
    !GARANTIE_PHRASE.replace(/[\s\u00a0\u202f]/g, "").includes(
      String(REGLE_REMBOURSEMENT.seuilGainsEur),
    )
  ) {
    throw new Error("phrase de remboursement incohérente avec le seuil");
  }
  const texte = [
    "FAITS DU SITE SUR LA JOURNÉE IA (source unique ; ne s'appliquent qu'aux passages de l'article qui parlent de la Journée IA, pas aux autres offres, formations ou au diagnostic en visio) :",
    `- Prix : ${prix}. Prix unique et SEUL prix public : tout autre montant, remise, prix barré ou « à partir de » est une contradiction.`,
    `- Remboursement : ${GARANTIE_PHRASE} Il porte sur les gains IDENTIFIÉS dans le rapport, jamais sur des gains obtenus. Aucun autre seuil, aucun multiple du prix.`,
    `- ${CONDITION_GARANTIE} La présence du décideur est exigée pendant l'audit.`,
    `- Rapport remis après la journée (aucun délai annoncé dans les textes publics).`,
    "- Format : une seule journée en présentiel, dans les locaux de l'entreprise (le matin, audit de toute l'entreprise, service par service ; l'après-midi, formation des équipes). Dire que l'audit couvre tous les services est exact. La Journée IA elle-même n'est jamais à distance.",
    "- Zone : partout en France. Les pages n'annoncent aucune ville d'implantation comme base d'intervention : en annoncer une est une contradiction. Grenoble (le siège) peut être citée, jamais comme seule zone d'action.",
    "- Déplacement : sujet interdit. Un article ne mentionne jamais de frais de déplacement, d'hébergement ou de repas, quels qu'ils soient (gratuits, inclus, compris dans une région, facturés, en sus). Toute mention est une contradiction. Seule formule permise : « dans vos locaux, partout en France ».",
    "- Acompte : les pages renvoient aux CGV. Aucun montant ni taux d'acompte n'est annoncé : en annoncer un est une contradiction. Un article n'a pas à parler d'acompte (sujet du devis) ; s'il le fait, c'est une simple remarque, PAS une contradiction. Selon les CGV (art. 47.6), l'acompte versé par un client professionnel ou une personne morale non professionnelle reste acquis en cas d'annulation par le client, quel que soit le délai ; seule la personne physique non professionnelle est remboursée (inutile de le mentionner). Un article qui promet un remboursement de l'acompte à un client professionnel est une contradiction.",
  ].join("\n");
  if (texte.includes("{{")) throw new Error("jeton non résolu dans les faits de l'offre");
  return texte;
}

/** Le sujet touche-t-il la Journée IA ? (« journée IA », « journées d'audit », « audit IA en une journée »…) */
export function sujetTouchelaJourneeIA(
  ...textes: ReadonlyArray<string | null | undefined>
): boolean {
  const n = normaliser(textes.filter(Boolean).join(" ")).replace(/[^a-z0-9]+/g, " ");
  return /\bjournees? (?:ia|audit|d audit|d ia|de l ia|intelligence artificielle)\b|\baudit ia en une journee\b/.test(
    n,
  );
}

/** Bloc de consigne (faits + interdits) à appendre au system prompt ; `""` hors sujet. */
export function consigneJourneeIA(...sujets: ReadonlyArray<string | null | undefined>): string {
  if (!sujetTouchelaJourneeIA(...sujets)) return "";
  return consigneJourneeIAForcee();
}

/**
 * À savoir (interne, hors fiche) : prix selon le lieu (décision du 13/12/2026, CGV art. 47.5).
 * Aucun autre prix n'est repris dans un contenu (voir `INTERDITS_JOURNEE_IA`).
 */
function savoirInternePrix(): string {
  const prix = remplacerJetons(JETON_PRIX);
  return `À SAVOIR (interne, ne pas recopier) : Prix : ${prix}. N'écris jamais d'autre prix pour la Journée IA ; si la question du lieu ou du prix hors métropole se pose, écris : « le prix applicable figure au devis ».`;
}

/** Même bloc, sans test du sujet : pour les générateurs dont la consigne cite toujours la Journée IA. */
export function consigneJourneeIAForcee(): string {
  const interdits = INTERDITS_JOURNEE_IA.map((i) => `  • ${i.libelle}`).join("\n");
  return `\n\n${construireFicheJourneeIA()}\n${savoirInternePrix()}\nINTERDITS sur la Journée IA — ne jamais écrire :\n${interdits}\n(Conditions d'annulation, acompte et paiement : renvoyer au devis écrit et à l'échange avec l'équipe, sans rien détailler.)`;
}
