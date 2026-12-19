/**
 * Lectures de la page « Enregistreur » (PR 5). Aucune donnée de rendez-vous :
 * les appareils, le drapeau, le témoin de clé.
 */

import { prisma } from "@/lib/prisma";
import { BATTEMENT_TEMOIN, lireTemoinCle, type EtatTemoin } from "@/server/visio/temoin-cle";
import { lireDrapeauEnregistrement, type LectureDrapeau } from "@/server/visio/drapeau";
import { etatDuPreavis, lirePreavis } from "@/server/visio/preavis-clients-actifs";
import { SILENCE_APPAREIL_MS } from "@/server/visio/battement-appareil";

export interface AppareilAffiche {
  readonly id: string;
  readonly nom: string;
  readonly creeLe: Date;
  /** Le jeton n'expire pas (révision du 02/10) : seule la révocation compte. */
  readonly revoqueLe: Date | null;
  readonly dernierBattementLe: Date | null;
  readonly silencieux: boolean;
  readonly versionExtension: string | null;
}

export interface EtatEnregistreur {
  readonly drapeau: LectureDrapeau;
  /** Où en est le préavis aux clients actifs, en une phrase. */
  readonly preavis: string;
  readonly temoinSite: EtatTemoin | "absent";
  readonly temoinWorkerOkLe: Date | null;
  readonly drapeauVuParWorker: string | null;
  readonly appareils: ReadonlyArray<AppareilAffiche>;
}

export async function lireEtatEnregistreur(
  maintenant: Date = new Date(),
): Promise<EtatEnregistreur> {
  const [temoinSite, battement, appareils] = await Promise.all([
    lireTemoinCle(prisma),
    prisma.battementCircuit.findUnique({ where: { nom: BATTEMENT_TEMOIN } }),
    prisma.appareilEnregistrement.findMany({
      orderBy: { creeLe: "desc" },
      take: 20,
      select: {
        id: true,
        nom: true,
        creeLe: true,
        revoqueLe: true,
        dernierBattementLe: true,
        versionExtension: true,
      },
    }),
  ]);
  return {
    drapeau: lireDrapeauEnregistrement(process.env),
    preavis: etatDuPreavis(maintenant, await lirePreavis(prisma)),
    temoinSite,
    temoinWorkerOkLe: battement?.temoinCleOkLe ?? null,
    drapeauVuParWorker: battement?.drapeauVuParWorker ?? null,
    appareils: appareils.map((a) => ({
      ...a,
      silencieux:
        a.revoqueLe === null &&
        (a.dernierBattementLe === null ||
          maintenant.getTime() - a.dernierBattementLe.getTime() > SILENCE_APPAREIL_MS),
    })),
  };
}
