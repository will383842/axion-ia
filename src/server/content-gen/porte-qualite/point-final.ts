/**
 * Porte qualité : POINT FINAL de la publication (Q10, conception § 3 « P3 », § 5, § 11).
 *
 * Appelé par `content-publish-worker.ts` juste avant l'insertion de l'article. Drapeau
 * `CONTENT_PORTE_QUALITE`, ÉTEINT par défaut (« true » exact) : éteint, ce module ne lit
 * rien, n'écrit rien et rend « inerte » : le comportement de publication est strictement
 * celui d'avant. Allumé : la porte rejoue `evaluerPorte` sur la sortie persistée, écrit le
 * verdict en mode « reel », et tout ce qui n'est pas « publiable » est retenu. ÉCHEC FERMÉ :
 * table absente, erreur d'écriture, sortie illisible ou erreur de la porte = rien ne part.
 *
 * B17 (coupe-circuit) n'est PAS un refus : c'est un REPORT (§ 5). Il est évalué avant la
 * porte ; un coupe-circuit actif, ou illisible, reporte sans verdict de refus.
 * Module pur : toutes les E/S sont injectées.
 */

import { couvertureFaits } from "../fact-check/couverture-faits";
import { texteVerifie } from "../plan-365/publication-auto";
import { factCheckClaudePasse } from "../fact-check/fact-check-claude-drapeau";
import { derogationReservesValide, resumeDerogation } from "../fact-check/derogation-reserves";
import { CLE_COUPE_CIRCUIT } from "./coupe-circuit";
import {
  analyserFormeSeule,
  derogationFormeValide,
  resumeDerogationForme,
} from "./derogation-forme";
import {
  contenuDepuisSortie,
  contexteDepuisEnv,
  ligneDepuisVerdict,
  reglagesDepuisConfig,
  reglagesStockesValides,
  type LigneVerdictEcrite,
} from "./observation";
import { evaluerPorte } from "./porte";
import { evaluerB01, evaluerB03 } from "./criteres/doctrine";
import type { ContenuPorte, ContextePorte, Source, VerdictPorte } from "./types";

export const DRAPEAU_POINT_FINAL = "CONTENT_PORTE_QUALITE";
/** Clé `ContentGenConfig` du coupe-circuit, définie dans `coupe-circuit.ts` (Q13). */
export { CLE_COUPE_CIRCUIT };

type Env = Readonly<Record<string, string | undefined>>;

export function pointFinalActif(env: Env): boolean {
  return env[DRAPEAU_POINT_FINAL] === "true";
}

/** B17 : lit l'état brut du coupe-circuit. Illisible = report, jamais blocage (§ 5). */
export function lireCoupeCircuit(brut: unknown): Source<boolean> {
  if (brut === null || brut === undefined) return { etat: "ok", valeur: false };
  if (typeof brut === "object" && !Array.isArray(brut)) {
    const actif = (brut as { actif?: unknown }).actif;
    if (actif === true || actif === false) return { etat: "ok", valeur: actif };
    if (actif === undefined) return { etat: "ok", valeur: false };
  }
  return { etat: "indisponible", raison: "état du coupe-circuit illisible" };
}

export interface EntreeB17 {
  readonly coupeCircuit: Source<boolean>;
  /** Publications du jour, `null` tant que le plafond de sécurité n'est pas branché (Q11). */
  readonly publieAujourdhui: Source<number> | null;
  readonly plafondSecurite: number | null;
}

export interface ResultatB17 {
  readonly statut: "ok" | "reporte";
  readonly raison: string | null;
}

/** B17 : jamais un refus. `reporte` laisse le contenu en attente (pas de réécriture, pas d'abandon). */
export function evaluerB17(e: EntreeB17): ResultatB17 {
  if (e.coupeCircuit.etat !== "ok") {
    return { statut: "reporte", raison: `Coupe-circuit illisible : ${e.coupeCircuit.raison}.` };
  }
  if (e.coupeCircuit.valeur) {
    return {
      statut: "reporte",
      raison: "Coupe-circuit de la porte déclenché : publications en pause.",
    };
  }
  if (e.plafondSecurite !== null) {
    if (e.publieAujourdhui === null || e.publieAujourdhui.etat !== "ok") {
      return { statut: "reporte", raison: "Compte des publications du jour illisible." };
    }
    if (e.publieAujourdhui.valeur >= e.plafondSecurite) {
      return {
        statut: "reporte",
        raison: `Plafond de sécurité du jour atteint (${e.plafondSecurite}) : repris demain.`,
      };
    }
  }
  return { statut: "ok", raison: null };
}

