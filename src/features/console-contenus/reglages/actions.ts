"use server";
// Enveloppes minces (lot L7) : lisent le formulaire, appellent les actions EXISTANTES du
// coupe-circuit, puis rafraîchissent. Aucune règle nouvelle ici : le rôle est contrôlé par
// `activateKillSwitch` / `deactivateKillSwitch`. Si l'action refuse (`ok:false`), on ne
// rafraîchit pas comme si tout allait bien : on revient sur la page avec `?erreur=`.

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { activateKillSwitch, deactivateKillSwitch } from "@/server/actions/content-gen/kill-switch";
import { prefixeAdminAttendu } from "@/lib/prefixe-admin";
import { rafraichirCompteurs } from "../contrat-serveur";
import { lienConsole } from "../liens";

function pageReglages(erreur?: string): string | null {
  const prefixe = prefixeAdminAttendu();
  return prefixe ? lienConsole(prefixe, "reglages", { erreur }) : null;
}

function rafraichir(): void {
  const page = pageReglages();
  if (page) revalidatePath(page);
  rafraichirCompteurs();
}

function refus(message: string): never {
  const page = pageReglages(message);
  if (!page) throw new Error(message);
  redirect(page);
}

/** « Tout mettre en pause » : le motif est obligatoire (280 caractères au plus). */
export async function mettreEnPause(formData: FormData): Promise<void> {
  const motif = String(formData.get("motif") ?? "").trim();
  if (motif === "") refus("Indiquez le motif de la pause.");
  const res = await activateKillSwitch(motif.slice(0, 280));
  if (!res.ok) refus(res.message);
  rafraichir();
}

/** « Reprendre » la publication automatique. */
export async function reprendre(): Promise<void> {
  const res = await deactivateKillSwitch();
  if (!res.ok) refus(res.message);
  rafraichir();
}
