/**
 * Lecture des propositions en attente et des modifications « en mesure » (lot 3, écran de décision).
 * Lecture seule. `null` = indisponible (jamais une liste vide quand la table n'a pas pu être lue).
 */
import { MS_JOUR } from "../actions/journal";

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
}

export interface LecteurDecisions {
  seoModification: { findMany(a: unknown): Promise<unknown[]> };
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
      // Retraits du plan et redirections 301 (K10) : annulés dans « Corrections d'indexation », pas ici.
      where: {
        etat: { in: ["appliquee", "mesuree"] },
        cibleType: { notIn: ["plan_du_site", "redirection_301"] },
      },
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
        })),
    };
  } catch {
    return null;
  }
}