/**
 * Dérogation accordée à un contenu validé par un humain (décision du propriétaire, 2026-12-05).
 * Depuis la tolérance des six contrôles jamais écrits (`non-branches.ts`), plus aucun identifiant
 * absent ne produit de motif : cette voie ne sert plus qu'à un verdict sous le seuil de publication
 * SANS motif. La preuve des faits n'est pas demandée à un contenu validé par un humain ; elle l'est à toute
 * publication SANS humain (garde « porte_faits_non_verifies » dans `appliquerPointFinal`).
 */
export interface DerogationHumaine {
  readonly par: string;
  readonly motif: string;
  /** Critères jamais écrits au registre (`criteresAbsents`) sur lesquels la dérogation porte. */
  readonly criteresTolerees: ReadonlyArray<string>;
}

export type IssuePointFinal =
  | { readonly action: "inerte" }
  | {
      readonly action: "publier";
      readonly verdict: VerdictPorte;
      /** Présent seulement si le verdict n'est PAS « publiable » et qu'un humain a validé. */
      readonly derogation?: DerogationHumaine;
    }
  | { readonly action: "reporter"; readonly raison: string }
  | {
      readonly action: "retenir";
      /** Code court pour `errorMessage` du job. */
      readonly code: string;
      readonly raison: string;
      readonly verdict?: VerdictPorte;
    };

/** Ligne de verdict du point final : celle de l'observation, plus la trace d'une dérogation. */
export type LigneVerdictPointFinal = LigneVerdictEcrite & {
  readonly decidePar?: string;
  readonly motifDerogation?: string;
};

export type ResultatDerogation =
  | { readonly accordee: true; readonly motif: string; readonly criteresTolerees: string[] }
  | { readonly accordee: false; readonly refus: string };

/**
 * Dérogation pour un contenu VALIDÉ PAR UN HUMAIN. Toutes les conditions, sinon refus :
 *  1. la vérification des faits a réussi (preuve `factCheckClaudePasse` dans la sortie), OU un
 *     super_admin a posé le marqueur « publier malgré les réserves » (`derogationReserves`, décision
 *     du 2026-12-06) : seul cas où la preuve manque, et seulement si la vérification a rendu « avec
 *     réserve » (0 contredite). Le marqueur ne simule jamais la preuve ;
 *  2. aucun critère de la porte n'est en « echec » ;
 *  3. les seuls motifs restants sont des critères JAMAIS ÉCRITS (`criteresAbsents`) : un critère
 *     écrit mais non évalué, des réglages illisibles, une table absente… bloquent toujours ;
 *  4. la note reste au-dessus du seuil de blocage.
 * Fonction pure. Ne s'appelle que sur un verdict qui n'est pas « publiable ».
 */
