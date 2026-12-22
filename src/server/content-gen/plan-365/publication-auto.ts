/**
 * Plan 365 — publication AUTOMATIQUE sous double condition (décision du propriétaire, 2026-12-05).
 *
 * Un article du plan 365 (généré par l'API, ou déposé après rédaction hors application) se publie
 * sans relecture humaine SEULEMENT si la vérification des faits ET la porte qualité réussissent
 * toutes les deux. Sinon il attend sa décision (`needs_review`). Cette règle ne vaut QUE pour
 * l'origine `plan365` : pour les autres contenus, elle n'ouvre que l'indexation des articles de blog vérifiés (`quality/double-condition-article.ts`), jamais la publication sans relecture (la case
 * `publicationSansRelectureAutorisee` garde son sens pour eux, et ne libère toujours pas le plan).
 *
 * Réglage dédié `CONTENT_PLAN_365_PUBLICATION_AUTO`, ÉTEINT par défaut, « true » exact.
 * Module PUR : aucune base, aucun Redis. Échec fermé : toute donnée absente ou illisible = NON.
 *
 * Deux temps, une seule définition :
 *  1. `verifierConditionsAvantPorte` : origine, réglage, vérification des faits. Lu à la génération
 *     (pour router vers « approuvé ») ET à la publication (qui rejoue tout).
 *  2. `verifierPorteSansTolerance` : lu UNIQUEMENT à la publication, sur le verdict de la porte
 *     rendu par le point final (mode « réel », bloquant).
 */

import { couvertureFaits } from "../fact-check/couverture-faits";
import {
  factCheckClaudeActif,
  factCheckClaudePasse,
} from "../fact-check/fact-check-claude-drapeau";
import type { IssuePointFinal } from "../porte-qualite/point-final";
import type { VerdictPorte } from "../porte-qualite/types";
import { relectureExigeeParOrigine } from "../quality/relecture-obligatoire";
import { estEssaiPlan2027 } from "./marqueur-essai";

export const DRAPEAU_PUBLICATION_AUTO_PLAN_365 = "CONTENT_PLAN_365_PUBLICATION_AUTO";

type Env = Readonly<Record<string, string | undefined>>;

export function publicationAutoPlan365Allumee(env: Env): boolean {
  return env[DRAPEAU_PUBLICATION_AUTO_PLAN_365] === "true";
}

export type RefusPublicationAuto =
  | "essai_plan_2027"
  | "pas_plan_365"
  | "plan_eteint"
  | "reglage_eteint"
  | "fact_check_eteint"
  | "fact_check_absent"
  | "fact_check_tronque"
  | "porte_eteinte"
  | "porte_non_publiable"
  | "porte_non_evalue"
  | "porte_critere_tolere";

export interface DecisionPublicationAuto {
  readonly autorise: boolean;
  readonly refus: RefusPublicationAuto | null;
}

const refuse = (refus: RefusPublicationAuto): DecisionPublicationAuto => ({
  autorise: false,
  refus,
});
const OK: DecisionPublicationAuto = { autorise: true, refus: null };

/**
 * Éteindre le plan arrête aussi sa publication automatique : l'appelant lit l'état du plan
 * (variable d'environnement ET interrupteur de la console ; lecture en échec = éteint) et le
 * passe ici. Éteint = NON, le contenu retourne en relecture humaine.
 */
export function verifierPlanAllume(planAllume: boolean): DecisionPublicationAuto {
  return planAllume ? OK : refuse("plan_eteint");
}

/** Texte soumis à la vérification des faits par le worker de génération (mêmes champs, même ordre). */
export function texteVerifie(output: unknown): string {
  const o = (typeof output === "object" && output !== null ? output : {}) as Record<
    string,
    unknown
  >;
  const faq = Array.isArray(o.faq) ? o.faq : [];
  return [
    o.title,
    o.directAnswer,
    o.bodyHtml,
    ...faq.map((f) => (f as { answer?: unknown } | null)?.answer),
  ]
    .filter((x): x is string => typeof x === "string")
    .join(". ");
}

