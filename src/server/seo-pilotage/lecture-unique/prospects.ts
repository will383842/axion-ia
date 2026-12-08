/**
 * SOURCE UNIQUE des chiffres « Prospects » lus en base (lot C7c du plan J, 2026-12-08).
 *
 * Trois lectures, toutes en SOMMES (jamais une ligne par personne) :
 *  - l'instantané des pages d'arrivée sur 28 jours (calculé par la tâche « sources-site », C7b) ;
 *  - les rendez-vous reliés à leur page d'arrivée (`RendezVousArrivee`, C7a) ;
 *  - les demandes reçues par formulaire, comptées par type.
 *
 * Le test `source-unique-des-chiffres.spec.ts` échoue si une autre agrégation de
 * `rendezVousArrivee` réapparaît ailleurs. Les erreurs sont laissées à l'appelant : une panne
 * n'est jamais « 0 ».
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { CLE_INSTANTANE_SOURCES_SITE } from "../sources-site/tache";
import { pagesArriveeDeLInstantane } from "../sources-site/plausible";
import type { ResultatPagesArrivee } from "../sources-site/types";

export type LecteurProspects = Pick<
  PrismaClient,
  "rendezVousArrivee" | "submission" | "contentGenConfig"
>;

export interface InstantanePagesArrivee {
  readonly pages: ResultatPagesArrivee;
  /** Date de calcul de l'instantané (ISO) ; `null` si absente. */
  readonly calculeLe: string | null;
}

/** Pages d'arrivée de l'instantané du jour. Aucune ligne → « indisponible » (jamais 0). */
export async function lireInstantanePagesArrivee(
  db: LecteurProspects,
): Promise<InstantanePagesArrivee> {
  const ligne = await db.contentGenConfig.findUnique({
    where: { key: CLE_INSTANTANE_SOURCES_SITE },
    select: { value: true },
  });
  if (!ligne) {
    return { pages: { statut: "indisponible", raison: "instantane_absent" }, calculeLe: null };
  }
  const v = ligne.value as { calculeLe?: unknown } | null;
  return {
    pages: pagesArriveeDeLInstantane(ligne.value),
    calculeLe: v && typeof v.calculeLe === "string" ? v.calculeLe : null,
  };
}

export interface RendezVousParArrivee {
  readonly total: number;
  readonly parCanal: ReadonlyArray<{ readonly canal: string; readonly nombre: number }>;
  readonly parPage: ReadonlyArray<{ readonly page: string; readonly nombre: number }>;
}

/** Rendez-vous reliés à une page d'arrivée depuis `depuis`. */
export async function lireRendezVousParArrivee(
  db: LecteurProspects,
  depuis: Date,
): Promise<RendezVousParArrivee> {
  const where = { createdAt: { gte: depuis } };
  const [canaux, pages] = await Promise.all([
    db.rendezVousArrivee.groupBy({ by: ["canalArrivee"], where, _count: { _all: true } }),
    db.rendezVousArrivee.groupBy({
      by: ["pageArrivee"],
      where,
      _count: { _all: true },
    }),
  ]);
  const parCanal = canaux.map((c) => ({
    canal: c.canalArrivee ?? "non_attribue",
    nombre: c._count._all,
  }));
  return {
    total: parCanal.reduce((s, c) => s + c.nombre, 0),
    parCanal,
    // Toutes les pages, triées ici : le filtre des pages privées et la coupe au top se font
    // ensuite (un `take` en base tronquerait avant le filtre ; `pageArrivee = null` n'est pas
    // compté par un tri sur `_count.pageArrivee`).
    parPage: pages
      .map((p) => ({ page: p.pageArrivee ?? "non_attribue", nombre: p._count._all }))
      .sort((a, b) => b.nombre - a.nombre),
  };
}

/** Canaux d'arrivée qui comptent comme « venus de la recherche » (Google et Bing ; l'IA a son propre objectif). */
export const CANAUX_RECHERCHE: ReadonlyArray<string> = ["google", "bing"];

/**
 * Rendez-vous venus de la recherche entre deux instants (début inclus, fin exclue), en UN nombre :
 * jamais une ligne par personne (lot G14).
 */
export async function compterProspectsRecherche(
  db: Pick<PrismaClient, "rendezVousArrivee">,
  debut: Date,
  finExclue: Date,
): Promise<number> {
  const r = await db.rendezVousArrivee.count({
    where: {
      createdAt: { gte: debut, lt: finExclue },
      canalArrivee: { in: [...CANAUX_RECHERCHE] },
    },
  });
  return r;
}

/** Date du plus ancien rendez-vous relié (début du relevé) ; `null` si aucun : alors rien n'est lisible. */
export async function premierRendezVousLe(
  db: Pick<PrismaClient, "rendezVousArrivee">,
): Promise<Date | null> {
  const l = await db.rendezVousArrivee.findFirst({
    orderBy: { createdAt: "asc" },
    select: { createdAt: true },
  });
  return l ? l.createdAt : null;
}

export interface DemandesParType {
  readonly total: number;
  readonly parType: ReadonlyArray<{ readonly type: string; readonly nombre: number }>;
}

/** Demandes reçues par formulaire depuis `depuis` (hors corbeille), comptées par type. */
export async function lireDemandesParType(
  db: LecteurProspects,
  depuis: Date,
): Promise<DemandesParType> {
  const lignes = await db.submission.groupBy({
    by: ["type"],
    where: { submittedAt: { gte: depuis }, deletedAt: null },
    _count: { _all: true },
  });
  const parType = lignes.map((l) => ({ type: String(l.type), nombre: l._count._all }));
  return { total: parType.reduce((s, l) => s + l.nombre, 0), parType };
}