export function evaluerDerogationHumaine(
  verdict: VerdictPorte,
  sortie: unknown,
  validePar?: string | null,
  /** Texte et contexte jugés : permet d'honorer « Publier quand même » (retenue de forme seule). */
  forme?: { readonly contenu: ContenuPorte; readonly contexte: ContextePorte },
): ResultatDerogation {
  const refus = (r: string): ResultatDerogation => ({ accordee: false, refus: r });
  if (verdict.verdict === "publiable") return refus("verdict déjà publiable : pas de dérogation");
  const reserves = factCheckClaudePasse(sortie)
    ? null
    : derogationReservesValide(sortie, validePar);
  if (!factCheckClaudePasse(sortie) && !reserves) {
    return refus("vérification des faits absente ou non réussie");
  }
  const echecs = verdict.criteres.filter((c) => c.statut === "echec").map((c) => c.id);
  // « Publier quand même » : le marqueur est valide (auteur, motif, texte inchangé) ET l'analyse,
  // REJOUÉE ici sur le texte actuel, dit encore « forme seule » avec des critères que la personne a vus.
  let formeOk: ReturnType<typeof derogationFormeValide> = null;
  let criteresForme: ReadonlyArray<string> = [];
  if (echecs.length > 0) {
    const marque = forme ? derogationFormeValide(sortie, validePar) : null;
    const analyse =
      marque && forme ? analyserFormeSeule(verdict, forme.contenu, forme.contexte) : null;
    if (
      !marque ||
      !analyse ||
      !analyse.seule ||
      analyse.criteres.some((c) => !marque.criteres.includes(c))
    ) {
      return refus(`critère(s) en échec : ${echecs.join(", ")}`);
    }
    formeOk = marque;
    criteresForme = analyse.criteres;
  }
  const absents = new Set(verdict.criteresAbsents);
  const ecrits = new Set(verdict.criteres.map((c) => c.id));
  const autres = verdict.motifs.filter(
    (m) =>
      !criteresForme.includes(m.id) &&
      (m.statut !== "non_evalue" || !absents.has(m.id) || ecrits.has(m.id)),
  );
  if (autres.length > 0) {
    return refus(`motif(s) non dérogeables : ${autres.map((m) => m.id).join(", ")}`);
  }
  const seuil = (verdict.seuilsFiges as { seuilBloque?: unknown }).seuilBloque;
  if (typeof seuil !== "number" || !Number.isFinite(seuil) || !Number.isFinite(verdict.note)) {
    return refus("seuil de blocage ou note illisible");
  }
  if (verdict.note < seuil) return refus(`note ${verdict.note} sous le seuil de blocage ${seuil}`);
  const tolerees = verdict.motifs.map((m) => m.id).filter((id) => !criteresForme.includes(id));
  return {
    accordee: true,
    criteresTolerees: [...criteresForme, ...tolerees],
    motif:
      (formeOk
        ? `${resumeDerogationForme(formeOk)}. Faits vérifiés, retenue de forme seule, note ${verdict.note} ≥ ${seuil}`
        : reserves
          ? `${resumeDerogation(reserves)}. Aucun critère en échec, note ${verdict.note} ≥ ${seuil}`
          : `Validé par un humain, faits vérifiés, aucun critère en échec, note ${verdict.note} ≥ ${seuil}`) +
      (tolerees.length > 0
        ? `. Critères jamais écrits au registre : ${tolerees.join(", ")}.`
        : ". Aucun critère manquant ; note sous le seuil de publication seulement."),
  };
}

export interface DepsPointFinal {
  readonly lireConfig: (cle: string) => Promise<unknown>;
  readonly ecrireVerdict: (ligne: LigneVerdictPointFinal) => Promise<unknown>;
  readonly maintenant: () => Date;
  readonly journal: (message: string, detail?: Record<string, unknown>) => void;
  /** L3 : complète le contexte avec les sources réelles. Absent = contexte de base (sources indisponibles). */
  readonly enrichirContexte?:
    | ((
        base: ContextePorte,
        entree: {
          readonly jobId: string;
          readonly contenu: ContenuPorte;
          readonly sortie: unknown;
        },
      ) => Promise<ContextePorte>)
    | undefined;
  /**
   * Plafond de sécurité du jour (Q11), toujours fourni AVEC le compte des publications :
   * un plafond sans compte reporterait tout, sans que rien ne le dise.
   */
  readonly plafond?:
    | {
        readonly plafondSecurite: () => Promise<number | null>;
        readonly compterPublies: () => Promise<number>;
      }
    | undefined;
}

const estTableAbsente = (e: unknown): boolean =>
  typeof e === "object" && e !== null && (e as { code?: unknown }).code === "P2021";

