// Ce qui ferait refuser « Approuver » et que seule la base sait dire. Lecture seule, n'écrit rien ;
// les mêmes contrôles que l'action d'approbation, qui reste seule à décider.

import { prisma } from "@/lib/prisma";
import { readContentGenConfigDirect } from "@/server/content-gen/config-store";
import { refusFaitDementi } from "@/server/content-gen/faits-dementis";
import { porteABlancPourFiche } from "@/server/content-gen/porte-qualite-a-blanc-io";
import { refusStatutJob } from "@/server/content-gen/publication/statuts-non-approuvables";
import {
  messageSousSeuil,
  seuilMinDepuisReglage,
} from "@/server/content-gen/quality/reglages-boucle-defauts";

import type { ContexteBlocage } from "./points-en-doute";

export async function lireBlocages(reviewId: string): Promise<ContexteBlocage> {
  const porte = await porteABlancPourFiche(reviewId);
  const autres: string[] = [];
  try {
    const fiche = await prisma.reviewQueue.findUnique({
      where: { id: reviewId },
      select: { job: { select: { qualityScore: true, status: true } } },
    });
    const etat = refusStatutJob(fiche?.job?.status);
    if (etat) autres.push(etat);
    const dementi = await refusFaitDementi(prisma, reviewId);
    if (dementi) autres.push(dementi);
    const note = fiche?.job?.qualityScore;
    if (typeof note === "number") {
      const seuil = seuilMinDepuisReglage(
        await readContentGenConfigDirect<unknown>("quality_loop", {}),
      );
      if (note < seuil) autres.push(messageSousSeuil(note, seuil));
    }
  } catch {
    // Lecture impossible : on ne dit pas « rien ne bloque », et les refus déjà connus restent.
    return { porte, autres, illisible: true };
  }
  return { porte, autres };
}
