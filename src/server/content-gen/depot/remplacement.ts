/**
 * Remplacement du texte d'un job DÉJÀ déposé (dépôt manuel plan365, `needs_review`, fiche de
 * relecture en attente) par une version corrigée.
 *
 * Mêmes contrôles GRATUITS que le dépôt sur le nouveau texte (`preparerDepot` : interdits de
 * publication, format, liens, slug, doublons, barrières, porte). Aucune publication, aucun
 * changement de statut, même clé d'idempotence (jamais un second job). Essai à blanc tant que
 * `ecrire` n'est pas vrai ; idempotente (même texte = rien d'écrit).
 *
 * La preuve de vérification des faits (marqueur ET résultat) est INVALIDÉE : elle portait sur
 * l'ancien texte. L'ancien texte est gardé dans `textesRemplaces`. Les apports B07 sont réécrits et
 * l'intention B05 redéclarée, comme `reparer.ts`. PUR (ports injectés) ; base dans `depot-io.ts`.
 */

import { MARQUEUR_FACT_CHECK_CLAUDE } from "../fact-check/fact-check-claude-drapeau";
import { CLE_AFFIRMATIONS_VERIFIEES } from "../fact-check/couverture-faits";
import { cleIdempotencePlan365 } from "../plan-365/plan-365";
import type { SujetPlan365 } from "../plan-365/types";
import type { LigneVerdictEcrite } from "../porte-qualite/observation";
import {
  CREATEUR_DEPOT,
  preparerDepot,
  trouverSujet,
  type DonneesCreationDepot,
  type PortsControles,
  type RapportDepot,
} from "./depot";
import { DELAI_VERIFICATION_EN_COURS_MS, type JobDepose } from "./verification";

/** Champs du texte (et de ce qui en dépend) : comparés pour l'idempotence, gardés dans l'historique. */
const CHAMPS_TEXTE = [
  "title",
  "metaTitle",
  "metaDescription",
  "slug",
  "directAnswer",
  "bodyHtml",
  "bodyText",
  "faq",
  "tags",
  "keyTakeaway",
  "expertQuote",
  "apportsMarques",
] as const;

/** Preuve et résultat de la vérification des faits : tout ce qui vaut pour l'ANCIEN texte. */
const CLES_VERIFICATION = [
  MARQUEUR_FACT_CHECK_CLAUDE,
  CLE_AFFIRMATIONS_VERIFIEES,
  "sourcesFactCheck",
  "coutFactCheckUsd",
  "verificationDepot",
] as const;

const CODE_BARRIERE_FACT_CHECK = "fact-check-claude";
const CLES_COUVERTURE = [
  "heroImageAssetId",
  "heroImageFilePath",
  "heroImageAlt",
  "heroImageSource",
  "heroImagePhotographerName",
  "heroImagePhotographerUrl",
] as const;

export interface DonneesRemplacement {
  /** Sortie après remplacement, calculée sur la sortie RELUE dans la transaction d'écriture. */
  readonly fusionner: (fraiche: Record<string, unknown>) => Record<string, unknown>;
  readonly scores: DonneesCreationDepot["scores"];
  readonly verdictPorte: LigneVerdictEcrite | null;
  /** Note posée sur la fiche de relecture en attente. */
  readonly note: string;
}

export interface PortsRemplacement extends PortsControles {
  readonly chargerJob: (cle: string) => Promise<JobDepose | null>;
  /** Une fiche `ReviewQueue` en attente existe pour ce job. */
  readonly ficheEnAttente: (jobId: string) => Promise<boolean>;
  /**
   * Écrit, en UNE transaction qui relit l'état (statut, article, fiche, vérification en cours) :
   * `etat_change` si l'un d'eux a bougé depuis le contrôle (rien d'écrit).
   */
  readonly appliquer: (jobId: string, d: DonneesRemplacement) => Promise<"ecrit" | "etat_change">;
  /** B05 : déclare (ou simule si `ecrire` est faux) l'intention du job. Rend une phrase. */
  readonly declarer: (jobId: string, motCle: string, ecrire: boolean) => Promise<string>;
}

export type IssueRemplacement = "remplace" | "essai" | "deja_a_jour" | "refuse";

export interface RapportRemplacement {
  readonly issue: IssueRemplacement;
  readonly id: string;
  readonly cle: string;
  readonly motifs: string[];
  readonly barrieres: string[];
  readonly avertissements: string[];
  /** Une preuve ou un résultat de vérification des faits existait (et est invalidé à l'écriture). */
  readonly preuveInvalidee: boolean;
  readonly intention: string | null;
  readonly resume?: NonNullable<RapportDepot["resume"]>;
}

