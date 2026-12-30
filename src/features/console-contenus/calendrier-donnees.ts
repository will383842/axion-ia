// Calendrier de la console contenus : assemblage PUR (aucune base, aucune horloge cachée).
// Les lectures sont dans `calendrier-io.ts`. Sert à l'accueil (semaine) et au calendrier (mois).
//
// Trois états, dans l'ordre de la règle de Will :
//   publie   : article en ligne (couleur pleine de la famille + « ✓ »)
//   a_relire : écrit, en attente de relecture, daté du jour cible de son sujet (comme « prévu » + mention)
//   prevu    : sujet du plan sans texte, ou texte en cours d'écriture (fond blanc, pointillés + « ◷ »)

import { dayKeyInParis } from "@/lib/calendar-grid";
import type { SujetPlan365 } from "@/server/content-gen/plan-365/types";
import { cleFiche } from "./liens";
import { estARelire } from "./compteurs-donnees";
import { familleDe, type Famille } from "./famille";

export type EtatElement = "publie" | "a_relire" | "prevu";

export interface ElementCalendrier {
  /** Clé de fiche (`a-…`, `j-…`, `s-…`) : à passer à `lienFiche`. */
  readonly cle: string;
  readonly titre: string;
  readonly famille: Famille;
  readonly etat: EtatElement;
}

export interface JourCalendrier {
  /** Jour de Paris, « AAAA-MM-JJ ». */
  readonly jour: string;
  readonly elements: ReadonlyArray<ElementCalendrier>;
}

export interface ArticlePublieVue {
  readonly id: string;
  readonly titre: string;
  readonly publishedAt: Date;
  readonly isNews: boolean;
  readonly contentType?: string | null;
  readonly anchorVilleSlug?: string | null;
}

/** Un job du plan, vu du calendrier : seulement ce qui décide de l'état. */
export interface JobSujetVue {
  readonly id: string;
  readonly status: string;
  /** Statut de la relecture (`reviewQueue`), `null` s'il n'y en a pas. */
  readonly reviewStatus: string | null;
}

const STATUTS_EN_COURS: ReadonlySet<string> = new Set([
  "queued",
  "running",
  "generating_text",
  "generating_image",
  "running_qa",
  "quality_improving",
  "approved",
  "publishing",
]);

/** Les jours « AAAA-MM-JJ » de `debut` à `fin` inclus (calcul sur dates civiles, sans fuseau). */
export function joursEntre(debut: string, fin: string): string[] {
  const jours: string[] = [];
  const cur = new Date(`${debut}T00:00:00.000Z`);
  const stop = new Date(`${fin}T00:00:00.000Z`);
  if (Number.isNaN(cur.getTime()) || Number.isNaN(stop.getTime())) return jours;
  while (cur.getTime() <= stop.getTime() && jours.length < 400) {
    jours.push(cur.toISOString().slice(0, 10));
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return jours;
}

function familleDuSujet(s: SujetPlan365): Famille {
  return s.modele === "actualite" ? "actualite" : "guide";
}

/**
 * Les titres de la liste prioritaire (2027) portent tous le même jour cible : ce n'est pas une date
 * prévue, seulement « dû dès que le rythme part ». Tant que le rythme est éteint, le calendrier les
 * montre « sans date ». Une date déplacée à la main (`jourOrigine` posé) reste une vraie date.
 * AFFICHAGE seulement : le worker, lui, lit toujours `jourCible`.
 */
export function estSansDate(s: SujetPlan365, rythmeAllume: boolean): boolean {
  return !rythmeAllume && s.prioritaire === true && s.jourOrigine === undefined;
}

/** L'élément du calendrier d'un sujet du plan ; `null` : rien à montrer. */
function elementDuSujet(s: SujetPlan365, job: JobSujetVue | undefined): ElementCalendrier | null {
  const famille = familleDuSujet(s);
  if (!job) return { cle: cleFiche("s", s.id), titre: s.question, famille, etat: "prevu" };
  if (estARelire({ jobStatus: job.status, reviewStatus: job.reviewStatus })) {
    return { cle: cleFiche("j", job.id), titre: s.question, famille, etat: "a_relire" };
  }
  if (STATUTS_EN_COURS.has(job.status)) {
    return { cle: cleFiche("s", s.id), titre: s.question, famille, etat: "prevu" };
  }
  // published : l'article, lui, est déjà compté au jour de sa publication.
  // failed / cancelled / quarantined_* : rien au calendrier ; ces fiches vivent dans « À relire ».
  return null;
}

/** Le groupe « sans date » : mêmes règles d'état que les jours. */
export function construireSansDate(
  sujets: ReadonlyArray<SujetPlan365>,
  jobsParSujet: ReadonlyMap<string, JobSujetVue>,
): ReadonlyArray<ElementCalendrier> {
  return sujets.flatMap((s) => elementDuSujet(s, jobsParSujet.get(s.id)) ?? []);
}

export function construireCalendrier(e: {
  readonly debut: string;
  readonly fin: string;
  readonly articles: ReadonlyArray<ArticlePublieVue>;
  readonly sujets: ReadonlyArray<SujetPlan365>;
  /** Jobs du plan, par identifiant de sujet. */
  readonly jobsParSujet: ReadonlyMap<string, JobSujetVue>;
}): ReadonlyArray<JourCalendrier> {
  const parJour = new Map<string, ElementCalendrier[]>();
  for (const j of joursEntre(e.debut, e.fin)) parJour.set(j, []);

  for (const a of e.articles) {
    const liste = parJour.get(dayKeyInParis(a.publishedAt));
    if (!liste) continue;
    liste.push({
      cle: cleFiche("a", a.id),
      titre: a.titre,
      famille: familleDe(a),
      etat: "publie",
    });
  }

  for (const s of e.sujets) {
    const liste = parJour.get(s.jourCible);
    if (!liste) continue;
    const element = elementDuSujet(s, e.jobsParSujet.get(s.id));
    if (element) liste.push(element);
  }

  return [...parJour.entries()].map(([jour, elements]) => ({ jour, elements }));
}
