"use server";
// Enveloppes minces autour des actions existantes `pauseCampaign` / `resumeCampaign`
// (lot L4 de F156). Aucune logique d'écriture nouvelle : on contrôle le rôle, on appelle
// l'action, on rafraîchit, puis on revient sur la page (ou sur la fiche). Un refus ou une erreur revient
// dans `?erreur=` et la page l'affiche (rien n'est jeté en silence).

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { prefixeAdminAttendu } from "@/lib/prefixe-admin";
import { peutEcrire } from "@/server/auth/habilitations";
import { pauseCampaign, resumeCampaign } from "@/server/actions/content-gen/coverage";
import { requireAdmin, type AdminSession } from "@/server/actions/content-gen/_auth";
import { logActivity } from "@/server/content-gen/shared/activity-log";
import {
  avecVerrouLancement,
  basculerLancement,
  retirerAncienRepetable,
  type Tx,
} from "@/server/content-gen/campaigns/lancement";
import {
  journalConfirmation,
  jugerConfirmation,
  lireReponseConfirmation,
  messageConfirmation,
  type ReponseConfirmation,
} from "@/server/content-gen/campaigns/confirmation-depense";
import { createCampaignFromWizard } from "@/server/actions/content-gen/campaign-wizard";
import { traduireErreurAction } from "@/server/actions/content-gen/_roles";
import { rafraichirCompteurs } from "../contrat-serveur";
import { lienCampagne, lienConsole } from "../liens";
import {
  campagneDejaCreee,
  consommerJeton,
  MESSAGE_JETON_DEJA_PRIS,
  MESSAGE_PANNE_JETON,
} from "./garde-envoi";
import { lireContexteNouvelle } from "./lire-nouvelle";
import {
  assainirChamps,
  champsDepuisPaires,
  lireEntrees,
  planifierNouvelle,
  type ChampsBruts,
  type EntreesNouvelle,
  type Plan,
} from "./nouvelle-pure";

type Retour = { ok: boolean; message?: string; confirmation?: unknown };

async function appliquer(
  formData: FormData,
  action: (id: string) => Promise<Retour>,
): Promise<void> {
  const prefixe = prefixeAdminAttendu();
  if (prefixe === null) return;
  const session = (await auth()) as { user?: { role?: string | null } | null } | null;
  // Appel refusé : aucune redirection, elle révélerait le préfixe de la console.
  if (!peutEcrire(session?.user?.role ?? null)) return;
  const id = formData.get("id");
  if (typeof id !== "string" || id === "") return;
  // Une action faite sur la fiche revient sur la fiche.
  const fiche = formData.get("retour") === "fiche";
  const retour = (q?: Record<string, string>): string =>
    fiche ? lienCampagne(prefixe, id, q) : lienConsole(prefixe, "campagnes", q);
  const page = retour();
  let erreur: string | undefined;
  let fait: string | undefined;
  let aConfirmer = false;
  try {
    const r = await action(id);
    aConfirmer = !r.ok && r.confirmation != null;
    if (!r.ok) erreur = r.message ?? "L'action n'a pas abouti.";
    else fait = r.message;
  } catch (e) {
    erreur = traduireErreurAction(e);
  }
  revalidatePath(lienConsole(prefixe, "campagnes"));
  if (fiche) revalidatePath(page);
  rafraichirCompteurs();
  // Dépense à confirmer : le récapitulatif montre les montants et la case à cocher.
  if (aConfirmer) redirect(lienConsole(prefixe, "campagnes", { lancer: id }, "lancer"));
  if (erreur) redirect(retour({ erreur: erreur.slice(0, 300) }));
  redirect(fait ? retour({ fait }) : page);
}

export async function mettreEnPause(formData: FormData): Promise<void> {
  await appliquer(formData, pauseCampaign);
}

export async function reprendre(formData: FormData): Promise<void> {
  await appliquer(formData, resumeCampaign);
}

// ─── Nouvelle campagne (F159) ────────────────────────────────────────────────
// Trois boutons du récapitulatif : lancer, garder en brouillon, créer le brouillon et l'ouvrir.
// L'action RECALCULE tout à partir des 5 champs (thème, familles, nombre, rythme, début) : aucune
// valeur du récapitulatif n'est crue. Les deux campagnes (Guides + Villes) sont d'abord créées en
// BROUILLON (aucune dépense) ; seulement si les deux existent, chacune est lancée.