export async function appliquerPointFinal(
  entree: {
    readonly jobId: string;
    readonly contentType: string;
    readonly sortie: unknown;
    /** `ReviewQueue.reviewedBy` d'une approbation HUMAINE ; absent ou vide = publication automatique. */
    readonly validePar?: string | null | undefined;
  },
  deps: DepsPointFinal,
  env: Env,
): Promise<IssuePointFinal> {
  if (!pointFinalActif(env)) return { action: "inerte" };
  try {
    // B17 d'abord : un report ne produit aucun verdict de refus.
    let coupe: Source<boolean>;
    try {
      coupe = lireCoupeCircuit(await deps.lireConfig(CLE_COUPE_CIRCUIT));
    } catch {
      coupe = { etat: "indisponible", raison: "lecture impossible" };
    }
    let plafond: number | null = null;
    let publie: Source<number> | null = null;
    if (deps.plafond) {
      try {
        plafond = await deps.plafond.plafondSecurite();
        if (plafond !== null) {
          publie = { etat: "ok", valeur: await deps.plafond.compterPublies() };
        }
      } catch {
        plafond = plafond ?? 0;
        publie = { etat: "indisponible", raison: "lecture impossible" };
      }
    }
    const b17 = evaluerB17({
      coupeCircuit: coupe,
      publieAujourdhui: publie,
      plafondSecurite: plafond,
    });
    if (b17.statut === "reporte") {
      deps.journal("porte_point_final_report", { jobId: entree.jobId, raison: b17.raison });
      return { action: "reporter", raison: b17.raison ?? "report" };
    }

    const maintenant = deps.maintenant();
    const contenu = contenuDepuisSortie(entree.contentType, entree.sortie, maintenant);
    if (!contenu) {
      return {
        action: "retenir",
        code: "porte_sortie_inexploitable",
        raison: "Sortie du générateur inexploitable.",
      };
    }
    let config: unknown = null;
    // Réglages illisibles (lecture en erreur ou valeur hors schéma) : défauts figés dans la ligne
    // écrite, mais JAMAIS de dérogation humaine : elle serait jugée sur des seuils qui ne sont pas les réglés.
    let reglagesLisibles = true;
    try {
      config = await deps.lireConfig("porte_qualite");
      if (config !== null && config !== undefined && !reglagesStockesValides(config)) {
        reglagesLisibles = false;
      }
    } catch {
      reglagesLisibles = false;
    }
    let contexte = contexteDepuisEnv(reglagesDepuisConfig(config), maintenant, env);
    if (deps.enrichirContexte) {
      // L3 : sources réelles (liens, page propriétaire, voisins, intention). Une source en défaut
      // reste « indisponible » (échec fermé) ; si l'enrichissement lui-même lève, le contexte de base
      // (tout indisponible) est conservé : jamais de valeur par défaut « ok ».
      try {
        contexte = await deps.enrichirContexte(contexte, {
          jobId: entree.jobId,
          contenu,
          sortie: entree.sortie,
        });
      } catch {
        deps.journal("porte_point_final_contexte_reel_erreur", { jobId: entree.jobId });
      }
    }
    const verdict = evaluerPorte(contenu, contexte);
    const validePar = typeof entree.validePar === "string" ? entree.validePar.trim() : "";
    const derogation =
      validePar !== "" && reglagesLisibles && verdict.verdict !== "publiable"
        ? evaluerDerogationHumaine(verdict, entree.sortie, validePar, { contenu, contexte })
        : null;
    const accordee = derogation !== null && derogation.accordee ? derogation : null;
    // Dérogation « malgré les réserves » : consignée au verdict même quand la porte dit « publiable »
    // (la décision humaine sur des faits non vérifiés doit se lire dans le verdict, jamais s'effacer).
    const reservesPosees =
      validePar !== "" && !factCheckClaudePasse(entree.sortie)
        ? derogationReservesValide(entree.sortie, validePar)
        : null;
    const motifConsigne =
      accordee?.motif ?? (reservesPosees ? resumeDerogation(reservesPosees) : null);
    try {
      const ligne = ligneDepuisVerdict(entree.jobId, contenu, verdict, "reel");
      await deps.ecrireVerdict(
        accordee
          ? {
              ...ligne,
              criteres: {
                ...ligne.criteres,
                toleres: verdict.motifs.map((m) => ({ id: m.id, raison: m.raison })),
              },
              decidePar: validePar.slice(0, 255),
              motifDerogation: (motifConsigne ?? accordee.motif).slice(0, 600),
            }
          : reservesPosees && motifConsigne
            ? {
                ...ligne,
                decidePar: validePar.slice(0, 255),
                motifDerogation: motifConsigne.slice(0, 600),
              }
            : ligne,
      );
    } catch (e) {
      // Échec fermé : pas de trace du verdict, pas de publication.
      const absente = estTableAbsente(e);
      deps.journal(absente ? "porte_point_final_table_absente" : "porte_point_final_ecriture", {
        jobId: entree.jobId,
      });
      return {
        action: "retenir",
        code: absente ? "porte_table_absente" : "porte_ecriture_impossible",
        raison: "Le verdict de la porte n'a pas pu être enregistré : publication refusée.",
      };
    }
    // Échec fermé : des réglages illisibles ne laissent rien passer. Avant la décision du 2026-12-05,
    // les six contrôles jamais écrits bloquaient en toute circonstance et couvraient ce cas ; ils ne
    // bloquent plus, donc la garde est posée ici, explicitement.
    if (!reglagesLisibles) {
      return {
        action: "retenir",
        code: "porte_reglages_illisibles",
        raison: "Réglages de la porte illisibles : publication refusée.",
        verdict,
      };
    }
    // Relecture c6, point 1 : toute publication SANS relecture humaine exige la preuve d'une
    // vérification des faits réussie (marqueur écrit par le fact-check). Vérification éteinte ou
    // absente pour le type = rien ne part sans humain ; le contenu reste en attente, motif lisible.
    // Un contenu validé par un humain n'est pas concerné.
    // (Posée sur le seul chemin « publiable » : un refus de la porte garde son propre motif.)
    // Le marqueur dit « aucune réserve » : zéro affirmation = rien à vérifier (pas un refus) ; au-delà du
    // plafond de l'extracteur, la vérification par lots doit avoir couvert TOUT le texte (L3).
    if (
      verdict.verdict === "publiable" &&
      validePar === "" &&
      (!factCheckClaudePasse(entree.sortie) ||
        !couvertureFaits(entree.sortie, texteVerifie(entree.sortie)).couvert)
    ) {
      return {
        action: "retenir",
        code: "porte_faits_non_verifies",
        raison:
          "Aucune preuve d'une vérification des faits complète (éteinte, absente, non aboutie, ou affirmations au-delà du plafond de l'extracteur non couvertes par la vérification) : " +
          "publication sans relecture humaine refusée, le contenu attend une relecture humaine.",
        verdict,
      };
    }
    if (verdict.verdict === "publiable") return { action: "publier", verdict };
    if (accordee) {
      deps.journal("porte_point_final_derogation_humaine", {
        jobId: entree.jobId,
        par: validePar,
        criteres: accordee.criteresTolerees,
      });
      return {
        action: "publier",
        verdict,
        derogation: {
          par: validePar,
          motif: accordee.motif,
          criteresTolerees: accordee.criteresTolerees,
        },
      };
    }
    const ids = verdict.motifs.map((m) => m.id).join(",");
    return {
      action: "retenir",
      code: `porte_${verdict.verdict}:${ids}`.slice(0, 200),
      raison: verdict.motifs
        .map((m) => `${m.id} : ${m.raison}`)
        .join(" ; ")
        .slice(0, 600),
      verdict,
    };
  } catch (e) {
    deps.journal("porte_point_final_erreur", {
      jobId: entree.jobId,
      message: e instanceof Error ? e.message : "erreur inconnue",
    });
    return {
      action: "retenir",
      code: "porte_erreur",
      raison: "Erreur de la porte : publication refusée.",
    };
  }
}

