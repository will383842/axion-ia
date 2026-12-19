"use server";

/**
 * Plan 365 : lecture de la console (sujets reportés, en reprise, bloqués, périmés) et remise en
 * jeu à la main. Une remise en jeu ne publie rien et ne dépense rien : elle redonne au sujet sa
 * place dans la reprise automatique, qui respecte la cadence du jour et les plafonds de coût.
 */

import { redirect } from "next/navigation";

import { requireAdmin, requireAdminWriteRateLimited } from "./_auth";
import {
  lireParJourPlan365,
  lireVuePlan365,
  remettreJobEnJeu,
  remettrePerimeEnJeu,
  type ResultatRemise,
} from "@/server/content-gen/plan-365/vue-console-io";
import type { VuePlan365 } from "@/server/content-gen/plan-365/vue-console";

export async function getParJourPlan365(): Promise<number> {
  await requireAdmin();
  return lireParJourPlan365();
}

export async function getVuePlan365(): Promise<VuePlan365> {
  await requireAdmin();
  return lireVuePlan365();
}

function cheminRetour(brut: string): string {
  // Chemin interne seulement : jamais d'URL absolue ni de « protocole relatif » (//hôte).
  return brut.startsWith("/") && !brut.startsWith("//") && !brut.includes("\\") ? brut : "/";
}

/** `type` = « job » (id d'un job bloqué) ou « perime » (id d'un sujet au titre périmé). */
export async function remettreEnJeuPlan365Action(formData: FormData): Promise<void> {
  await requireAdminWriteRateLimited("plan365-remise-en-jeu");
  const type = String(formData.get("type") ?? "");
  const id = String(formData.get("id") ?? "").trim();
  const retour = cheminRetour(String(formData.get("retour") ?? ""));

  let resultat: ResultatRemise;
  if (id.length === 0 || id.length > 64) resultat = { ok: false, raison: "Identifiant invalide" };
  else if (type === "job") resultat = await remettreJobEnJeu(id);
  else if (type === "perime") resultat = await remettrePerimeEnJeu(id);
  else resultat = { ok: false, raison: "Type inconnu" };

  const sep = retour.includes("?") ? "&" : "?";
  redirect(
    `${retour}${sep}${resultat.ok ? "remis=1" : `erreur=${encodeURIComponent(resultat.raison)}`}`,
  );
}
