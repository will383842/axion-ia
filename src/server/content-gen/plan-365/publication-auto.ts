/**
 * Plan 365 — publication automatique : NEUTRALISÉE (décision de Will, 2026-12-05, « OUI A »).
 *
 * Elle avait été décidée le même jour (double condition : vérification des faits ET porte
 * qualité, sans relecture humaine). La décision du soir la retire : AUCUN article ne se publie
 * sans la validation explicite d'une personne. Le drapeau `CONTENT_PLAN_365_PUBLICATION_AUTO`
 * reste lisible (la CI le déclare encore côté worker) mais n'a plus AUCUN effet : même allumé,
 * `verifierConditionsAvantPorte` refuse (`validation_humaine_obligatoire`).
 *
 * Le module reste pur et ses vérifications (faits, porte sans tolérance) restent disponibles :
 * elles décrivent ce qu'une PRÉPARATION de relecture peut contrôler, jamais ce qui dispense d'elle.
 */

import { extractClaims, MAX_CLAIMS_PER_ARTICLE } from "../fact-check/claims-extractor";
import {
  factCheckClaudeActif,
  factCheckClaudePasse,
} from "../fact-check/fact-check-claude-drapeau";
import type { IssuePointFinal } from "../porte-qualite/point-final";
import { relectureExigeeParOrigine } from "../quality/relecture-obligatoire";

export const DRAPEAU_PUBLICATION_AUTO_PLAN_365 = "CONTENT_PLAN_365_PUBLICATION_AUTO";

type Env = Readonly<Record<string, string | undefined>>;

/** Le drapeau est lu, jamais obéi : la publication automatique du plan 365 n'existe plus. */
export function publicationAutoPlan365Allumee(_env: Env): boolean {
  return false;
}

export type RefusPublicationAuto =
  | "validation_humaine_obligatoire"
  | "pas_plan_365"
  | "reglage_eteint"
  | "fact_check_eteint"
  | "fact_check_absent"
  | "fact_check_rien_verifie"
  | "fact_check_tronque"
  | "porte_eteinte"
  | "porte_non_publiable"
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
  // Décision du 2026-12-05 : jamais sans validation humaine, quel que soit le reste.
  if (!relectureExigeeParOrigine(args.inputPayload)) return refuse("pas_plan_365");
  if (!publicationAutoPlan365Allumee(args.env)) return refuse("validation_humaine_obligatoire");
  if (!factCheckClaudeActif(args.contentType, args.env)) return refuse("fact_check_eteint");
  if (!factCheckClaudePasse(args.output)) return refuse("fact_check_absent");
  // Le marqueur dit « aucune réserve », pas « quelque chose a été vérifié » : sans affirmation
  // extraite, rien n'a été vérifié ; au plafond de l'extracteur, la suite du texte ne l'a pas été.
  const nb = extractClaims(texteVerifie(args.output)).length;
  if (nb === 0) return refuse("fact_check_rien_verifie");
  if (nb >= MAX_CLAIMS_PER_ARTICLE) return refuse("fact_check_tronque");
  return OK;
}

/**
 * Temps 2. La porte doit avoir RENDU « publier » en mode réel : drapeau éteint (« inerte »),
 * report, retenue = NON. Et aucun critère toléré : verdict « publiable », aucun motif, aucun
 * critère hors « ok ».
 */
export function verifierPorteSansTolerance(porte: IssuePointFinal): DecisionPublicationAuto {
  if (porte.action === "inerte") return refuse("porte_eteinte");
  if (porte.action !== "publier") return refuse("porte_non_publiable");
  const v = porte.verdict;
  if (v.verdict !== "publiable") return refuse("porte_non_publiable");
  if (v.motifs.length > 0 || v.criteres.some((c) => c.statut !== "ok")) {
    return refuse("porte_critere_tolere");
  }
  return OK;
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
    verifierConditionsAvantPorte(args).autorise && verifierPorteSansTolerance(args.porte).autorise
  );
}
