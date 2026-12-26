import "server-only";

/**
 * Accès aux écrans des photos (lot 6-C1), dans cet ordre et AVANT toute lecture : réglage console V10
 * (éteint : la page n'existe pas), session, puis rôle. Les photos ne sont montrées qu'aux rôles qui
 * peuvent les retirer : la route qui sert l'image est elle aussi réservée aux administrateurs.
 */
import { notFound } from "next/navigation";

import { auth } from "@/auth";
import { consoleV10Active } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-v10";
import { gardePage } from "@/server/auth/garde-page";
import { MOTIF_REFUS, peutEngager } from "@/server/auth/habilitations";

export type GardePhotos =
  { autorise: true; adminUserId: string } | { autorise: false; motif: string };

export async function gardePhotos(adminPrefix: string): Promise<GardePhotos> {
  if (!consoleV10Active()) notFound();
  const acces = await gardePage("consultation", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) return { autorise: false, motif: acces.motif };
  if (!peutEngager(acces.role, "retirer_photo_apporteur")) {
    return { autorise: false, motif: MOTIF_REFUS.retirer_photo_apporteur };
  }
  const adminUserId = (await auth())?.user?.id;
  if (!adminUserId) return { autorise: false, motif: MOTIF_REFUS.retirer_photo_apporteur };
  return { autorise: true, adminUserId };
}
