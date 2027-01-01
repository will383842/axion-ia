"use server";
// Enveloppes minces : préfixe et rôle contrôlés ici, puis l'action EXISTANTE (qui recontrôle),
// puis rafraîchissement. Aucune règle nouvelle.

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prefixeAdminAttendu } from "@/lib/prefixe-admin";
import { remettreEnJeuPlan365Action } from "@/server/actions/content-gen/plan-365";
import { changerPlafondsPlan2027Action } from "@/server/actions/content-gen/plan-2027-console";
import type { ResultatAction } from "@/server/actions/content-gen/_roles";
import type { ResultatReglage } from "@/server/content-gen/plan-365/reglages-console-io";
import { rafraichirCompteurs } from "../../contrat-serveur";
import { lienReglage } from "../../liens";

async function role(): Promise<string> {
  const session = (await auth()) as { user?: { role?: string | null } } | null;
  return session?.user?.role ?? "";
}

function rafraichir(prefixe: string): void {
  revalidatePath(lienReglage(prefixe, "rythme"));
  rafraichirCompteurs();
}

export async function enregistrerLimites(
  _etat: ResultatAction | null,
  formData: FormData,
): Promise<ResultatReglage> {
  const prefixe = prefixeAdminAttendu();
  if (!prefixe || (await role()) !== "super_admin") {
    return { ok: false, message: "Réservé au super administrateur. Rien n'a été enregistré." };
  }
  const r = await changerPlafondsPlan2027Action(null, formData);
  if (r.ok) rafraichir(prefixe);
  return r;
}

export async function remettreEnJeu(formData: FormData): Promise<void> {
  const prefixe = prefixeAdminAttendu();
  if (!prefixe) throw new Error("forbidden");
  if (!["super_admin", "admin", "editor"].includes(await role())) {
    redirect(
      lienReglage(prefixe, "rythme", { erreur: "Votre rôle ne permet pas de remettre en jeu." }),
    );
  }
  const envoi = new FormData();
  envoi.set("type", formData.get("type") === "perime" ? "perime" : "job");
  envoi.set("id", String(formData.get("id") ?? ""));
  envoi.set("retour", lienReglage(prefixe, "rythme"));
  try {
    // L'action existante redirige (`?remis=1` ou `?erreur=`) : le `finally` passe quand même.
    await remettreEnJeuPlan365Action(envoi);
  } finally {
    rafraichir(prefixe);
  }
}
