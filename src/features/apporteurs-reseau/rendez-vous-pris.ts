/**
 * AFFICHAGE seulement (N8) : les présentations d'un apporteur dont un rendez-vous est PRIS et pas
 * encore validé, pour dire « Rendez-vous pris » au lieu du compte à rebours. Aucune règle de délai
 * ne lit ce résultat.
 *
 * Deux sources : `rendezVousPrisAt` de la ligne de réservation, et les propositions de rendez-vous
 * ni retenues ni écartées (c'est là qu'un rendez-vous vit avant sa validation). Seuls les motifs
 * liés à ce que l'apporteur a lui-même déclaré comptent : « même entreprise » ou « même SIREN »
 * peuvent être le rendez-vous d'une autre personne.
 */

import { prisma } from "@/lib/prisma";

import { signalerErreurReseau } from "./signaler";
import { lireSourceRendezVous, rendezVousNonTenu } from "./statut-rendez-vous";

const MOTIFS_SURS = ["lien_declaration", "email_exact"];

export async function lireRendezVousPris(
  reservations: ReadonlyMap<
    string,
    {
      reserveeJusquAt?: Date;
      rendezVousPrisAt?: Date | null;
      valideeAt?: Date | null;
      echueAt?: Date | null;
    }
  >,
  ids: readonly string[],
): Promise<Set<string>> {
  const pris = new Set<string>();
  // Comme l'échéance : un rendez-vous pris APRÈS le terme de la réservation ne la retient pas.
  const apresTerme = (id: string, prisAt: Date | null | undefined) => {
    const terme = reservations.get(id)?.reserveeJusquAt;
    return !!terme && !!prisAt && prisAt.getTime() > terme.getTime();
  };
  const aChercher: string[] = [];
  for (const id of ids) {
    const r = reservations.get(id);
    if (r?.valideeAt || r?.echueAt) continue;
    if (r?.rendezVousPrisAt && !apresTerme(id, r.rendezVousPrisAt)) pris.add(id);
    else aChercher.push(id);
  }
  if (aChercher.length === 0) return pris;
  try {
    const propositions = await prisma.propositionRendezVousPresentation.findMany({
      where: {
        presentationId: { in: aChercher },
        ecarteeAt: null,
        retenueAt: null,
        motif: { in: MOTIFS_SURS },
      },
      select: { presentationId: true, rendezVousCle: true, prisAt: true },
    });
    for (const p of propositions) {
      if (pris.has(p.presentationId) || apresTerme(p.presentationId, p.prisAt)) continue;
      const source = await lireSourceRendezVous(prisma, p.rendezVousCle);
      // Annulé, non honoré ou introuvable : on ne dit pas « pris ».
      if (source && !rendezVousNonTenu(source)) pris.add(p.presentationId);
    }
  } catch (err) {
    // Affichage seulement : une panne ici ne ferme pas l'espace, on garde le compte à rebours.
    signalerErreurReseau("espace apporteur : lecture des rendez-vous pris impossible", err);
  }
  return pris;
}
