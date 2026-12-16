// Avis à montrer dans un bloc « vitrine » (accueil, pages service) — règle
// automatique de src/content/preuves-sociales.ts, en un seul endroit :
// - aucun avis publié → aucune lecture, liste vide (le bloc ne s'affiche pas) ;
// - avis publiés → les avis, et la note globale seulement à partir de
//   AGGREGATE_MIN_COUNT (5) avis dans la portée (sinon `agg: null`).
// Stub-aware : `avisPublies()` rend 0 au build, donc rien n'est lu.

import "server-only";
import { avisPublies } from "./presence";
import {
  getAggregateRating,
  getPublishedReviews,
  type AggregateRatingData,
  type AggregateScope,
  type PublicReview,
  type ReviewSort,
} from "./queries";
import { unstable_cache } from "next/cache";
import { BLOC_MIN_COUNT, noteGlobaleAffichable } from "@/lib/reviews/config";
import type { PorteeBloc } from "@/lib/reviews/portees";

export interface AvisVitrine {
  items: PublicReview[];
  /** Note globale de la portée, `null` sous 5 avis. */
  agg: AggregateRatingData | null;
}

export async function avisPourVitrine({
  scope = {},
  pageSize,
  sort = "featured",
}: {
  scope?: AggregateScope;
  pageSize: number;
  sort?: ReviewSort;
}): Promise<AvisVitrine> {
  if (!(await avisPublies())) return { items: [], agg: null };
  const [{ items }, agg] = await Promise.all([
    getPublishedReviews({ ...scope, sort, pageSize }),
    getAggregateRating(scope),
  ]);
  if (items.length === 0) return { items: [], agg: null };
  return { items, agg: noteGlobaleAffichable(agg) };
}

// ---------------------------------------------------------------------------
// Blocs d'avis par page (chantier « Avis », lot L3)
// ---------------------------------------------------------------------------

/** Étiquette de cache posée sur toutes les lectures de blocs ; invalidée par modération et par le bouton. */
export const ETIQUETTE_AVIS = "avis";
const REVALIDATE_BLOC_S = 3600;

export interface AvisBloc {
  items: PublicReview[];
  /** Nombre d'avis publiés dans la portée retenue. */
  total: number;
  /** Portée réellement utilisée (la ville peut se replier sur son département). */
  portee: "demandee" | "departement";
}

const BLOC_VIDE: AvisBloc = { items: [], total: 0, portee: "demandee" };

/** Champs de date d'un avis : le cache (JSON) les transforme en texte, on les rétablit. */
const CHAMPS_DATE = new Set([
  "dateExperience",
  "premierePublicationAt",
  "publishedAt",
  "repliedAt",
  "createdAt",
]);

const revivreDates = (cle: string, v: unknown): unknown =>
  CHAMPS_DATE.has(cle) && typeof v === "string" ? new Date(v) : v;

function filtresDePortee(p: PorteeBloc): AggregateScope {
  switch (p.genre) {
    case "tous":
      return {};
    case "offres":
      return { offres: p.offres };
    case "secteur":
      return { clientSector: p.secteur };
    case "ville":
      return { citySlug: p.citySlug };
  }
}

async function lireBloc(p: PorteeBloc): Promise<AvisBloc> {
  const lire = async (scope: AggregateScope) => {
    const r = await getPublishedReviews({ ...scope, sort: "recent", pageSize: BLOC_MIN_COUNT });
    return r;
  };
  const principal = await lire(filtresDePortee(p));
  if (principal.total >= BLOC_MIN_COUNT) {
    return { items: principal.items, total: principal.total, portee: "demandee" };
  }
  // Repli département, pour les pages ville seulement.
  if (p.genre === "ville" && p.departementCode) {
    const dep = await lire({ departmentCode: p.departementCode });
    if (dep.total >= BLOC_MIN_COUNT) {
      return { items: dep.items, total: dep.total, portee: "departement" };
    }
  }
  return BLOC_VIDE;
}

/**
 * Avis d'un bloc de page : au plus 3, chronologiques, seulement si la portée compte au
 * moins `BLOC_MIN_COUNT` avis publiés. Passe par `avisPublies()` (le bouton général du
 * lot L1 s'y branche) puis par `unstable_cache` (étiquette `avis`, 1 h) : aucune requête
 * à chaque visite, aucun effet sur le LCP servi depuis le cache. Jamais d'exception.
 */
export async function avisPourBloc(portee: PorteeBloc): Promise<AvisBloc> {
  if (!(await avisPublies())) return BLOC_VIDE;
  try {
    const cle = ["avis-bloc", JSON.stringify(portee)];
    const lecture = unstable_cache(async () => JSON.stringify(await lireBloc(portee)), cle, {
      tags: [ETIQUETTE_AVIS],
      revalidate: REVALIDATE_BLOC_S,
    });
    return JSON.parse(await lecture(), revivreDates) as AvisBloc;
  } catch {
    // Hors contexte de cache (test, script) ou base indisponible : lecture directe, sinon vide.
    try {
      return await lireBloc(portee);
    } catch {
      return BLOC_VIDE;
    }
  }
}
