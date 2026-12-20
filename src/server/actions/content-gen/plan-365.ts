"use server";

/**
 * Plan 365 : lecture de la console (sujets reportés, en reprise, bloqués, périmés) et remise en
 * jeu à la main. Une remise en jeu ne publie rien et ne dépense rien : elle redonne au sujet sa
 * place dans la reprise automatique, qui respecte la cadence du jour et les plafonds de coût.
 */

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { requireAdmin, requireAdminWriteRateLimited } from "./_auth";
import {
  lireParJourPlan365,
  lireVuePlan365,
  remettreJobEnJeu,
  remettrePerimeEnJeu,
  type ResultatRemise,
} from "@/server/content-gen/plan-365/vue-console-io";
import { deplacerSujet } from "@/server/content-gen/plan-365/jours-deplaces-io";
import { estJourCalendaire } from "@/server/content-gen/plan-365/jours-deplaces";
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

const SchemaDeplacement = z
  .object({
    id: z.string().regex(/^[A-Z]{1,3}\d{1,4}$/),
    jour: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .refine(estJourCalendaire),
    retour: z.string().max(300),
  })
  .strict();

/** `/fr/<préfixe>/contenus/article/<clé>` → `/fr/<préfixe>/contenus/calendrier`. */
function cheminCalendrier(retour: string): string {
  const chemin = retour.split("?")[0] ?? "/";
  const i = chemin.indexOf("/contenus/");
  return i === -1 ? "/" : `${chemin.slice(0, i)}/contenus/calendrier`;
}

function versRetour(retour: string, suite: string): never {
  const sep = retour.includes("?") ? "&" : "?";
  redirect(`${retour}${sep}${suite}`);
}

/**
 * « Changer la date » d'un sujet prévu (F156 L8). Administrateurs seulement (l'éditeur, accepté
 * par `requireAdmin`, est refusé ici). Un sujet à la fois ; l'écriture, le contrôle de date et le
 * journal sont dans `deplacerSujet`.
 */
export async function deplacerSujetPlan365Action(formData: FormData): Promise<void> {
  const session = await requireAdminWriteRateLimited("plan365-deplacer-sujet");
  // Next ajoute des champs `$ACTION_*` aux formulaires d'actions : ce ne sont pas des saisies.
  const brut = Object.fromEntries(
    [...formData.entries()].filter(([k]) => !k.startsWith("$ACTION")),
  );
  const retourSur = cheminRetour(typeof brut["retour"] === "string" ? brut["retour"] : "");
  if (session.role !== "super_admin" && session.role !== "admin") {
    versRetour(retourSur, `erreur=${encodeURIComponent("Réservé aux administrateurs")}`);
  }
  const lu = SchemaDeplacement.safeParse(brut);
  if (!lu.success) {
    // Aucun écho de la saisie : message fixe.
    versRetour(retourSur, `erreur=${encodeURIComponent("Date ou sujet invalide")}`);
  }
  const { id, jour } = lu.data;
  const retour = cheminRetour(lu.data.retour);
  const r = await deplacerSujet(id, jour, { userId: session.userId, email: session.email });
  if (!r.ok) versRetour(retour, `erreur=${encodeURIComponent(r.raison)}`);
  revalidatePath(retour.split("?")[0] ?? "/");
  // La page calendrier de la console lit le plan effectif : elle doit voir la nouvelle date.
  revalidatePath(cheminCalendrier(retour));
  versRetour(retour, "fait=deplace");
}
