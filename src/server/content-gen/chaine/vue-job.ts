/**
 * Console « Chaîne » du job (lot L7) : calcul PUR du panneau d'un job, des contenus en cours et de
 * l'alarme de la porte. Règle d'or de la console : un chiffre = un compte sur une table qui existe ;
 * une source absente ou illisible affiche « indisponible », jamais 0. Aucune entrée-sortie ici
 * (lectures dans `vue-job-io.ts`), AUCUNE saisie : la décision du propriétaire est qu'aucune note de
 * terrain n'est demandée, donc rien n'est inventé ni écrit depuis la console.
 */

import type { Source } from "./vue-console";

export interface RefusJob {
  readonly role: string;
  readonly code: string;
  readonly critere: string | null;
  readonly section: string | null;
  readonly preuve: string | null;
  readonly tentative: number;
  readonly versionPorte: string | null;
  readonly createdAt: Date;
}

export interface CoutRoleJob {
  readonly role: string;
  readonly usd: number;
}

export interface PanneauChaine {
  /** `a_relire`, `abandonne`, `reporte`, `en_attente`, `a_trancher` ou `repli_humain`. */
  readonly issue: string;
  readonly voie: "api" | "depot";
  readonly code: string | null;
  /** Cause écrite par la chaîne (report, repli) : ce que la console montre à la place d'un libellé fixe. */
  readonly detail: string | null;
  readonly coutUsd: number | null;
  /** Source gardée telle quelle jusqu'à l'écran : illisible = « indisponible », jamais « aucune dépense ». */
  readonly parRole: Source<ReadonlyArray<CoutRoleJob>>;
  readonly reecritures: number | null;
  readonly note: number | null;
  readonly versionPorte: string | null;
  /** Idem : une table illisible n'est pas « aucun refus ». */
  readonly refus: Source<ReadonlyArray<RefusJob>>;
  readonly corrections: ReadonlyArray<{ section: string; probleme: string; demandeePar: string }>;
  /** Voie dépôt, après réécriture : le texte d'AVANT, pour comparer (décision Q5). */
  readonly avant: { readonly directAnswer: string; readonly bodyHtml: string } | null;
}

const nombre = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) ? v : null;
const texte = (v: unknown): string | null => (typeof v === "string" && v.trim() !== "" ? v : null);
const objet = (v: unknown): Record<string, unknown> | null =>
  typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

/**
 * `sortie` = `ContentGenJob.outputJsonRaw`. Absente ou sans objet `chaine` : « indisponible »
 * (le job n'est pas passé par la chaîne, ou son état n'est pas lisible), jamais un panneau à zéro.
 */
export function construirePanneauChaine(
  sortie: unknown,
  refus: Source<ReadonlyArray<RefusJob>>,
  couts: Source<ReadonlyArray<CoutRoleJob>>,
  job: { readonly createdBy?: string | null } = {},
): Source<PanneauChaine> {
  const c = objet(objet(sortie)?.["chaine"]);
  if (c === null) {
    return { etat: "indisponible", raison: "Ce contenu n'a pas été traité par la chaîne." };
  }
  const issue = texte(c["issue"]);
  if (issue === null) return { etat: "indisponible", raison: "État de la chaîne illisible." };
  const corrections = (Array.isArray(c["corrections"]) ? c["corrections"] : []).flatMap((x) => {
    const o = objet(x);
    const probleme = texte(o?.["probleme"]);
    if (!o || probleme === null) return [];
    return [
      {
        section: String(o["section"] ?? "global"),
        probleme,
        demandeePar: texte(o["demandeePar"]) ?? "inconnu",
      },
    ];
  });
  const avant = objet(c["avant"]);
  return {
    etat: "ok",
    valeur: {
      issue,
      // La voie est écrite par la voie dépôt ; à défaut, elle se déduit du créateur du job.
      voie:
        c["voie"] === "depot" || (c["voie"] !== "api" && job.createdBy === "depot-manuel")
          ? "depot"
          : "api",
      code: texte(c["code"]),
      detail: texte(c["detail"]),
      coutUsd: nombre(c["coutUsd"]),
      parRole: couts,
      reecritures: nombre(c["reecritures"]),
      note: nombre(c["note"]),
      versionPorte: texte(c["versionPorte"]),
      refus,
      corrections,
      avant:
        avant && texte(avant["bodyHtml"]) !== null
          ? {
              directAnswer: texte(avant["directAnswer"]) ?? "",
              bodyHtml: String(avant["bodyHtml"]),
            }
          : null,
    },
  };
}

