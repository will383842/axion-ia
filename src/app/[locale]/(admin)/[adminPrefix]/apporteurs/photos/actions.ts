"use server";

/**
 * Retrait d'une photo d'apporteur depuis la console (lot 6-C1). Le geste lui-même est celui du circuit
 * (`retirerPhotoParLaConsole`) : mise à l'écart sans effacement, accord gardé, trace au journal. L'apporteur
 * garde son propre droit de retrait.
 */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { consoleV10Active } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-v10";
import { requireHabilitation } from "@/server/actions/qualiopi/_guards";
import { retirerPhotoParLaConsole } from "@/server/equipe/photo-auto/circuit";

import { estRetirable } from "./lecture";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PREFIXE = /^[A-Za-z0-9_-]{1,80}$/;

export async function retirerPhotoConsoleAction(fd: FormData): Promise<void> {
  if (!consoleV10Active()) throw new Error("introuvable");
  // Le rôle d'abord : aucune lecture avant lui.
  const session = await requireHabilitation("retirer_photo_apporteur");
  const champ = (nom: string): string => {
    const v = fd.get(nom);
    return typeof v === "string" ? v : "";
  };
  const adminPrefix = champ("adminPrefix");
  const apporteurId = champ("apporteurId");
  const photoId = champ("photoId");
  if (!PREFIXE.test(adminPrefix) || !UUID.test(apporteurId) || !UUID.test(photoId)) {
    throw new Error("demande invalide");
  }
  const liste = `/fr/${adminPrefix}/apporteurs/photos`;
  const retour = `${liste}/${apporteurId}`;
  if (champ("confirmation") !== "oui") redirect(`${retour}?retrait=confirmation`);
  // Cacher le bouton ne suffit pas : une page ouverte avant un changement de photo garde son formulaire.
  if (!(await estRetirable(apporteurId, photoId).catch(() => false))) {
    redirect(`${retour}?retrait=echec`);
  }
  const r = await retirerPhotoParLaConsole({
    apporteurId,
    photoId,
    motif: champ("motif"),
    adminUserId: session.userId,
  });
  if (r.ok) {
    revalidatePath(liste);
    revalidatePath(retour);
    revalidatePath(`/fr/${adminPrefix}/apporteurs/${apporteurId}`);
  }
  redirect(`${retour}?retrait=${r.ok ? "ok" : "echec"}`);
}
