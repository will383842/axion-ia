/**
 * Lecture des infographies d'une page (lot S-3, plan § 3.1 et § 2.5).
 *
 * Rendu : ISR. La page reste en `revalidate` ; cette lecture passe par `unstable_cache`
 * (étiquette `epingles-page:<chemin>`), et la réception (lot S-2) appelle `revalidateTag` +
 * `revalidatePath`. Aucune page ne devient dynamique.
 *
 * Elle rend `[]` — donc la page reste STRICTEMENT inchangée — dans tous ces cas :
 *  - interrupteur éteint ;
 *  - base bouchon du build (`stub.invalid`) : aucun appel, même pas via le Proxy ;
 *  - chemin hors de la liste fermée (`ROUTES_AVEC_INFOGRAPHIES`) ;
 *  - aucune image ;
 *  - erreur de lecture : attrapée et journalisée, jamais remontée à la page.
 */
import { unstable_cache } from "next/cache";
import { estRouteAvecInfographies } from "./routes-avec-infographies";
import { affichageEpinglesActif, baseDuBuildBouchon } from "./interrupteur-affichage";
import {
  MAX_INFOGRAPHIES_PAR_PAGE,
  preparerInfographie,
  type InfographieAffichee,
  type LigneEpingleLue,
} from "./affichage";

export const REVALIDATE_INFOGRAPHIES_S = 3600;

export const etiquetteEpinglesPage = (chemin: string): string => `epingles-page:${chemin}`;

async function lireDepuisLaBase(chemin: string): Promise<InfographieAffichee[]> {
  // Import paresseux : le chemin « éteint » ne charge jamais le client Prisma.
  const { prisma } = await import("@/lib/prisma");
  const lignes = (await prisma.epingleSurPage.findMany({
    where: {
      chemin,
      retireeLe: null,
      type: "epingle",
      imageAsset: { isActive: true, deletedAt: null },
    },
    orderBy: [{ recueLe: "desc" }, { visuelId: "asc" }, { index: "asc" }],
    take: MAX_INFOGRAPHIES_PAR_PAGE,
    select: {
      visuelId: true,
      index: true,
      type: true,
      chemin: true,
      sha256: true,
      texteAlt: true,
      legende: true,
      texteInfographie: true,
      personne: true,
      recueLe: true,
      imageAsset: {
        select: {
          id: true,
          slug: true,
          filePath: true,
          fileHash: true,
          width: true,
          height: true,
          licenseType: true,
          photographerName: true,
          photographerUrl: true,
          sourceUrl: true,
        },
      },
    },
  })) as LigneEpingleLue[];
  return lignes.flatMap((l) => {
    const i = preparerInfographie(l);
    return i ? [i] : [];
  });
}

export async function lireInfographiesDeLaPage(chemin: string): Promise<InfographieAffichee[]> {
  if (!affichageEpinglesActif()) return [];
  if (baseDuBuildBouchon()) return [];
  if (!estRouteAvecInfographies(chemin)) return [];
  try {
    const lecture = unstable_cache(() => lireDepuisLaBase(chemin), ["epingles-page", chemin], {
      tags: [etiquetteEpinglesPage(chemin)],
      revalidate: REVALIDATE_INFOGRAPHIES_S,
    });
    return await lecture();
  } catch (err) {
    console.warn(
      JSON.stringify({
        event: "infographies_lecture_echec",
        chemin,
        motif: err instanceof Error ? err.message : String(err),
      }),
    );
    return [];
  }
}
