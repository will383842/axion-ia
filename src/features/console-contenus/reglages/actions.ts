"use server";
// Enveloppes minces (lot L7) : lisent le formulaire, appellent les actions EXISTANTES du
// coupe-circuit, puis rafraîchissent la page et les pastilles. Aucune règle nouvelle ici :
// le rôle est contrôlé par `activateKillSwitch` / `deactivateKillSwitch` eux-mêmes.

import { revalidatePath, revalidateTag } from "next/cache";
import { EXPIRATION_IMMEDIATE } from "@/server/cache/expiration-immediate";
import { activateKillSwitch, deactivateKillSwitch } from "@/server/actions/content-gen/kill-switch";
import { prefixeAdminAttendu } from "@/lib/prefixe-admin";
import { ETIQUETTE_COMPTEURS } from "../compteurs";
import { lienConsole } from "../liens";

function rafraichir(): void {
  const prefixe = prefixeAdminAttendu();
  if (prefixe) revalidatePath(lienConsole(prefixe, "reglages"));
  revalidateTag(ETIQUETTE_COMPTEURS, EXPIRATION_IMMEDIATE);
}

/** « Tout mettre en pause » : le motif est obligatoire (280 caractères au plus). */
export async function mettreEnPause(formData: FormData): Promise<void> {
  const motif = String(formData.get("motif") ?? "").trim();
  if (motif === "") return;
  await activateKillSwitch(motif.slice(0, 280));
  rafraichir();
}

/** « Reprendre » la publication automatique. */
export async function reprendre(): Promise<void> {
  await deactivateKillSwitch();
  rafraichir();
}
