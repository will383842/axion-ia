/**
 * Dépôt — vérification des faits d'un job déposé (option `--verifier`).
 *
 * Lance la MÊME vérification que la génération (`decisionFactCheckClaude` : Claude avec recherche
 * web, réservation de coût sous les plafonds jour/mois, réserve Qualiopi, suspension, type
 * autorisé) sur le texte d'un job déjà déposé, et enregistre le verdict AU MÊME ENDROIT que pour
 * un job généré, dans `outputJsonRaw` : preuve `factCheckClaudePasse` (seulement si la
 * vérification a abouti sans réserve), `sourcesFactCheck`, `coutFactCheckUsd`, barrière
 * `fact-check-claude` dans `barrieresRelecture` sinon.
 *
 * C'est un APPEL PAYANT : il ne part que sur demande explicite, et jamais si les drapeaux de la
 * plateforme (`CONTENT_GEN_FACTCHECK_CLAUDE`, `CONTENT_GEN_BLOG_CLAUDE`, type autorisé) sont
 * éteints : ce module n'allume rien. Aucune garde n'est contournée : la réservation de coût est
 * celle de la génération, et un refus de plafond devient une barrière « non vérifié ».
 *
 * PUR (ports injectés) : l'accès base est dans `depot-io.ts`.
 */

import { CLE_AFFIRMATIONS_VERIFIEES } from "../fact-check/couverture-faits";
import {
  factCheckClaudeActif,
  factCheckClaudePasse,
  MARQUEUR_FACT_CHECK_CLAUDE,
} from "../fact-check/fact-check-claude-drapeau";
import type { DecisionFactCheckClaude } from "../fact-check/fact-check-claude";
import { cleIdempotencePlan365 } from "../plan-365/plan-365";
import type { SujetPlan365 } from "../plan-365/types";
import { CREATEUR_DEPOT, trouverSujet } from "./depot";

export const CODE_BARRIERE_FACT_CHECK = "fact-check-claude";
/** Une vérification commencée depuis moins de ce délai, sans fin, bloque un second lancement. */
export const DELAI_VERIFICATION_EN_COURS_MS = 30 * 60_000;

export interface JobDepose {
  readonly id: string;
  readonly status: string;
  readonly createdBy: string | null;
  readonly contentType: string;
  readonly sortie: Record<string, unknown> | null;
  /** Un article existe déjà pour ce job : trop tard pour vérifier avant publication. */
  readonly articleExiste: boolean;
}

export interface PortsVerification {
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly maintenant: () => Date;
  readonly chargerJob: (cle: string) => Promise<JobDepose | null>;
  /** Pose le marqueur « en cours » ; `false` si une vérification est déjà en cours. */
  readonly marquerDebut: (jobId: string, debutLe: string, texte?: string) => Promise<boolean>;
  /** Appel payant (injectable : les tests n'appellent jamais le réseau). */
  readonly verifier: (args: {
    readonly jobId: string;
    readonly contentType: string;
    readonly texte: string;
  }) => Promise<DecisionFactCheckClaude>;
  /** `texteVerifie` : le texte réellement vérifié ; si le job a changé depuis, la preuve n'est PAS posée. */
  readonly enregistrer: (
    jobId: string,
    fusion: FusionVerdict,
    texteVerifie?: string,
  ) => Promise<void>;
}

export interface FusionVerdict {
  readonly sortie: Record<string, unknown>;
  readonly coutUsd: number;
  readonly resume: string;
  readonly passe: boolean;
}

export type IssueVerification = "verifie" | "reserve" | "refuse";

export interface RapportVerification {
  readonly issue: IssueVerification;
  readonly id: string;
  readonly cle: string;
  readonly motifs: string[];
  readonly affirmations?: number;
  readonly sources?: number;
  readonly recherches?: number;
  readonly coutUsd?: number;
  readonly barriere?: string | null;
}

