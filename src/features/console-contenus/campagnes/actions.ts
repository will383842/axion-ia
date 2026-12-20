"use server";
// Enveloppes minces autour des actions existantes `pauseCampaign` / `resumeCampaign`
// (lot L4 de F156). Aucune logique d'écriture nouvelle : on contrôle le rôle, on appelle
// l'action, puis on rafraîchit la page et les pastilles du menu.

import { revalidatePath, revalidateTag } from "next/cache";
import { auth } from "@/auth";
import { peutEcrire } from "@/server/auth/habilitations";
import { pauseCampaign, resumeCampaign } from "@/server/actions/content-gen/coverage";
import { traduireErreurAction } from "@/server/actions/content-gen/_roles";
import { EXPIRATION_IMMEDIATE } from "@/server/cache/expiration-immediate";
import { ETIQUETTE_COMPTEURS } from "../compteurs";

async function appliquer(
  formData: FormData,
  action: (id: string) => Promise<{ ok: boolean; message?: string }>,
): Promise<void> {
  const session = (await auth()) as { user?: { role?: string | null } | null } | null;
  if (!peutEcrire(session?.user?.role ?? null)) return;
  const id = formData.get("id");
  if (typeof id !== "string" || id === "") return;
  try {
    await action(id);
  } catch (e) {
    // Le message est rendu lisible ; la page rechargée montre l'état réel de la campagne.
    traduireErreurAction(e);
  }
  const adminPrefix = formData.get("adminPrefix");
  if (typeof adminPrefix === "string" && adminPrefix !== "") {
    revalidatePath(`/fr/${adminPrefix}/contenus/campagnes`);
  }
  revalidateTag(ETIQUETTE_COMPTEURS, EXPIRATION_IMMEDIATE);
}

export async function mettreEnPause(formData: FormData): Promise<void> {
  await appliquer(formData, pauseCampaign);
}

export async function reprendre(formData: FormData): Promise<void> {
  await appliquer(formData, resumeCampaign);
}