// ── Contenus en cours ────────────────────────────────────────────────────────────────────────────

export interface JobEnCours {
  readonly id: string;
  readonly status: string;
  readonly createdAt: Date;
  readonly createdBy: string | null;
  readonly titre: string | null;
  /** Issue écrite par la chaîne, `null` tant qu'elle n'en a pas écrit. */
  readonly issue: string | null;
}

export interface LigneEnCours {
  readonly id: string;
  readonly titre: string;
  readonly voie: "api" | "depot";
  readonly etat: string;
  readonly depuisMinutes: number;
}

const STATUTS_EN_COURS = new Set(["running_qa", "running", "queued"]);

/** Contenus en cours : `running_qa` (dépôt en relecture) et jobs de la chaîne sans issue écrite. */
export function construireContenusEnCours(
  jobs: ReadonlyArray<JobEnCours>,
  maintenant: Date,
): ReadonlyArray<LigneEnCours> {
  return jobs
    .filter((j) => STATUTS_EN_COURS.has(j.status) && j.issue === null)
    .map((j) => ({
      id: j.id,
      titre: j.titre ?? "(sans titre)",
      voie: j.createdBy === "depot-manuel" ? ("depot" as const) : ("api" as const),
      etat: j.status === "running_qa" ? "relecture par la chaîne" : "en cours",
      depuisMinutes: Math.max(
        0,
        Math.round((maintenant.getTime() - j.createdAt.getTime()) / 60_000),
      ),
    }))
    .sort((a, b) => b.depuisMinutes - a.depuisMinutes);
}

// ── Alarme « taux de refus à la porte élevé » ───────────────────────────────────────────────────

/** Échantillon minimal : en dessous, aucun taux n'est affiché (un taux sur 3 contenus n'est pas un signal). */
export const ECHANTILLON_MIN_PORTE = 5;
/** Plus de la moitié des contenus arrivés à la porte y sont refusés : l'alarme sonne. */
export const SEUIL_ALARME_PORTE = 0.5;

export interface EntreesAlarmePorte {
  /** Contenus distincts arrivés à la porte (au moins un refus de la porte, ou issue favorable). */
  readonly arrivesALaPorte: Source<number>;
  /** Contenus distincts refusés au moins une fois par la porte. */
  readonly refusesParLaPorte: Source<number>;
}

export type AlarmePorte =
  | { readonly niveau: "indisponible"; readonly raison: string }
  | { readonly niveau: "echantillon_faible"; readonly arrives: number }
  | {
      readonly niveau: "ok" | "alarme";
      readonly arrives: number;
      readonly refuses: number;
      readonly taux: number;
    };

export function evaluerAlarmePorte(e: EntreesAlarmePorte): AlarmePorte {
  if (e.arrivesALaPorte.etat === "indisponible") {
    return { niveau: "indisponible", raison: e.arrivesALaPorte.raison };
  }
  if (e.refusesParLaPorte.etat === "indisponible") {
    return { niveau: "indisponible", raison: e.refusesParLaPorte.raison };
  }
  const arrives = e.arrivesALaPorte.valeur;
  const refuses = e.refusesParLaPorte.valeur;
  if (!Number.isFinite(arrives) || !Number.isFinite(refuses) || refuses > arrives) {
    return { niveau: "indisponible", raison: "Comptes incohérents." };
  }
  if (arrives < ECHANTILLON_MIN_PORTE) return { niveau: "echantillon_faible", arrives };
  const taux = refuses / arrives;
  return { niveau: taux > SEUIL_ALARME_PORTE ? "alarme" : "ok", arrives, refuses, taux };
}
