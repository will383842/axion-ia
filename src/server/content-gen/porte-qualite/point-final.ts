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
import { decider } from "./decision-unique";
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
import { sujetDejaCouvert } from "./criteres/intention";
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
 * Issue du point final (C50). `publier` porte les défauts de FORME notés par la décision unique
 * (`decision-unique.ts`) : ils ne bloquent jamais, le worker les inscrit dans `reviewNotes`.
 */
export type IssuePointFinal =
  | { readonly action: "inerte" }
  | {
      readonly action: "publier";
      readonly verdict: VerdictPorte;
      /** « À améliorer (non bloquant) : … » : défauts de forme, jamais bloquants. */
      readonly notesForme?: ReadonlyArray<string>;
    }
  | { readonly action: "reporter"; readonly raison: string }
  | {
      readonly action: "retenir";
      /** Code court pour `errorMessage` du job. */
      readonly code: string;
      readonly raison: string;
      readonly verdict?: VerdictPorte;
      /** Motifs de FOND lisibles, un par ligne (décision unique). */
      readonly motifsFond?: ReadonlyArray<string>;
    };

/** Ligne de verdict du point final : celle de l'observation, plus la trace d'une décision humaine sur les réserves. */
export type LigneVerdictPointFinal = LigneVerdictEcrite & {
  readonly decidePar?: string;
  readonly motifDerogation?: string;
};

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
  /**
   * AUD-L6-SUITES-DOUBLON : contrôle de doublon de sujet rejoué quand la comparaison par le sens
   * n'a pas pu tourner (aucun appel payant). Rend le doublon trouvé, `null` s'il n'y en a pas, et
   * LÈVE s'il ne peut pas répondre. Absent = pas de rejeu, l'article est retenu.
   */
  readonly rejouerDoublon?:
    | ((entree: {
        readonly jobId: string;
        readonly titre: string;
        readonly sortie: unknown;
      }) => Promise<{ readonly detail: string } | null>)
    | undefined;
  /** Alerte (au plus une par jour, géré par l'appelé) quand le rejeu échoue aussi. */
  readonly alerterDoublonEnPanne?: (() => Promise<void>) | undefined;
  /** Alerte (au plus une par jour) quand la comparaison par le sens est en panne et que le rejeu répond. */
  readonly alerterComparaisonSensEnPanne?: (() => Promise<void>) | undefined;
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
    const lu = contenuDepuisSortie(entree.contentType, entree.sortie, maintenant);
    if (!lu) {
      return {
        action: "retenir",
        code: "porte_sortie_inexploitable",
        raison: "Sortie du générateur inexploitable.",
      };
    }
    const validePar = typeof entree.validePar === "string" ? entree.validePar.trim() : "";
    // Sans approbation humaine, rien ne change : le contrôle automatique garde sa sévérité.
    const contenu = validePar === "" ? lu : { ...lu, relectureHumaine: true };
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
    // DÉCISION UNIQUE (C50) : seul le FOND retient ; la forme est notée et le contenu passe.
    const decision = decider(verdict, contenu, contexte);
    const passe = !decision.bloque;
    // Dérogation « malgré les réserves » : consignée au verdict même quand la porte dit « publiable »
    // (la décision humaine sur des faits non vérifiés doit se lire dans le verdict, jamais s'effacer).
    const reservesPosees =
      validePar !== "" && !factCheckClaudePasse(entree.sortie)
        ? derogationReservesValide(entree.sortie, validePar)
        : null;
    const motifConsigne = reservesPosees ? resumeDerogation(reservesPosees) : null;
    try {
      const ligne = ligneDepuisVerdict(entree.jobId, contenu, verdict, "reel");
      await deps.ecrireVerdict(
        reservesPosees && motifConsigne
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
    // Échec fermé : des réglages illisibles ne laissent rien passer.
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
      passe &&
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
    // AUD-L6 (P0-4, P0-5) : sans relecture humaine, l'article attend une personne (jamais abandonné)
    // si le contrôle de doublon par le sens n'a pas tourné et que le rejeu sur les titres ne répond
    // pas non plus (ou trouve un doublon), ou si le sujet est déjà couvert. La
    // décision unique reste inchangée : la publication à la main passe toujours.
    if (passe && validePar === "") {
      if (verdict.criteres.find((c) => c.id === "B06")?.statut !== "ok") {
        const cause = verdict.criteres.find((c) => c.id === "B06")?.raison ?? "non évalué";
        // Rejeu seulement si la comparaison n'a PAS tourné (source absente ou indisponible). Des
        // voisins lus mais illisibles restent retenus : l'un d'eux peut être un vrai doublon.
        const nonTournee =
          !contexte.voisinsSemantiques || contexte.voisinsSemantiques.etat === "indisponible";
        let rejeu: { readonly detail: string } | null | "echec" = "echec";
        if (nonTournee && deps.rejouerDoublon) {
          try {
            rejeu = await deps.rejouerDoublon({
              jobId: entree.jobId,
              titre: contenu.titre,
              sortie: entree.sortie,
            });
          } catch {
            deps.journal("porte_point_final_doublon_rejeu_erreur", { jobId: entree.jobId });
            try {
              await deps.alerterDoublonEnPanne?.();
            } catch {
              // L'alerte ne change jamais la décision.
            }
          }
        }
        if (nonTournee && rejeu !== "echec") {
          try {
            await deps.alerterComparaisonSensEnPanne?.();
          } catch {
            // L'alerte ne change jamais la décision.
          }
        }
        if (rejeu === "echec") {
          return {
            action: "retenir",
            code: "porte_doublon_non_controle",
            raison:
              `Contrôle de ressemblance par le sens non effectué (${cause}) : ` +
              "publication sans relecture humaine refusée, le contenu attend une relecture humaine.",
            verdict,
          };
        }
        if (rejeu) {
          return {
            action: "retenir",
            code: "porte_doublon_sujet",
            raison:
              `Doublon de sujet (${rejeu.detail}) : ` +
              "publication sans relecture humaine refusée, le contenu attend une relecture humaine.",
            verdict,
          };
        }
        deps.journal("porte_point_final_doublon_rejoue", { jobId: entree.jobId });
      }
      if (sujetDejaCouvert(contexte)) {
        const cause = verdict.criteres.find((c) => c.id === "B05")?.raison ?? "B05";
        return {
          action: "retenir",
          code: "porte_sujet_deja_couvert",
          raison:
            `Sujet déjà couvert (${cause}) : ` +
            "publication sans relecture humaine refusée, le contenu attend une relecture humaine.",
          verdict,
        };
      }
    }
    if (passe) {
      if (decision.notesForme.length > 0) {
        deps.journal("porte_point_final_forme_notee", {
          jobId: entree.jobId,
          notes: decision.notesForme.length,
        });
      }
      return { action: "publier", verdict, notesForme: decision.notesForme };
    }
    const ids = decision.criteresFond.join(",");
    return {
      action: "retenir",
      code: `porte_${verdict.verdict === "publiable" ? "bloque" : verdict.verdict}:${ids}`.slice(
        0,
        200,
      ),
      raison: decision.motifsFond.join(" ; ").slice(0, 600),
      verdict,
      motifsFond: decision.motifsFond,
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