/**
 * Temps 1. Vérification des faits : le marqueur n'existe que si elle a abouti SANS réserve
 * (aucune affirmation contredite, aucune non vérifiée, aucune manquante) ; son drapeau doit
 * en plus être allumé pour ce type au moment de la décision (éteint = NON).
 */
export function verifierConditionsAvantPorte(args: {
  readonly inputPayload: unknown;
  readonly contentType: string;
  readonly output: unknown;
  readonly env: Env;
}): DecisionPublicationAuto {
  // L'article de test du plan 2027 reste un brouillon : jamais de publication automatique.
  if (estEssaiPlan2027(args.inputPayload)) return refuse("essai_plan_2027");
  if (!relectureExigeeParOrigine(args.inputPayload)) return refuse("pas_plan_365");
  if (!publicationAutoPlan365Allumee(args.env)) return refuse("reglage_eteint");
  return verifierPreuveDesFaits(args);
}

/**
 * Preuve des faits seule (sans l'origine ni le réglage du plan) : drapeau du fact-check allumé pour ce
 * type, marqueur « aucune réserve » posé par la génération, couverture complète. Partagée par le plan 365
 * et par la publication souple du blog (C44 lot 2) : même preuve, même échec fermé.
 */
export function verifierPreuveDesFaits(args: {
  readonly contentType: string;
  readonly output: unknown;
  readonly env: Env;
}): DecisionPublicationAuto {
  if (!factCheckClaudeActif(args.contentType, args.env)) return refuse("fact_check_eteint");
  if (!factCheckClaudePasse(args.output)) return refuse("fact_check_absent");
  // Le marqueur dit « aucune réserve » : zéro affirmation = rien à vérifier, pas un refus ; au-delà
  // du plafond de l'extracteur, la vérification par lots doit avoir couvert TOUT le texte.
  if (!couvertureFaits(args.output, texteVerifie(args.output)).couvert) {
    return refuse("fact_check_tronque");
  }
  return OK;
}

/**
 * Temps 2. La porte doit avoir RENDU un verdict en mode réel (drapeau éteint = « inerte », report = NON).
 * C44 lot 2 : seul le FOND compte. Un critère de FORME non « ok » (ou une retenue dont tous les motifs
 * sont de la FORME : verdict « a_corriger » ou « bloque » sans motif de fond) n'empêche plus la
 * publication ; un critère de FOND non « ok », un critère de fond non évalué, ou une retenue qui
 * n'est pas un verdict de la porte (preuve des faits manquante, erreur, réglages illisibles) refuse.
 * Les avertissements sont lus par `avertissementsPorte`.
 */
export function verifierPorteSansTolerance(porte: IssuePointFinal): DecisionPublicationAuto {
  if (porte.action === "inerte") return refuse("porte_eteinte");
  const v = verdictLisible(porte);
  if (!v) return refuse("porte_non_publiable");
  // Motif sans identifiant lisible : on ne peut pas dire qu'il est de forme (échec fermé).
  if (v.motifs.some((m) => typeof m.id !== "string")) return refuse("porte_critere_tolere");
  // Un « non évalué » n'est JAMAIS toléré, quel que soit le critère (source indisponible, erreur…).
  if (
    v.motifs.some((m) => m.statut === "non_evalue") ||
    v.criteres.some((c) => c.statut === "non_evalue")
  ) {
    return refuse("porte_non_evalue");
  }
  const ids = avertissementsPorte(porte);
  // Verdict non publiable sans aucun critère en cause : cause inconnue, refus.
  if (v.verdict !== "publiable" && ids.length === 0) return refuse("porte_non_publiable");
  // Liste BLANCHE fermée : tout critère hors de la liste de FORME (dont tout critère « dur » du
  // registre, B14 et B07 compris) est du FOND et refuse.
  if (!ids.every(estCritereDeFormeDeLaPorte)) return refuse("porte_critere_tolere");
  return OK;
}

