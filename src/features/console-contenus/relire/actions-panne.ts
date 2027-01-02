"use server";
// « Relancer » UN article en panne : enveloppe de l'action existante `retryJob`, qui garde tous ses
// refus (sujet du plan, campagne fermée ou en pause, essai…). Aucune relance groupée ici.

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { prefixeAdminAttendu } from "@/lib/prefixe-admin";
import { retryJob } from "@/server/actions/content-gen/jobs";
import type { ResultatAction } from "@/server/actions/content-gen/_roles";
import { peutLancerCampagne } from "@/features/console-contenus/campagnes/droit-lancer";
import { rafraichirCompteurs } from "../contrat-serveur";
import { lienConsole } from "../liens";
import { MESSAGE_ECHEC, MESSAGE_ROLE_LECTURE } from "./message";

export async function relancerDepuisConsole(
  _etat: ResultatAction | null,
  formData: FormData,
): Promise<ResultatAction> {
  const prefixe = prefixeAdminAttendu();
  if (!prefixe || formData.get("adminPrefix") !== prefixe) notFound();
  const session = (await auth()) as { user?: { role?: string | null } | null } | null;
  if (!peutLancerCampagne(session?.user?.role)) {
    return { ok: false, message: MESSAGE_ROLE_LECTURE };
  }
  const id = String(formData.get("id") ?? "");
  let r: ResultatAction;
  try {
    r = await retryJob(id);
  } catch {
    return { ok: false, message: MESSAGE_ECHEC };
  }
  if (!r.ok) return r;
  revalidatePath(lienConsole(prefixe, "relire"));
  rafraichirCompteurs();
  const info = r.message ?? "Article relancé : il revient à relire une fois écrit.";
  redirect(lienConsole(prefixe, "relire", { relance: info }, "en-panne"));
}