type ModeNouvelle = "lancer" | "brouillon" | "affiner";

/** Un montant tel que le récapitulatif l'écrit : ni vide, ni « Infinity », ni « 1e9 ». */
const MONTANT = /^\d{1,12}(\.\d+)?$/;

const JOUR_LONG = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

/**
 * Vrai si le maximum d'aujourd'hui dépasse celui que l'écran montrait (avertissement ou non).
 * Pour lancer, un montant absent ou illisible se redemande aussi : rien n'aurait été comparé.
 */
function totalPlusEleve(
  maxAffiche: string | undefined,
  coutMaxUsd: number,
  mode: ModeNouvelle,
): boolean {
  if (mode === "lancer" && !MONTANT.test(maxAffiche ?? "")) return true;
  return maxAffiche !== undefined && !(coutMaxUsd <= Number(maxAffiche));
}

function versFormulaire(prefixe: string, c: ChampsBruts, erreur: string, recap = false): never {
  // Valeurs recopiées dans l'URL : bornées et revalidées par liste blanche (jamais le brut).
  const sur = assainirChamps(c);
  const q = new URLSearchParams({ nouvelle: "1" });
  if (recap) q.set("recap", "1");
  for (const k of ["theme", "region", "nombre", "rythme", "debut"] as const) {
    const v = sur[k];
    if (v) q.set(k, v);
  }
  for (const f of sur.famille ?? []) q.append("famille", f);
  q.set("erreur", erreur.slice(0, 300));
  redirect(`${lienConsole(prefixe, "campagnes")}?${q.toString()}#nouvelle`);
}

interface SortieEcriture {
  erreur?: string | undefined;
  message?: string | undefined;
  ouvrir?: string | undefined;
  revoirRecap?: boolean;
}

