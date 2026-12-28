"use server";
// « Confirmer et lancer » (ou « reprendre ») depuis le récapitulatif. Seul export : une action gardée.
// Ordre : rôle, saisie, puis SOUS LE VERROU relecture et recalcul du récapitulatif (les chiffres à
// l'écran doivent être ceux d'aujourd'hui), jeton à usage unique, bascule. L'écran n'est jamais cru.

import * as Sentry from "@sentry/nextjs";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prefixeAdminAttendu } from "@/lib/prefixe-admin";
import { peutEcrire } from "@/server/auth/habilitations";
import { requireAdmin, type AdminSession } from "@/server/actions/content-gen/_auth";
import { traduireErreurAction } from "@/server/actions/content-gen/_roles";
import { logActivity } from "@/server/content-gen/shared/activity-log";
import {
  avecVerrouLancement,
  basculerLancement,
  basculerReprise,
  noterReprise,
  retirerAncienRepetable,
} from "@/server/content-gen/campaigns/lancement";
import { rafraichirCompteurs } from "../contrat-serveur";
import { lienConsole } from "../liens";
import { consommerJeton, MESSAGE_JETON_DEJA_PRIS, MESSAGE_PANNE_JETON } from "./garde-envoi";
import { lireLancement } from "./lire-lancer";

const REFUS_ROLE = "Votre rôle ne permet pas cette action.";
const CHIFFRES_CHANGES = "Les chiffres ont changé, vérifiez le récapitulatif.";
const ID = /^[A-Za-z0-9_-]{10,64}$/;
const NOMBRE = /^\d{1,9}(\.\d{1,4})?$/;

const FR_JOUR = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

interface Bascule {
  readonly nom: string;
  readonly statut: "running" | "scheduled";
  readonly rythmeDemande: number;
  readonly rythmeReel: number;
  readonly debutJour: string;
  readonly repetable: string | null;
  readonly pausedAt: Date | null;
}

export async function confirmerLancement(formData: FormData): Promise<void> {
  // Droits EN PREMIER : lancer dépense de l'argent. `peutEcrire` seul accepterait aussi la
  // secrétaire et la responsable qualité.
  let admin: AdminSession | null;
  try {
    admin = await requireAdmin();
  } catch {
    admin = null;
  }
  const prefixe = prefixeAdminAttendu();
  if (prefixe === null) return;
  const page = lienConsole(prefixe, "campagnes");
  if (!admin || !peutEcrire(admin.role)) {
    redirect(lienConsole(prefixe, "campagnes", { erreur: REFUS_ROLE }));
  }

  const texte = (cle: string): string => {
    const v = formData.get(cle);
    return typeof v === "string" ? v : "";
  };
  const id = texte("id");
  const statut = texte("statut");
  const rythmeAffiche = texte("rythmeAffiche");
  const restantAffiche = texte("restantAffiche");
  const maxAffiche = texte("maxAffiche");
  if (
    !ID.test(id) ||
    (statut !== "draft" && statut !== "paused") ||
    !NOMBRE.test(rythmeAffiche) ||
    (restantAffiche !== "" && !NOMBRE.test(restantAffiche)) ||
    (maxAffiche !== "" && !NOMBRE.test(maxAffiche))
  ) {
    redirect(
      lienConsole(prefixe, "campagnes", { erreur: "Demande invalide : rien n'a été fait." }),
    );
  }

  let erreur: string | null = null;
  let bascule: Bascule | undefined;
  try {
    erreur = await avecVerrouLancement(async (tx) => {
      const plan = await lireLancement(id, new Date(), tx);
      if (!plan.ok) return plan.message;
      const r = plan.recap;
      if (
        r.statut !== statut ||
        String(r.rythmeReel) !== rythmeAffiche ||
        String(r.restant ?? "") !== restantAffiche ||
        String(r.coutMaxUsd ?? "") !== maxAffiche ||
        (r.titresEmpreinte ?? "") !== texte("titresEmpreinte")
      ) {
        return CHIFFRES_CHANGES;
      }
      // Jeton consommé APRÈS les contrôles : un refus ne le brûle pas.
      const etat = await consommerJeton(texte("jeton"));
      if (etat === "panne") return MESSAGE_PANNE_JETON;
      if (etat !== "ok") return MESSAGE_JETON_DEJA_PRIS;
      const options = r.rythmeReel < r.rythmeDemande ? { rythme: r.rythmeReel } : {};
      const commun = {
        nom: r.nom,
        rythmeDemande: r.rythmeDemande,
        rythmeReel: r.rythmeReel,
        debutJour: r.debutJour,
      };
      if (r.statut === "draft") {
        const b = await basculerLancement(id, "draft", options);
        bascule = { ...commun, statut: b.statut, repetable: b.recurringSchedule, pausedAt: null };
      } else {
        const b = await basculerReprise(id, options);
        if (!b.ok) return b.message;
        bascule = { ...commun, statut: b.statut, repetable: null, pausedAt: b.pausedAt };
      }
      return null;
    });
  } catch (e) {
    Sentry.captureException(e, { tags: { area: "content-gen", action: "confirmerLancement" } });
    // La bascule est écrite hors transaction : si elle est faite, on journalise et on le dit.
    if (!bascule) erreur = traduireErreurAction(e);
  }

  if (!bascule) {
    revalidatePath(page);
    redirect(
      lienConsole(
        prefixe,
        "campagnes",
        { lancer: id, erreur: (erreur ?? "L'action n'a pas abouti.").slice(0, 300) },
        "lancer",
      ),
    );
  }

  await retirerAncienRepetable(id, bascule.repetable);
  const reprise = statut === "paused";
  if (reprise) await noterReprise(id, bascule.pausedAt, admin.email);
  await logActivity({
    session: admin,
    action: reprise ? "content-gen.campaign.resume" : "content-gen.campaign.launch",
    targetType: "CoverageCampaign",
    targetId: id,
    changes: {
      statut: bascule.statut,
      rythmeDemande: bascule.rythmeDemande,
      rythmeReel: bascule.rythmeReel,
    },
  });
  revalidatePath(page);
  rafraichirCompteurs();

  let fait =
    bascule.statut === "scheduled"
      ? `« ${bascule.nom} » est programmée : elle démarrera le ${FR_JOUR.format(new Date(`${bascule.debutJour}T12:00:00.000Z`))}.`
      : reprise
        ? `« ${bascule.nom} » a repris.`
        : `« ${bascule.nom} » est lancée.`;
  if (bascule.rythmeReel < bascule.rythmeDemande) {
    const debut = reprise ? "Reprise" : "Rythme réduit";
    fait += ` ${debut} à ${bascule.rythmeReel} articles par jour au lieu de ${bascule.rythmeDemande}, pour tenir dans le plafond et le budget.`;
  }
  redirect(lienConsole(prefixe, "campagnes", { fait: fait.slice(0, 300) }));
}
