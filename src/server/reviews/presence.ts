// Présence d'avis clients PUBLIÉS — règle automatique unique (2026-10-09).
//
// Depuis le lot L1 (2026-12) : les avis ne s'affichent que si le bouton général
// (`interrupteur.ts`, éteint par défaut) est allumé ET qu'au moins 3 avis
// `status = published` existent (BLOC_MIN_COUNT). Sinon rien n'apparaît (pages
// /avis en 404, absentes des sitemaps, pas de bloc, pas de lien).
//
// Une seule requête (`aggregate` count + moyenne), mise en cache en mémoire
// 5 min par processus : la mise en page commune (pied de page) l'appelle sur
// chaque rendu, il ne faut pas une requête par page.
//
// ⚠️ Stub-aware (ADR 0026) : au build, `DATABASE_URL=stub.invalid` → 0 sans
// appel à la base. Rien de ce 0 n'est figé : chaque appelant est rendu à la
// requête ou en ISR (revalidate), donc le premier avis publié réapparaît sans
// redéploiement.

import { prisma } from "@/lib/prisma";
import { BLOC_MIN_COUNT } from "@/lib/reviews/config";
import { lireAffichageAvis, lireAffichageAvisStrict } from "./interrupteur";

export interface StatsAvisPublies {
  /** Nombre d'avis publiés. */
  count: number;
  /** Moyenne 1..5 arrondie à 2 décimales (0 si aucun avis). */
  avg: number;
}

const AUCUN: StatsAvisPublies = { count: 0, avg: 0 };
const TTL_MS = 5 * 60 * 1000;
let cache: { at: number; data: StatsAvisPublies } | null = null;

function isStubBuild(): boolean {
  return process.env.DATABASE_URL?.includes("stub.invalid") ?? false;
}

/**
 * Compte et moyenne des avis publiés (cache 5 min). Jamais d'exception.
 * Bouton général éteint (lot L1) → toujours 0 : c'est la porte unique qui coupe
 * d'un coup toutes les surfaces publiques d'avis.
 */
export async function statsAvisPublies(): Promise<StatsAvisPublies> {
  if (isStubBuild()) return AUCUN;
  if (!(await lireAffichageAvis())) return AUCUN;
  if (cache && Date.now() - cache.at < TTL_MS) return cache.data;
  try {
    const r = await prisma.customerReview.aggregate({
      where: { status: "published" },
      _count: { _all: true },
      _avg: { rating: true },
    });
    const count = r._count?._all ?? 0;
    const avg = r._avg?.rating ?? 0;
    const data: StatsAvisPublies = { count, avg: Math.round(avg * 100) / 100 };
    cache = { at: Date.now(), data };
    return data;
  } catch {
    // Base indisponible → dernière valeur connue, sinon « aucun avis ».
    return cache?.data ?? AUCUN;
  }
}

/** Vrai si le bouton est allumé ET qu'au moins 3 avis sont publiés (BLOC_MIN_COUNT). */
export async function avisPublies(): Promise<boolean> {
  return (await statsAvisPublies()).count >= BLOC_MIN_COUNT;
}

/**
 * Variante stricte : une panne de base LÈVE (bouton ou comptage) au lieu de rendre « aucun avis ».
 * Réservée à `sitemap-avis.xml`, qui répond 503 en panne et 404 seulement si « aucun avis » est vrai.
 */
export async function avisPubliesStrict(): Promise<boolean> {
  if (isStubBuild()) return false;
  if (!(await lireAffichageAvisStrict())) return false;
  if (cache && Date.now() - cache.at < TTL_MS) return cache.data.count >= BLOC_MIN_COUNT;
  const r = await prisma.customerReview.aggregate({
    where: { status: "published" },
    _count: { _all: true },
    _avg: { rating: true },
  });
  const avg = r._avg?.rating ?? 0;
  const data: StatsAvisPublies = {
    count: r._count?._all ?? 0,
    avg: Math.round(avg * 100) / 100,
  };
  cache = { at: Date.now(), data };
  return data.count >= BLOC_MIN_COUNT;
}

/** Tests uniquement : vide le cache mémoire. */
export function __viderCacheAvisPublies(): void {
  cache = null;
}