// ── Chemins 5 et 6 (§ 11) : texte publié hors du circuit des articles ─────────────────────

export interface ControleHorsArticle {
  readonly refuse: boolean;
  readonly codes: ReadonlyArray<string>;
  readonly raison: string | null;
}

/**
 * Chemin 5 (FAQ extraites) et 6 (réécriture du corps publié) : B01 (doctrine) et B03 (prix)
 * sur le texte, sans attendre les autres critères. Drapeau éteint : ne refuse jamais.
 * Fautes de doctrine ou erreur du contrôle : refusé (échec fermé).
 */
export function controlerTexteHorsArticle(
  entree: { readonly contentType: string; readonly titre: string; readonly corpsHtml: string },
  env: Env,
): ControleHorsArticle {
  if (!pointFinalActif(env)) return { refuse: false, codes: [], raison: null };
  try {
    const contenu: ContenuPorte = {
      contentType: entree.contentType,
      titre: entree.titre,
      metaDescription: null,
      corpsHtml: entree.corpsHtml,
      directAnswer: null,
      keyTakeaway: null,
      champsSupplementaires: {},
      auteur: null,
      datePublished: null,
      dateModified: null,
    };
    const x = contexteDepuisEnv(reglagesDepuisConfig(null), new Date(0), env);
    const echecs = [
      ["B01", evaluerB01(contenu, x)],
      ["B03", evaluerB03(contenu)],
    ] as const;
    const ko = echecs.filter(([, r]) => r.statut !== "ok");
    if (ko.length === 0) return { refuse: false, codes: [], raison: null };
    return {
      refuse: true,
      codes: ko.map(([id]) => id),
      raison: ko.map(([id, r]) => `${id} : ${r.raison ?? "non satisfait"}`).join(" ; "),
    };
  } catch {
    return { refuse: true, codes: ["ERREUR"], raison: "Erreur du contrôle : texte refusé." };
  }
}
