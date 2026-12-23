/**
 * Porte qualité : accès base du mode « mise à jour » (Q15). Séparé des deux autres
 * branchements (`porte-qualite-io.ts` : observation ; `porte-qualite-point-final-io.ts` :
 * publication) pour que chaque chemin ait une écriture clairement identifiée.
 *
 * Drapeau `CONTENT_PORTE_QUALITE` éteint : `appliquerPorteMiseAJour` rend « inerte » sans
 * aucun accès base (le court-circuit est dans le module pur).
 */

import { prisma } from "@/lib/prisma";
import { readContentGenConfigDirect } from "@/server/content-gen/config-store";
import {
  appliquerPorteMiseAJour,
  type EntreePorteMiseAJour,
  type IssuePorteMiseAJour,
  type ModePorteMiseAJour,
} from "@/server/content-gen/porte-qualite";

export async function controlerMiseAJourPorte(
  entree: EntreePorteMiseAJour,
  mode: ModePorteMiseAJour,
): Promise<IssuePorteMiseAJour> {
  return appliquerPorteMiseAJour(
    entree,
    mode,
    {
      lireConfig: (cle) => readContentGenConfigDirect<unknown>(cle, null),
      ecrireVerdict: (ligne) =>
        prisma.contentQualityVerdict.create({
          data: {
            jobId: ligne.jobId,
            articleId: ligne.articleId,
            contentKind: ligne.contentKind,
            versionPorte: ligne.versionPorte,
            mode: ligne.mode,
            verdict: ligne.verdict,
            note: ligne.note,
            criteres: ligne.criteres as never,
            seuilsFiges: ligne.seuilsFiges as never,
          },
        }),
      maintenant: () => new Date(),
      journal: (message, detail) => console.warn(JSON.stringify({ event: message, ...detail })),
    },
    process.env,
  );
}
