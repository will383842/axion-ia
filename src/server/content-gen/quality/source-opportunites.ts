/**
 * Source « opportunités » de la file `maj-articles` (lot 22) — MODE PROPOSITION SEULEMENT.
 *
 * Les opportunités « déclin » et « bien classée, jamais citée » deviennent des PROPOSITIONS de mise
 * à jour d'articles, à valider par Will à l'écran. Ce module ne réécrit rien et n'élargit JAMAIS la
 * liste fermée (`SLUGS_MAJ_ARTICLES` / `MAJ_ARTICLES_SLUGS`) : une proposition validée n'atteint la
 * file que par un passage ciblé forcé (`slugs`), qui passe ensuite par le quota, le plafond de
 * coût, les contrôles de contenu et la porte qualité de `file-maj-articles`.
 *
 * ÉTEINT PAR DÉFAUT : il faut `MAJ_ARTICLES_ACTIVE="true"` ET `MAJ_ARTICLES_OPPORTUNITES="true"`
 * (valeurs exactes). Éteint, rien n'est lu ni écrit.
 *
 * Contrat app↔worker : la forme du job BullMQ reste `{ tick, slugs? }`, celle que lit déjà
 * l'ancien worker (`slugsForcesDe`). Aucun champ nouveau, aucune migration.
 *
 * Module PUR : toutes les dépendances sont injectées.
 */

import { majArticlesActive, type EnvFileMaj } from "./file-maj-articles";
import type { FileMajArticlesJobData } from "./file-maj-articles-worker";

/** Jamais plus de 3 articles proposés (et donc traités) par semaine. */
export const MAX_PROPOSITIONS_PAR_SEMAINE = 3;

const SLUG_VALIDE = /^[a-z0-9][a-z0-9-]{0,199}$/;

export type SourceOpportunite = "declin" | "bien_classee_jamais_citee";
export type EtatProposition = "a_valider" | "validee" | "rejetee";

export interface OpportuniteContenu {
  readonly slug: string;
  readonly source: SourceOpportunite;
  /** Clics à regagner (déclin) ou estimés (bien classée, jamais citée). */
  readonly gainClics: number;
  /** 0 à 1. */
  readonly confiance: number;
  /** Motif fixe, jamais le texte d'une requête. */
  readonly motif: string;
}

export interface PropositionMaj {
  readonly slug: string;
  readonly source: SourceOpportunite;
  /** Semaine ISO, ex. `2026-W49`. */
  readonly semaine: string;
  readonly etat: EtatProposition;
  /** Date ISO du refus ; absente sinon, et sur les refus d'avant la pause de 90 jours. */
  readonly decideeLe?: string;
  readonly gainClics: number;
  readonly motif: string;
}

export function sourceOpportunitesActive(env: EnvFileMaj = process.env): boolean {
  return majArticlesActive(env) && env["MAJ_ARTICLES_OPPORTUNITES"] === "true";
}

/**
 * Choisit les nouvelles propositions de la semaine : un slug valide, une seule fois (la meilleure
 * source gagne), pas déjà proposé cette semaine, au plus le reste du plafond, plus gros gain
 * d'abord. Chaque proposition naît « a_valider ».
 */
export function selectionnerPropositions(
  opportunites: ReadonlyArray<OpportuniteContenu>,
  dejaCetteSemaine: ReadonlyArray<PropositionMaj>,
  semaine: string,
): PropositionMaj[] {
  const reste = MAX_PROPOSITIONS_PAR_SEMAINE - dejaCetteSemaine.length;
  if (reste <= 0) return [];
  const pris = new Set(dejaCetteSemaine.map((p) => p.slug));
  const meilleures = new Map<string, OpportuniteContenu>();
  for (const o of opportunites) {
    if (!SLUG_VALIDE.test(o.slug) || pris.has(o.slug)) continue;
    if (!Number.isFinite(o.gainClics) || o.gainClics <= 0) continue;
    const vue = meilleures.get(o.slug);
    if (!vue || o.gainClics > vue.gainClics) meilleures.set(o.slug, o);
  }
  return [...meilleures.values()]
    .sort((a, b) => b.gainClics * b.confiance - a.gainClics * a.confiance)
    .slice(0, reste)
    .map((o) => ({
      slug: o.slug,
      source: o.source,
      semaine,
      etat: "a_valider" as const,
      gainClics: o.gainClics,
      motif: o.motif,
    }));
}

export interface DependancesSourceOpportunites {
  readonly env?: EnvFileMaj;
  readonly semaine: string;
  readonly lireOpportunites: () => Promise<ReadonlyArray<OpportuniteContenu>>;
  readonly propositionsDeLaSemaine: (semaine: string) => Promise<ReadonlyArray<PropositionMaj>>;
  /** Ne fait QUE consigner la proposition : jamais d'écriture d'article. */
  readonly enregistrerProposition: (p: PropositionMaj) => Promise<void>;
}

export interface ResultatSourceOpportunites {
  readonly statut: "desactive" | "plafond" | "rien-a-proposer" | "propose";
  readonly propositions: ReadonlyArray<PropositionMaj>;
}

export async function proposerOpportunites(
  d: DependancesSourceOpportunites,
): Promise<ResultatSourceOpportunites> {
  if (!sourceOpportunitesActive(d.env ?? process.env)) {
    return { statut: "desactive", propositions: [] };
  }
  const deja = await d.propositionsDeLaSemaine(d.semaine);
  if (deja.length >= MAX_PROPOSITIONS_PAR_SEMAINE) return { statut: "plafond", propositions: [] };
  const nouvelles = selectionnerPropositions(await d.lireOpportunites(), deja, d.semaine);
  for (const p of nouvelles) await d.enregistrerProposition(p);
  return {
    statut: nouvelles.length > 0 ? "propose" : "rien-a-proposer",
    propositions: nouvelles,
  };
}

/** Slugs des propositions VALIDÉES par Will seulement, 3 au plus. */
export function slugsValides(propositions: ReadonlyArray<PropositionMaj>): string[] {
  return [...new Set(propositions.filter((p) => p.etat === "validee").map((p) => p.slug))].slice(
    0,
    MAX_PROPOSITIONS_PAR_SEMAINE,
  );
}

/** Job de la file `maj-articles` : forme inchangée `{ tick, slugs }`, lisible par l'ancien worker. */
export function jobDeValidation(
  slugs: ReadonlyArray<string>,
  tick: string,
): FileMajArticlesJobData {
  return { tick, slugs: slugs.slice(0, MAX_PROPOSITIONS_PAR_SEMAINE) };
}