/** Tout ce qui écrit : sous le verrou global de `creerNouvelle`. */
async function ecrireNouvelle(
  tx: Tx,
  entrees: EntreesNouvelle,
  planVu: Extract<Plan, { ok: true }>,
  mode: ModeNouvelle,
  jeton: string | undefined,
  prefixe: string,
  maintenant: Date,
  ecrites: string[],
  repetables: Array<readonly [string, string | null]>,
  admin: AdminSession,
  reponse: ReponseConfirmation,
  maxAffiche: string | undefined,
): Promise<SortieEcriture> {
  // Contexte relu SOUS le verrou, dans la transaction : un lancement concurrent a pu consommer le
  // reste du plafond ou du budget depuis le plan montré. Le plan est refait ; s'il est refusé, ou si
  // le rythme réel n'est plus celui que l'écran a montré, on ne crée rien.
  const ctxFrais = await lireContexteNouvelle(maintenant, tx);
  const plan = planifierNouvelle(entrees, ctxFrais, { lancer: mode === "lancer" });
  if (!plan.ok) return { erreur: plan.message };
  if (
    plan.recap.rythmeReel !== planVu.recap.rythmeReel ||
    plan.recap.relectureObligatoire !== planVu.recap.relectureObligatoire
  ) {
    return { erreur: "Les chiffres ont changé, vérifiez le récapitulatif." };
  }
  // Les villes se sont épuisées entre-temps : on ne crée pas en silence une autre campagne.
  if (
    plan.recap.guidesSeuls !== planVu.recap.guidesSeuls ||
    totalPlusEleve(maxAffiche, plan.recap.coutMaxUsd, mode)
  ) {
    return { erreur: "Les chiffres ont changé, vérifiez le récapitulatif.", revoirRecap: true };
  }
  if (mode === "lancer") {
    const verdict = jugerConfirmation(plan.recap.avertissement, reponse);
    if (verdict !== "ok") return { erreur: messageConfirmation(verdict), revoirRecap: true };
  }
  const etatJeton = await consommerJeton(jeton);
  if (etatJeton === "panne" && mode === "lancer") {
    return { erreur: MESSAGE_PANNE_JETON };
  }
  if (etatJeton === "absent" || etatJeton === "deja") {
    return { erreur: MESSAGE_JETON_DEJA_PRIS };
  }
  if (
    await campagneDejaCreee(
      tx,
      plan.campagnes.map((c) => c.input),
      maintenant,
    )
  ) {
    return {
      erreur:
        "Une campagne du même nom et de la même date de début vient d'être créée : rien n'a été recréé. Vérifiez la liste des campagnes.",
    };
  }
  const ids: string[] = [];
  for (const c of plan.campagnes) {
    const r = await createCampaignFromWizard({ ...c.input, action: "draft" }).catch(
      (e: unknown) => ({ ok: false as const, message: traduireErreurAction(e) }),
    );
    if (!r.ok) {
      return {
        erreur:
          ids.length > 0
            ? `Une seule des deux campagnes a été créée, rien n'est lancé : elle reste en brouillon. ${r.message}`
            : r.message,
      };
    }
    ids.push(r.campaignId);
    ecrites.push(r.campaignId);
  }
  if (mode === "affiner") return { ouvrir: lienCampagne(prefixe, ids[0]!) };
  if (mode !== "lancer") {
    return {
      message: `${ids.length > 1 ? "Deux brouillons créés" : "Brouillon créé"} : rien n'est lancé.`,
    };
  }
  const lancees: string[] = [];
  let programmees = 0;
  for (const id of ids) {
    try {
      // Déjà sous verrou et déjà contrôlé : le cœur, pas `launchCampaign` (qui reprendrait le
      // verrou). La garde de rôle de `launchCampaign` est faite par l'appelant (`admin`).
      const bascule = await basculerLancement(id, "draft");
      lancees.push(id);
      if (bascule.statut === "scheduled") programmees += 1;
      repetables.push([id, bascule.recurringSchedule]);
      await logActivity({
        session: admin,
        action: "content-gen.campaign.launch",
        targetType: "CoverageCampaign",
        targetId: id,
        changes: {
          recurringSchedule: bascule.recurringSchedule,
          statut: bascule.statut,
          ...journalConfirmation(plan.recap.avertissement),
        },
      });
    } catch (e) {
      const raison = traduireErreurAction(e);
      // Lancement partiel : ce qui est parti est remis en pause, et on le dit.
      const pausees: string[] = [];
      for (const dejaLance of lancees) {
        try {
          const p = await pauseCampaign(dejaLance);
          if (p.ok) pausees.push(dejaLance);
        } catch {
          /* signalé plus bas */
        }
      }
      const reste = lancees.length - pausees.length;
      return {
        erreur:
          lancees.length === 0
            ? `Aucune campagne lancée : ${raison} Les brouillons sont dans Campagnes.`
            : `Une seule des deux campagnes avait démarré : ${raison} ${
                reste === 0
                  ? "Elle a été remise en pause"
                  : "Elle n'a PAS pu être remise en pause : mettez-la en pause à la main"
              }, l'autre reste en brouillon, dans Campagnes.`,
      };
    }
  }
  // Début futur : la campagne est programmée, rien ne s'écrit avant ce jour.
  if (programmees === ids.length) {
    const jour = JOUR_LONG.format(new Date(`${plan.recap.debutJour}T12:00:00.000Z`));
    return {
      message: `${ids.length > 1 ? "Deux campagnes programmées" : "Campagne programmée"}, début le ${jour} : ${plan.recap.resume}.`,
    };
  }
  return {
    message: `${ids.length > 1 ? "Deux campagnes lancées" : "Campagne lancée"} : ${plan.recap.resume}.`,
  };
}

/** État réel (relu en base) des campagnes créées par une demande qui a échoué en route. */
async function etatReel(ids: ReadonlyArray<string>): Promise<string> {
  try {
    const lignes = await prisma.coverageCampaign.findMany({
      where: { id: { in: [...ids] } },
      select: { name: true, status: true },
    });
    if (lignes.length === 0) return "Aucune campagne n'existe en base pour cette demande.";
    return `État réel en base : ${lignes.map((l) => `« ${l.name} » (${l.status})`).join(", ")}. Vérifiez la liste des campagnes.`;
  } catch {
    return "L'état réel des campagnes n'a pas pu être relu : vérifiez la liste des campagnes.";
  }
}