const refus = (id: string, cle: string, motifs: string[]): RapportVerification => ({
  issue: "refuse",
  id,
  cle,
  motifs,
});

/** Texte envoyé à la vérification : exactement celui du worker de génération. */
export function texteAVerifier(sortie: Record<string, unknown>): string {
  const faq = Array.isArray(sortie.faq) ? (sortie.faq as Array<{ answer?: unknown }>) : [];
  return [
    sortie.title,
    sortie.directAnswer,
    sortie.bodyHtml,
    ...faq.map((f) => (typeof f?.answer === "string" ? f.answer : "")),
  ]
    .map((x) => (typeof x === "string" ? x : ""))
    .join(". ");
}

/** Fusionne le verdict dans la sortie persistée : mêmes clés que le worker de génération. */
export function fusionnerVerdict(
  sortie: Record<string, unknown>,
  d: DecisionFactCheckClaude,
  maintenant: Date,
): FusionVerdict {
  const sansBarrieres: Record<string, unknown> = { ...sortie };
  delete sansBarrieres[MARQUEUR_FACT_CHECK_CLAUDE];
  delete sansBarrieres[CLE_AFFIRMATIONS_VERIFIEES];
  delete sansBarrieres.verificationDepot;
  delete sansBarrieres.barrieresRelecture;
  const barrieres = (
    Array.isArray(sortie.barrieresRelecture)
      ? (sortie.barrieresRelecture as Array<{
          code?: string;
          libelle?: string;
          detail?: Record<string, unknown>;
        }>)
      : []
  ).filter((b) => b?.code !== CODE_BARRIERE_FACT_CHECK);
  if (d.barriere)
    barrieres.push({
      code: d.barriere.code,
      libelle: d.barriere.libelle,
      // Comme la génération (qui range la barrière entière) : les constats restent consultables.
      ...(d.barriere.detail ? { detail: d.barriere.detail } : {}),
    });
  const passe = d.barriere === null;
  return {
    passe,
    coutUsd: d.coutUsd,
    resume: passe
      ? `${d.affirmations} affirmation(s) vérifiée(s), ${d.sources.length} source(s)`
      : d.barriere!.libelle,
    sortie: {
      ...sansBarrieres,
      ...(barrieres.length > 0 ? { barrieresRelecture: barrieres } : {}),
      sourcesFactCheck: d.sources,
      coutFactCheckUsd: d.coutUsd,
      ...(passe ? { [MARQUEUR_FACT_CHECK_CLAUDE]: true } : {}),
      ...(passe && d.affirmationsCouvertes !== undefined
        ? { [CLE_AFFIRMATIONS_VERIFIEES]: d.affirmationsCouvertes }
        : {}),
      verificationDepot: {
        finLe: maintenant.toISOString(),
        affirmations: d.affirmations,
        recherches: d.recherches,
        coutUsd: d.coutUsd,
        issue: passe ? "verifie" : "reserve",
      },
    },
  };
}