/**
 * Critères de la porte dont l'échec est de la FORME (avertissement, jamais un blocage). LISTE BLANCHE
 * FERMÉE : un critère absent de cette liste est du FOND par défaut. On n'y ajoute rien sans justifier
 * la ligne : un critère de « classe dure », de matière (B07), de marque ou de fait (B14 auteur et dates,
 * B02, B04, B09, B12) n'y entre jamais.
 */
export const CRITERES_PORTE_DE_FORME: ReadonlySet<string> = new Set([
  "B05", // intention déclarée et libre : cannibalisation, se corrige par la fiche d'intention
  "B06", // unicité sémantique : proximité avec une autre page, jamais un fait faux
  "B08", // réponse directe en tête : mise en page
  "B10", // (non branché) forme
  "B11", // complétude de la page : structure
  "B11a", // un seul H1
  "B11b", // aucun saut de niveau de titre
  "B11c", // réponse directe sous le H1
  "B13", // maillage interne sortant
  "B16", // (non branché) forme
]);

export function estCritereDeFormeDeLaPorte(id: string): boolean {
  return CRITERES_PORTE_DE_FORME.has(id);
}

/**
 * Ancienne règle, gardée pour l'INDEXATION seulement (naissance indexable, `double-condition-article.ts`
 * et `doubleConditionPlan365Verifiee`) : verdict « publiable », aucun motif, aucun critère hors « ok ».
 * C44 lot 2 assouplit la PUBLICATION, pas la décision d'indexer : celle-ci reste stricte jusqu'à décision.
 */
export function verifierPorteSansCritereTolere(porte: IssuePointFinal): DecisionPublicationAuto {
  if (porte.action === "inerte") return refuse("porte_eteinte");
  if (porte.action !== "publier") return refuse("porte_non_publiable");
  const v = porte.verdict;
  if (v.verdict !== "publiable") return refuse("porte_non_publiable");
  if (v.motifs.length > 0 || v.criteres.some((c) => c.statut !== "ok")) {
    return refuse("porte_critere_tolere");
  }
  return OK;
}

/** Verdict exploitable : « publier », ou retenue par un verdict de la porte (pas une retenue de preuve). */
function verdictLisible(porte: IssuePointFinal): VerdictPorte | null {
  if (porte.action === "publier") return porte.verdict;
  if (porte.action === "retenir" && porte.verdict && /^porte_(a_corriger|bloque):/.test(porte.code))
    return porte.verdict;
  return null;
}

/** Identifiants des critères de FORME non « ok » : à noter en avertissement quand la publication part. */
export function avertissementsPorte(porte: IssuePointFinal): string[] {
  const v = verdictLisible(porte);
  if (!v) return [];
  return [
    ...new Set([
      ...v.motifs.map((m) => m.id),
      ...v.criteres.filter((c) => c.statut !== "ok").map((c) => c.id),
    ]),
  ];
}

/**
 * Preuve de la double condition, rejouée côté serveur au moment de publier : origine plan 365,
 * réglage, vérification des faits (marqueur de la SORTIE générée, drapeau lu maintenant) ET
 * verdict de la porte rendu à l'instant, sans critère toléré. Seule cette preuve fait naître un
 * article non relu indexable (`tierNaissancePublication`). Aucun champ de l'entrée du job ne
 * porte la preuve : `inputPayload` ne sert qu'à lire l'origine. Échec fermé.
 */
export function doubleConditionPlan365Verifiee(args: {
  readonly inputPayload: unknown;
  readonly contentType: string;
  readonly output: unknown;
  readonly env: Env;
  readonly porte: IssuePointFinal;
}): boolean {
  return (
    verifierConditionsAvantPorte(args).autorise &&
    verifierPorteSansCritereTolere(args.porte).autorise
  );
}