async function creerNouvelle(formData: FormData, mode: ModeNouvelle): Promise<void> {
  const prefixe = prefixeAdminAttendu();
  if (prefixe === null) return;
  // Droits AVANT toute lecture, pour les trois boutons (créer un brouillon exige déjà ce rôle).
  // Appel refusé : aucune redirection, elle révélerait le préfixe de la console.
  const session = (await auth()) as { user?: { role?: string | null } | null } | null;
  if (!peutEcrire(session?.user?.role ?? null)) return;
  const champs = champsDepuisPaires(formData.entries());
  let admin: AdminSession;
  try {
    admin = await requireAdmin();
  } catch (e) {
    // Compte de la console (il a passé `peutEcrire`) : le refus est dit, rien n'est lu ni écrit.
    versFormulaire(prefixe, champs, traduireErreurAction(e));
  }
  const reponse = lireReponseConfirmation(formData);
  const maintenant = new Date();
  const lecture = lireEntrees(champs, maintenant);
  if (!lecture.ok) versFormulaire(prefixe, champs, lecture.erreurs.join(" "));
  const entrees = lecture.entrees;

  let erreur: string | undefined;
  let message: string | undefined;
  let ouvrir: string | undefined;
  let revoirRecap = false;
  const ecrites: string[] = [];
  const repetables: Array<readonly [string, string | null]> = [];
  try {
    const plan = planifierNouvelle(entrees, await lireContexteNouvelle(maintenant), {
      lancer: mode === "lancer",
    });
    if (!plan.ok) {
      erreur = plan.message;
    } else if (
      (champs.rythmeAffiche !== undefined &&
        champs.rythmeAffiche !== String(plan.recap.rythmeReel)) ||
      (champs.relectureAffiche !== undefined &&
        champs.relectureAffiche !== (plan.recap.relectureObligatoire ? "1" : "0")) ||
      (champs.guidesSeulsAffiche !== undefined &&
        champs.guidesSeulsAffiche !== (plan.recap.guidesSeuls ? "1" : "0")) ||
      totalPlusEleve(champs.maxAffiche, plan.recap.coutMaxUsd, mode)
    ) {
      erreur = "Les chiffres ont changé, vérifiez le récapitulatif.";
      revoirRecap = true;
    } else if (mode === "lancer" && jugerConfirmation(plan.recap.avertissement, reponse) !== "ok") {
      const verdict = jugerConfirmation(plan.recap.avertissement, reponse);
      erreur = messageConfirmation(verdict === "changee" ? "changee" : "manquante");
      revoirRecap = true;
    } else {
      // Verrou GLOBAL (deux onglets, deux admins) : doublons, budget et lancements se suivent un par
      // un. Les lectures se font dans la transaction (même connexion que le verrou).
      let faite: SortieEcriture | undefined;
      const sortie = await avecVerrouLancement(async (tx) => {
        faite = await ecrireNouvelle(
          tx,
          entrees,
          plan,
          mode,
          champs.jeton,
          prefixe,
          maintenant,
          ecrites,
          repetables,
          admin,
          reponse,
          champs.maxAffiche,
        );
        return faite;
      }).catch((e: unknown) => {
        // Les écritures passent hors transaction : si tout est fait et réussi, on le dit.
        if (faite && !faite.erreur) return faite;
        throw e;
      });
      revoirRecap = sortie.revoirRecap ?? false;
      erreur = sortie.erreur;
      message = sortie.message;
      ouvrir = sortie.ouvrir;
    }
  } catch (e) {
    erreur = traduireErreurAction(e);
    // Erreur APRÈS des écritures (délai de la transaction, connexion perdue) : on ne devine pas,
    // on relit l'état réel des campagnes créées avant de l'écrire à l'écran.
    if (ecrites.length > 0) erreur = `${erreur} ${await etatReel(ecrites)}`;
  }
  // Hors transaction : la file ne doit pas tenir le verrou.
  for (const [id, recurrence] of repetables) await retirerAncienRepetable(id, recurrence);
  revalidatePath(lienConsole(prefixe, "campagnes"));
  rafraichirCompteurs();
  if (erreur) versFormulaire(prefixe, champs, erreur, revoirRecap);
  redirect(ouvrir ?? lienConsole(prefixe, "campagnes", { fait: message }));
}

export async function lancerNouvelleCampagne(formData: FormData): Promise<void> {
  await creerNouvelle(formData, "lancer");
}

export async function brouillonNouvelleCampagne(formData: FormData): Promise<void> {
  await creerNouvelle(formData, "brouillon");
}

/** Crée le brouillon puis ouvre sa fiche (la première, si deux). */
export async function affinerNouvelleCampagne(formData: FormData): Promise<void> {
  await creerNouvelle(formData, "affiner");
}
