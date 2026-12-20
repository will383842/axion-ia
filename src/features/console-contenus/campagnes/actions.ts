"use server";
// Enveloppes minces autour des actions existantes `pauseCampaign` / `resumeCampaign`
// (lot L4 de F156). Aucune logique d'écriture nouvelle : on contrôle le rôle, on appelle
// l'action, on rafraîchit, puis on revient sur la page. Un refus ou une erreur revient
// dans `?erreur=` et la page l'affiche (rien n'est jeté en silence).

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prefixeAdminAttendu } from "@/lib/prefixe-admin";
import { peutEcrire } from "@/server/auth/habilitations";
import { pauseCampaign, resumeCampaign } from "@/server/actions/content-gen/coverage";
import { traduireErreurAction } from "@/server/actions/content-gen/_roles";
import { rafraichirCompteurs } from "../contrat-serveur";
import { lienConsole } from "../liens";

type Retour = { ok: boolean; message?: string };

async function appliquer(
  formData: FormData,
  action: (id: string) => Promise<Retour>,
): Promise<void> {
  const prefixe = prefixeAdminAttendu();
  if (prefixe === null) return;
  const page = lienConsole(prefixe, "campagnes");
  const session = (await auth()) as { user?: { role?: string | null } | null } | null;
  if (!peutEcrire(session?.user?.role ?? null)) {
    redirect(
      lienConsole(prefixe, "campagnes", { erreur: "Votre rôle ne permet pas cette action." }),
    );
  }
  const id = formData.get("id");
  if (typeof id !== "string" || id === "") return;
  let erreur: string | undefined;
  try {
    const r = await action(id);
    if (!r.ok) erreur = r.message ?? "L'action n'a pas abouti.";
  } catch (e) {
    erreur = traduireErreurAction(e);
  }
  revalidatePath(page);
  rafraichirCompteurs();
  redirect(erreur ? lienConsole(prefixe, "campagnes", { erreur: erreur.slice(0, 300) }) : page);
}

export async function mettreEnPause(formData: FormData): Promise<void> {
  await appliquer(formData, pauseCampaign);
}

export async function reprendre(formData: FormData): Promise<void> {
  await appliquer(formData, resumeCampaign);
}