export async function verifierJobDepose(
  ports: PortsVerification,
  plan: ReadonlyArray<SujetPlan365>,
  entree: { readonly id: string },
): Promise<RapportVerification> {
  const sujet = trouverSujet(plan, entree.id);
  if (!sujet) return refus(entree.id, "", [`sujet inconnu du plan 365 : « ${entree.id} »`]);
  const cle = cleIdempotencePlan365(sujet.id);
  const job = await ports.chargerJob(cle);
  if (!job) return refus(sujet.id, cle, [`aucun job déposé pour la clé ${cle}`]);
  if (job.createdBy !== CREATEUR_DEPOT) {
    return refus(sujet.id, cle, [
      `le job ${job.id} n'est pas un dépôt manuel : la vérification des jobs générés est celle de la chaîne`,
    ]);
  }
  if (job.articleExiste || job.status !== "needs_review") {
    return refus(sujet.id, cle, [
      `le job ${job.id} est « ${job.status} »${job.articleExiste ? " et déjà publié" : ""} : la vérification ne se lance que sur un job en attente de relecture`,
    ]);
  }
  if (!job.sortie) return refus(sujet.id, cle, [`le job ${job.id} n'a pas de sortie`]);
  if (!factCheckClaudeActif(job.contentType, ports.env)) {
    return refus(sujet.id, cle, [
      "vérification éteinte sur la plateforme : CONTENT_GEN_FACTCHECK_CLAUDE et CONTENT_GEN_BLOG_CLAUDE doivent valoir « true » et le type blog_from_title figurer dans CONTENT_GEN_CLAUDE_TYPES (rien n'est appelé, rien n'est allumé par ce script)",
    ]);
  }
  if (factCheckClaudePasse(job.sortie)) {
    return refus(sujet.id, cle, [
      "ce job porte déjà la preuve d'une vérification aboutie : pas de second appel payant",
    ]);
  }
  const maintenant = ports.maintenant();
  const enCours = job.sortie.verificationDepot as
    { debutLe?: unknown; finLe?: unknown } | undefined;
  if (enCours && typeof enCours.debutLe === "string" && !enCours.finLe) {
    const age = maintenant.getTime() - Date.parse(enCours.debutLe);
    if (Number.isFinite(age) && age < DELAI_VERIFICATION_EN_COURS_MS) {
      return refus(sujet.id, cle, [
        `une vérification est déjà en cours (commencée le ${enCours.debutLe}) : attendre sa fin`,
      ]);
    }
  }
  const texte = texteAVerifier(job.sortie);
  if (!(await ports.marquerDebut(job.id, maintenant.toISOString(), texte))) {
    return refus(sujet.id, cle, ["une vérification est déjà en cours sur ce job"]);
  }

  let decision: DecisionFactCheckClaude;
  try {
    decision = await ports.verifier({
      jobId: job.id,
      contentType: job.contentType,
      texte,
    });
  } catch (e) {
    // Fail-closed, comme la génération : jamais « vérifié » sur une erreur.
    decision = {
      barriere: {
        code: CODE_BARRIERE_FACT_CHECK,
        libelle: `Fact-check par Claude indisponible : article NON vérifié, relecture humaine requise (${e instanceof Error ? e.message : String(e)})`,
      },
      sources: [],
      affirmations: 0,
      coutUsd: 0,
      recherches: 0,
    };
  }
  const fusion = fusionnerVerdict(job.sortie, decision, ports.maintenant());
  await ports.enregistrer(job.id, fusion, texte);
  return {
    issue: fusion.passe ? "verifie" : "reserve",
    id: sujet.id,
    cle,
    motifs: [],
    affirmations: decision.affirmations,
    sources: decision.sources.length,
    recherches: decision.recherches,
    coutUsd: decision.coutUsd,
    barriere: decision.barriere?.libelle ?? null,
  };
}

export function formaterRapportVerification(r: RapportVerification): string {
  const titre =
    r.issue === "verifie"
      ? "VÉRIFIÉ — preuve enregistrée sur le job"
      : r.issue === "reserve"
        ? "VÉRIFICATION AVEC RÉSERVE — barrière de relecture enregistrée, article non publiable sans humain"
        : "VÉRIFICATION REFUSÉE — aucun appel payant";
  const l = [titre, `sujet ${r.id}${r.cle ? ` · clé ${r.cle}` : ""}`];
  if (r.affirmations !== undefined) {
    l.push(
      `${r.affirmations} affirmation(s) · ${r.sources ?? 0} source(s) · ${r.recherches ?? 0} recherche(s) · ${(r.coutUsd ?? 0).toFixed(4)} USD`,
    );
  }
  if (r.barriere) l.push(`⚠ ${r.barriere}`);
  for (const m of r.motifs) l.push(`✗ ${m}`);
  return l.join("\n");
}
