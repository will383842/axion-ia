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
import {
  launchCampaign,
  pauseCampaign,
  resumeCampaign,
} from "@/server/actions/content-gen/coverage";
import { createCampaignFromWizard } from "@/server/actions/content-gen/campaign-wizard";
import { traduireErreurAction } from "@/server/actions/content-gen/_roles";
import { rafraichirCompteurs } from "../contrat-serveur";
import { lienCampagneAxion, lienConsole } from "../liens";
import { lireContexteNouvelle } from "./lire-nouvelle";
import {
  champsDepuisPaires,
  lireEntrees,
  planifierNouvelle,
  type ChampsBruts,
} from "./nouvelle-pure";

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

// ─── Nouvelle campagne (F159) ────────────────────────────────────────────────
// Trois boutons du récapitulatif : lancer, garder en brouillon, affiner dans l'assistant complet.
// L'action RECALCULE tout à partir des 5 champs (thème, familles, nombre, rythme, début) : aucune
// valeur du récapitulatif n'est crue. Les deux campagnes (Guides + Villes) sont d'abord créées en
// BROUILLON (aucune dépense) ; seulement si les deux existent, chacune est lancée.

type ModeNouvelle = "lancer" | "brouillon" | "affiner";

function paramsRetour(c: ChampsBruts): Record<string, string | undefined> {
  return {
    nouvelle: "1",
    theme: c.theme,
    famille: undefined,
    region: c.region,
    nombre: c.nombre,
    rythme: c.rythme,
    debut: c.debut,
  };
}

/** Retour sur le formulaire, rempli comme avant, avec le message d'erreur. */
function versFormulaire(prefixe: string, c: ChampsBruts, erreur: string): never {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(paramsRetour(c))) if (v) q.set(k, v);
  for (const f of c.famille ?? []) q.append("famille", f);
  q.set("erreur", erreur.slice(0, 300));
  redirect(`${lienConsole(prefixe, "campagnes")}?${q.toString()}#nouvelle`);
}

async function creerNouvelle(formData: FormData, mode: ModeNouvelle): Promise<void> {
  const prefixe = prefixeAdminAttendu();
  if (prefixe === null) return;
  const session = (await auth()) as { user?: { role?: string | null } | null } | null;
  if (!peutEcrire(session?.user?.role ?? null)) {
    redirect(
      lienConsole(prefixe, "campagnes", { erreur: "Votre rôle ne permet pas cette action." }),
    );
  }
  const champs = champsDepuisPaires(formData.entries());
  const maintenant = new Date();
  const lecture = lireEntrees(champs, maintenant);
  if (!lecture.ok) versFormulaire(prefixe, champs, lecture.erreurs.join(" "));
  const entrees = lecture.entrees;

  let erreur: string | undefined;
  let message: string | undefined;
  let ouvrir: string | undefined;
  try {
    const plan = planifierNouvelle(entrees, await lireContexteNouvelle(maintenant));
    if (!plan.ok) {
      erreur = plan.message;
    } else {
      const ids: string[] = [];
      for (const c of plan.campagnes) {
        const r = await createCampaignFromWizard({ ...c.input, action: "draft" }).catch(
          (e: unknown) => ({ ok: false as const, message: traduireErreurAction(e) }),
        );
        if (!r.ok) {
          erreur =
            ids.length > 0
              ? `Une seule des deux campagnes a été créée, rien n'est lancé : elle reste en brouillon. ${r.message}`
              : r.message;
          break;
        }
        ids.push(r.campaignId);
      }
      if (erreur === undefined) {
        if (mode === "lancer") {
          let lancees = 0;
          for (const id of ids) {
            try {
              await launchCampaign(id, "draft");
              lancees += 1;
            } catch (e) {
              erreur = `${lancees} campagne${lancees > 1 ? "s" : ""} sur ${ids.length} lancée${lancees > 1 ? "s" : ""} : ${traduireErreurAction(e)} Le reste est en brouillon, dans Campagnes.`;
              break;
            }
          }
          if (erreur === undefined) {
            message = `${ids.length > 1 ? "Deux campagnes lancées" : "Campagne lancée"} : ${plan.recap.resume}.`;
          }
        } else if (mode === "affiner") {
          ouvrir = lienCampagneAxion(prefixe, ids[0]!);
        } else {
          message = `${ids.length > 1 ? "Deux brouillons créés" : "Brouillon créé"} : rien n'est lancé.`;
        }
      }
    }
  } catch (e) {
    erreur = traduireErreurAction(e);
  }
  revalidatePath(lienConsole(prefixe, "campagnes"));
  rafraichirCompteurs();
  if (erreur) versFormulaire(prefixe, champs, erreur);
  redirect(ouvrir ?? lienConsole(prefixe, "campagnes", { fait: message }));
}

export async function lancerNouvelleCampagne(formData: FormData): Promise<void> {
  await creerNouvelle(formData, "lancer");
}

export async function brouillonNouvelleCampagne(formData: FormData): Promise<void> {
  await creerNouvelle(formData, "brouillon");
}

/** Crée le brouillon puis ouvre la campagne dans l'assistant complet (la première, si deux). */
export async function affinerNouvelleCampagne(formData: FormData): Promise<void> {
  await creerNouvelle(formData, "affiner");
}