const refus = (id: string, cle: string, motifs: string[], avertissements: string[] = []) =>
  ({
    issue: "refuse",
    id,
    cle,
    motifs,
    barrieres: [],
    avertissements,
    preuveInvalidee: false,
    intention: null,
  }) satisfies RapportRemplacement;

/** Forme canonique : clés triées récursivement (JSONB de Postgres réordonne les clés des objets). */
function canonique(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(canonique);
  if (v && typeof v === "object") {
    return Object.fromEntries(
      Object.entries(v as Record<string, unknown>)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([k, x]) => [k, canonique(x)]),
    );
  }
  return v ?? null;
}
const egal = (a: unknown, b: unknown): boolean =>
  JSON.stringify(canonique(a)) === JSON.stringify(canonique(b));

export function aUnePreuveDeVerification(sortie: Record<string, unknown>): boolean {
  return (
    CLES_VERIFICATION.some((k) => sortie[k] !== undefined) ||
    (Array.isArray(sortie["barrieresRelecture"]) &&
      (sortie["barrieresRelecture"] as Array<{ code?: unknown }>).some(
        (b) => b?.code === CODE_BARRIERE_FACT_CHECK,
      ))
  );
}

/** Vrai si une vérification des faits est en cours (marqueur sans fin, moins de 30 minutes). */
export function verificationEnCours(sortie: Record<string, unknown>, maintenant: Date): boolean {
  const v = sortie["verificationDepot"] as { debutLe?: unknown; finLe?: unknown } | undefined;
  if (!v || typeof v.debutLe !== "string" || v.finLe) return false;
  const age = maintenant.getTime() - Date.parse(v.debutLe);
  return Number.isFinite(age) && age < DELAI_VERIFICATION_EN_COURS_MS;
}

/**
 * Sortie après remplacement : l'ancienne sortie, sans la vérification des faits, avec le texte et
 * ses dérivés de la nouvelle ; la couverture, la provenance et la chaîne d'origine sont gardées ;
 * l'ancien texte est ajouté à `textesRemplaces`.
 */
export function fusionnerRemplacement(
  ancienne: Record<string, unknown>,
  nouvelle: Record<string, unknown>,
  maintenant: string,
): { sortie: Record<string, unknown> } {
  const fusion: Record<string, unknown> = { ...ancienne };
  for (const k of CLES_VERIFICATION) delete fusion[k];
  delete fusion["barrieresRelecture"];
  const historique = Array.isArray(ancienne["textesRemplaces"]) ? ancienne["textesRemplaces"] : [];
  const avant: Record<string, unknown> = { remplaceLe: maintenant };
  for (const k of CHAMPS_TEXTE) if (ancienne[k] !== undefined) avant[k] = ancienne[k];
  for (const k of CLES_VERIFICATION) if (ancienne[k] !== undefined) avant[k] = ancienne[k];

  const { depotManuel: nouveauDepot, ...reste } = nouvelle;
  for (const k of CLES_COUVERTURE) if (k in ancienne) delete (reste as Record<string, unknown>)[k];
  Object.assign(fusion, reste);

  const ancienDepot =
    ancienne["depotManuel"] && typeof ancienne["depotManuel"] === "object"
      ? (ancienne["depotManuel"] as Record<string, unknown>)
      : {};
  fusion["depotManuel"] = {
    ...ancienDepot,
    // Provenance d'origine gardée (`depotLe`), mais le mot-clé est celui du fichier qui fait foi.
    ...(nouveauDepot && typeof nouveauDepot === "object" && "motCleFichier" in nouveauDepot
      ? { motCleFichier: (nouveauDepot as Record<string, unknown>)["motCleFichier"] }
      : {}),
    remplaceLe: maintenant,
  };
  // La chaîne d'origine (relecture déjà faite) est celle de l'ancien texte : gardée telle quelle.
  if (ancienne["chaine"] !== undefined) fusion["chaine"] = ancienne["chaine"];
  fusion["textesRemplaces"] = [...historique, avant];
  return { sortie: fusion };
}

