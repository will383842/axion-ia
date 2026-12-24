/**
 * Lecture des propositions en attente et des modifications « en mesure » (lot 3, écran de décision).
 * Lecture seule. `null` = indisponible (jamais une liste vide quand la table n'a pas pu être lue).
 */
import { MS_JOUR } from "../actions/journal";
import { estModificationDePage } from "../actions/registre";

/** Dernier relevé de la mesure d'effet (P15 : J+21 puis J+28). */
export const JOURS_MESURE = 28;
const LIMITE = 50;
const LONGUEUR_TEXTE_MAX = 600;

export interface PropositionEcran {
  readonly id: string;
  readonly page: string;
  readonly champ: string;
  readonly ancien: string;
  readonly propose: string;
  readonly raison: string | null;
  readonly proposeeLe: string;
}

export interface EnMesureEcran {
  readonly id: string;
  readonly page: string;
  readonly champ: string;
  readonly etat: string;
  readonly appliqueeLe: string;
  readonly echeance: string;
  /** Faux pour une ligne qui n'est pas la modification d'une page (PR, gabarit). */
  readonly annulable: boolean;
  /** `null` = inconnu. */
  readonly recette: string | null;
  readonly verdict: string | null;
}

export interface DecisionsEcran {
  readonly propositions: PropositionEcran[];
  readonly enMesure: EnMesureEcran[];
}

interface LigneBrute {
  id: string;
  cibleType?: string;
  cibleId: string;
  url: string | null;
  champ: string;
  etat?: string;
  avant?: unknown;
  apres?: unknown;
  raison?: string | null;
  proposeeLe?: Date;
  appliqueeLe?: Date | null;
  recette?: string | null;
  verdict?: string | null;
  mesureApres?: unknown;
}

export interface LecteurDecisions {
  seoModification: { findMany(a: unknown): Promise<unknown[]> };
}

/** Verdict écrit ; à défaut le verdict FINAL déjà rangé dans la mesure (lignes antérieures). */
function verdictDe(m: LigneBrute): string | null {
  if (m.verdict) return m.verdict;
  const a = m.mesureApres as { verdict?: unknown; final?: unknown } | null | undefined;
  return a?.final === true && typeof a.verdict === "string" ? a.verdict : null;
}

const jour = (d: Date): string => d.toISOString().slice(0, 10);

function valeurTexte(v: unknown): string {
  const t = (v as { valeur?: unknown } | null)?.valeur;
  return typeof t === "string" ? t.slice(0, LONGUEUR_TEXTE_MAX) : "";
}

export async function lireDecisions(prisma: LecteurDecisions): Promise<DecisionsEcran | null> {
  try {
    const proposees = (await prisma.seoModification.findMany({
      where: { etat: "proposee" },
      orderBy: { proposeeLe: "desc" },
      take: LIMITE,
    })) as LigneBrute[];
    const appliquees = (await prisma.seoModification.findMany({
      // Les retraits du plan (K10-auto) ne sont ni mesurés ni annulables ici (« Écarter »).
      where: { etat: { in: ["appliquee", "mesuree"] }, cibleType: { not: "plan_du_site" } },
      orderBy: { appliqueeLe: "desc" },
      take: LIMITE,
    })) as LigneBrute[];
    return {
      propositions: proposees.map((m) => ({
        id: m.id,
        page: m.url ?? m.cibleId,
        champ: m.champ,
        ancien: valeurTexte(m.avant),
        propose: valeurTexte(m.apres),
        raison: m.raison ?? null,
        proposeeLe: jour(m.proposeeLe ?? new Date(0)),
      })),
      enMesure: appliquees
        .filter((m) => m.appliqueeLe)
        .map((m) => ({
          id: m.id,
          page: m.url ?? (m.cibleType === "pr" ? `PR #${m.cibleId.split(":")[0]}` : m.cibleId),
          champ: m.champ,
          etat: m.etat ?? "appliquee",
          appliqueeLe: jour(m.appliqueeLe!),
          echeance: jour(new Date(m.appliqueeLe!.getTime() + JOURS_MESURE * MS_JOUR)),
          annulable: estModificationDePage(m.cibleType),
          recette: m.recette ?? null,
          verdict: verdictDe(m),
        })),
    };
  } catch {
    return null;
  }
}
