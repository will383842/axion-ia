// Lecture publique des avis COLLABORATEURS (lot L7) — strictement séparée des avis clients :
// aucune lecture de leur table, aucune moyenne, jamais dans `statsAvisPublies()`.
//
// Porte d'affichage : le bouton général `avis.affichage` (SiteSetting). Clé absente, valeur
// illisible, erreur de base ou build `stub.invalid` ⇒ ÉTEINT (on ne montre jamais d'avis par défaut).
// ⚠️ Le lot L1 livre `lireAffichageAvis()` (src/server/reviews/interrupteur.ts) : une fois L1 fusionné,
// remplacer `lireAffichageCollaborateurs` par un appel à cette fonction (même clé, même règle).
//
// Lecture des cartes en `unstable_cache` (tag `avis-collaborateurs`, revalidé par la console L6).
// La porte est évaluée HORS du cache : le bouton coupe sans attendre l'expiration du cache.

import "server-only";
import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/prisma";
import { AVIS_AFFICHAGE_SETTING_KEY, BLOC_MIN_COUNT } from "@/lib/reviews/config";
import { TAG_AVIS_COLLABORATEURS } from "@/lib/reviews/collaborateurs-pages";

export interface AvisCollaborateurPublic {
  id: string;
  prenom: string;
  initiale: string;
  note: number;
  titre: string | null;
  commentaire: string;
  photoUrl: string | null;
  photoAlt: string | null;
  reponse: string | null;
  /** ISO : mois de contresignature (1er du mois). */
  depuisIso: string | null;
  /** ISO : première publication (jamais réécrite). */
  publieIso: string | null;
  /** ISO : dernière mise à jour de la publication. */
  misAJourIso: string | null;
}

export interface BlocCollaborateurs {
  count: number;
  items: AvisCollaborateurPublic[];
}

const VIDE: BlocCollaborateurs = { count: 0, items: [] };
const TTL_MS = 30_000;
let cacheGarde: { at: number; actif: boolean } | null = null;

function isStubBuild(): boolean {
  return process.env.DATABASE_URL?.includes("stub.invalid") ?? false;
}

/** Bouton général : vrai seulement si `avis.affichage = { actif: true }`. Jamais d'exception. */
export async function lireAffichageCollaborateurs(): Promise<boolean> {
  if (isStubBuild()) return false;
  if (cacheGarde && Date.now() - cacheGarde.at < TTL_MS) return cacheGarde.actif;
  let actif = false;
  try {
    const ligne = await prisma.siteSetting.findUnique({
      where: { key: AVIS_AFFICHAGE_SETTING_KEY },
      select: { value: true },
    });
    const v = ligne?.value as { actif?: unknown } | null | undefined;
    actif = v?.actif === true;
  } catch {
    actif = false;
  }
  cacheGarde = { at: Date.now(), actif };
  return actif;
}

const lireCartes = unstable_cache(
  async (): Promise<BlocCollaborateurs> => {
    const where = { status: "published" as const };
    const [count, lignes] = await Promise.all([
      prisma.collaboratorReview.count({ where }),
      prisma.collaboratorReview.findMany({
        where,
        // Ordre chronologique : jamais de tri sur la note, ni éditorial.
        orderBy: [{ premierePublicationAt: "desc" }, { createdAt: "desc" }],
        take: 3,
        select: {
          id: true,
          auteurPrenom: true,
          auteurInitiale: true,
          note: true,
          titre: true,
          commentaire: true,
          photoUrl: true,
          photoAlt: true,
          reponse: true,
          collaborateurDepuis: true,
          premierePublicationAt: true,
          publishedAt: true,
        },
      }),
    ]);
    return {
      count,
      items: lignes.map((l) => ({
        id: l.id,
        prenom: l.auteurPrenom,
        initiale: l.auteurInitiale,
        note: l.note,
        titre: l.titre,
        commentaire: l.commentaire,
        photoUrl: l.photoUrl,
        photoAlt: l.photoAlt,
        reponse: l.reponse,
        depuisIso: l.collaborateurDepuis?.toISOString() ?? null,
        publieIso: (l.premierePublicationAt ?? l.publishedAt)?.toISOString() ?? null,
        misAJourIso: l.publishedAt?.toISOString() ?? null,
      })),
    };
  },
  ["avis-collaborateurs-bloc"],
  { tags: [TAG_AVIS_COLLABORATEURS], revalidate: 3600 },
);

/** Avis à montrer : vide si bouton éteint, build stub, ou moins de `BLOC_MIN_COUNT` avis publiés. */
export async function avisCollaborateursPourBloc(): Promise<BlocCollaborateurs> {
  if (!(await lireAffichageCollaborateurs())) return VIDE;
  try {
    const r = await lireCartes();
    return r.count >= BLOC_MIN_COUNT && r.items.length > 0 ? r : VIDE;
  } catch {
    return VIDE;
  }
}

/** Nombre d'avis collaborateurs publiés (0 si bouton éteint). Aucune note moyenne, par conception. */
export async function statsAvisCollaborateurs(): Promise<{ count: number }> {
  return { count: (await avisCollaborateursPourBloc()).count };
}

/** Tests uniquement. */
export function __viderCacheAvisCollaborateurs(): void {
  cacheGarde = null;
}