export async function remplacerTexteDepose(
  ports: PortsRemplacement,
  plan: ReadonlyArray<SujetPlan365>,
  entree: { readonly id: string; readonly markdown: string; readonly ecrire: boolean },
): Promise<RapportRemplacement> {
  const sujet = trouverSujet(plan, entree.id);
  if (!sujet) return refus(entree.id, "", [`sujet inconnu du plan 365 : « ${entree.id} »`]);
  const cle = cleIdempotencePlan365(sujet.id);
  const job = await ports.chargerJob(cle);
  if (!job) return refus(sujet.id, cle, [`aucun job déposé pour la clé ${cle} : rien à remplacer`]);
  if (job.createdBy !== CREATEUR_DEPOT) {
    return refus(sujet.id, cle, [`le job ${job.id} n'est pas un dépôt manuel : refus`]);
  }
  if (job.articleExiste || job.status !== "needs_review") {
    return refus(sujet.id, cle, [
      `le job ${job.id} est « ${job.status} »${job.articleExiste ? " et déjà publié" : ""} : le texte ne se remplace que sur un job en attente de relecture`,
    ]);
  }
  if (!(await ports.ficheEnAttente(job.id))) {
    return refus(sujet.id, cle, [
      `le job ${job.id} n'a plus de fiche de relecture en attente : refus`,
    ]);
  }
  if (!job.sortie) return refus(sujet.id, cle, [`le job ${job.id} n'a pas de sortie lisible`]);
  if (verificationEnCours(job.sortie, ports.maintenant())) {
    return refus(sujet.id, cle, [
      "une vérification des faits est en cours sur ce job : attendre sa fin avant de remplacer le texte",
    ]);
  }
  if (entree.markdown.trim() === "") {
    return refus(sujet.id, cle, ["aucun texte reçu sur l'entrée standard (< article.md)"]);
  }

  const prep = await preparerDepot(ports, sujet, cle, entree.markdown, job.id);
  if ("issue" in prep) {
    return refus(sujet.id, cle, prep.motifs, prep.avertissements);
  }
  const { base } = prep;
  const avertissements = [...base.avertissements];
  const preuveInvalidee = aUnePreuveDeVerification(job.sortie);
  const memeTexte = CHAMPS_TEXTE.every(
    (k) => k === "bodyText" || egal(job.sortie![k], prep.sortieComplete[k]),
  );
  const motCle =
    typeof job.sortie["primaryKeyword"] === "string" && job.sortie["primaryKeyword"].trim()
      ? job.sortie["primaryKeyword"]
      : sujet.question;
  const rapport = (issue: IssueRemplacement, intention: string | null): RapportRemplacement => ({
    issue,
    id: sujet.id,
    cle,
    motifs: [],
    barrieres: base.barrieres,
    avertissements,
    preuveInvalidee,
    intention,
    resume: base.resume,
  });

  if (memeTexte) return rapport(entree.ecrire ? "deja_a_jour" : "essai", null);

  if (!entree.ecrire) {
    const intention = await ports
      .declarer(job.id, motCle, false)
      .catch(() => "déclaration impossible");
    if (preuveInvalidee) {
      avertissements.push("la preuve de vérification des faits sera invalidée à l'écriture");
    }
    return rapport("essai", intention);
  }

  const maintenant = ports.maintenant().toISOString();
  const r = await ports.appliquer(job.id, {
    fusionner: (fraiche) => fusionnerRemplacement(fraiche, prep.sortieComplete, maintenant).sortie,
    scores: prep.scores,
    verdictPorte: prep.verdictPorte,
    note: `[texte remplacé le ${maintenant}] vérification des faits à relancer : deposer.ts --id ${sujet.id} --verifier`,
  });
  if (r === "etat_change") {
    return refus(
      sujet.id,
      cle,
      [
        "l'état du job a changé pendant le contrôle (publié, relu ou vérification lancée) : rien d'écrit",
      ],
      avertissements,
    );
  }
  const intention = await ports
    .declarer(job.id, motCle, true)
    .catch(() => "déclaration impossible : relancer reparer.ts --id " + sujet.id);
  avertissements.push(
    `vérification des faits à relancer sur le nouveau texte : deposer.ts --id ${sujet.id} --verifier`,
  );
  return rapport("remplace", intention);
}

export function formaterRapportRemplacement(r: RapportRemplacement): string {
  const titre: Record<IssueRemplacement, string> = {
    remplace: "TEXTE REMPLACÉ — ancien texte gardé, vérification des faits à relancer",
    essai: "ESSAI À BLANC — rien n'est écrit (ajouter --ecrire)",
    deja_a_jour: "DÉJÀ À JOUR — ce texte est déjà celui du job (rien d'écrit)",
    refuse: "REFUSÉ — rien n'est écrit",
  };
  const l = [titre[r.issue], `sujet ${r.id}${r.cle ? ` · clé ${r.cle}` : ""}`];
  if (r.resume) {
    const s = r.resume;
    l.push(
      `« ${s.titre} » · /${s.slug} · ${s.mots} mots · qualité ${s.qualite} · SEO ${s.seo} · lisibilité ${s.lisibilite} · porte ${s.verdictPorte ?? "non évaluée"}`,
    );
  }
  for (const m of r.motifs) l.push(`✗ ${m}`);
  for (const b of r.barrieres) l.push(`⚠ barrière de relecture : ${b}`);
  for (const a of r.avertissements) l.push(`· ${a}`);
  if (r.intention) l.push(`· B05 ${r.intention}`);
  return l.join("\n");
}
