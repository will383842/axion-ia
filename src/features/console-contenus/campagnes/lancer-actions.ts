"use server";
// « Confirmer et lancer » (ou « reprendre ») depuis le récapitulatif. Seul export : une action gardée.
// Ordre : rôle, saisie, puis SOUS LE VERROU relecture et recalcul du récapitulatif (les chiffres à
// l'écran doivent être ceux d'aujourd'hui), jeton à usage unique, bascule. L'écran n'est jamais cru.

import * as Sentry from "@sentry/nextjs";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prefixeAdminAttendu } from "@/lib/prefixe-admin";
import { prisma } from "@/lib/prisma";
import { peutEcrire } from "@/server/auth/habilitations";
import { requireAdmin, type AdminSession } from "@/server/actions/content-gen/_auth";
import { traduireErreurAction } from "@/server/actions/content-gen/_roles";
import { logActivity } from "@/server/content-gen/shared/activity-log";
import { remettreEnFileReportes } from "@/server/content-gen/campaigns/reprise-reportes";
import {
  journalConfirmation,
  jugerConfirmation,
  lireReponseConfirmation,
  messageConfirmation,
  type AvertissementDepense,
} from "@/server/content-gen/campaigns/confirmation-depense";
import {
  avecVerrouLancement,
  basculerLancement,
  basculerReprise,
  noterReprise,
  retirerAncienRepetable,
} from "@/server/content-gen/campaigns/lancement";
import { rafraichirCompteurs } from "../contrat-serveur";
import { lienConsole } from "../liens";
import { consommerJeton, MESSAGE_JETON_DEJA_PRIS } from "./garde-envoi";
import { garderSaisie, garderSaisieNavigateur } from "./garde-saisie";
import { lireLancement } from "./lire-lancer";
import { decouperTitres, empreinteTitres } from "./titres-pure";

const CHIFFRES_CHANGES = "Les chiffres ont changé, vérifiez le récapitulatif.";
const ENREGISTRER_DABORD = "Enregistrez d'abord vos titres : rien n'a été lancé.";
const PANNE_LANCEMENT =
  "Le lancement ne répond pas pour le moment : rien n'a été lancé. Réessayez dans quelques minutes.";
const SAISIE_PERDUE =
  "Vos titres tapés n'ont pas pu être gardés : la zone montre la liste enregistrée.";
const ID = /^[A-Za-z0-9_-]{10,64}$/;
const NOMBRE = /^\d{1,9}(\.\d{1,4})?$/;
const OUI_NON = /^[01]$/;
const JOUR = /^\d{4}-\d{2}-\d{2}$/;
const INSTANT = /^\d{4}-\d{2}-\d{2}T[\d:.]{8,12}Z$/;
const ETAT_ILLISIBLE =
  "L'état réel de la campagne n'a pas pu être relu : vérifiez la liste des campagnes.";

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
  // Appel refusé : aucune redirection, elle révélerait le préfixe de la console.
  if (prefixe === null || !admin || !peutEcrire(admin.role)) return;
  const page = lienConsole(prefixe, "campagnes");

  const texte = (cle: string): string => {
    const v = formData.get(cle);
    return typeof v === "string" ? v : "";
  };
  const id = texte("id");
  const statut = texte("statut");
  const rythmeAffiche = texte("rythmeAffiche");
  const restantAffiche = texte("restantAffiche");
  const maxAffiche = texte("maxAffiche");
  const coutAffiche = texte("coutAffiche");
  const relectureAffiche = texte("relectureAffiche");
  const departAffiche = texte("departAffiche");
  const debutAffiche = texte("debutAffiche");
  const pauseAffiche = texte("pauseAffiche");
  const reponse = lireReponseConfirmation(formData);
  if (
    !ID.test(id) ||
    (statut !== "draft" && statut !== "paused" && statut !== "scheduled") ||
    !NOMBRE.test(rythmeAffiche) ||
    (restantAffiche !== "" && !NOMBRE.test(restantAffiche)) ||
    (maxAffiche !== "" && !NOMBRE.test(maxAffiche)) ||
    !NOMBRE.test(coutAffiche) ||
    !OUI_NON.test(relectureAffiche) ||
    !OUI_NON.test(departAffiche) ||
    !JOUR.test(debutAffiche) ||
    (pauseAffiche !== "" && !INSTANT.test(pauseAffiche))
  ) {
    redirect(
      lienConsole(prefixe, "campagnes", { erreur: "Demande invalide : rien n'a été fait." }),
    );
  }

  // Présente seulement pour un brouillon à titres : ce qui est tapé dans la zone.
  const zoneSaisie = formData.get("titres");
  const zone = typeof zoneSaisie === "string" ? zoneSaisie : null;

  let erreur: string | null = null;
  let bascule: Bascule | undefined;
  // Posé juste avant l'écriture : si elle lève, on relit l'état réel au lieu d'annoncer un échec.
  let tentee: Omit<Bascule, "statut" | "repetable"> | undefined;
  let confirme: AvertissementDepense | null = null;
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
        String(r.coutMaxParContenuUsd) !== coutAffiche ||
        (r.relectureObligatoire ? "1" : "0") !== relectureAffiche ||
        (r.departImmediat ? "1" : "0") !== departAffiche ||
        // Départ immédiat : le jour n'est pas comparé, un clic après minuit reste valable.
        (!r.departImmediat && r.debutJour !== debutAffiche) ||
        r.pauseDepuis !== pauseAffiche ||
        (r.titresEmpreinte ?? "") !== texte("titresEmpreinte")
      ) {
        return CHIFFRES_CHANGES;
      }
      // Zone de titres modifiée mais non enregistrée : la liste enregistrée ne part pas.
      if (zone !== null && empreinteTitres(decouperTitres(zone)) !== (r.titresEmpreinte ?? "")) {
        return ENREGISTRER_DABORD;
      }
      // La case manque ou les montants ont changé : on redemande, rien n'est fait.
      const verdict = jugerConfirmation(r.avertissement, reponse);
      if (verdict !== "ok") return messageConfirmation(verdict);
      confirme = r.avertissement;
      // Jeton consommé APRÈS les contrôles : un refus ne le brûle pas.
      const etat = await consommerJeton(texte("jeton"));
      if (etat === "panne") return PANNE_LANCEMENT;
      if (etat !== "ok") return MESSAGE_JETON_DEJA_PRIS;
      const options = r.rythmeReel < r.rythmeDemande ? { rythme: r.rythmeReel } : {};
      const commun = {
        nom: r.nom,
        rythmeDemande: r.rythmeDemande,
        rythmeReel: r.rythmeReel,
        debutJour: r.debutJour,
      };
      tentee = { ...commun, pausedAt: r.pauseDepuis ? new Date(r.pauseDepuis) : null };
      if (r.statut !== "paused") {
        const b = await basculerLancement(id, r.statut, options);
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
    if (!bascule) {
      erreur = traduireErreurAction(e);
      // « campaign_changed » : rien n'a été écrit par cette demande.
      if (tentee && !(e instanceof Error && e.message === "campaign_changed")) {
        try {
          const reel = await prisma.coverageCampaign.findUnique({
            where: { id },
            select: { status: true, recurringSchedule: true },
          });
          // Déjà programmée avant la demande : seul « en cours » prouve qu'elle a démarré.
          if (
            reel &&
            (reel.status === "running" || (reel.status === "scheduled" && statut !== "scheduled"))
          ) {
            bascule = { ...tentee, statut: reel.status, repetable: reel.recurringSchedule };
          }
        } catch {
          erreur = `${erreur} ${ETAT_ILLISIBLE}`;
        }
      }
    }
  }

  if (!bascule) {
    let message = erreur ?? "L'action n'a pas abouti.";
    let saisie: "1" | "navigateur" | undefined;
    if (zone !== null) {
      if (await garderSaisie(admin.userId, id, zone)) saisie = "1";
      else if (await garderSaisieNavigateur(admin.userId, id, zone)) saisie = "navigateur";
      else message = `${message.slice(0, 200)} ${SAISIE_PERDUE}`;
    }
    revalidatePath(page);
    redirect(
      lienConsole(
        prefixe,
        "campagnes",
        {
          lancer: id,
          erreur: message.slice(0, 300),
          ...(saisie ? { saisie } : {}),
        },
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
      ...journalConfirmation(confirme),
    },
  });
  // La pause avait retiré de la file les articles reportés pour budget : ils y reviennent. Après la
  // trace et le journal, écrits même si la file tarde.
  if (reprise && bascule.statut === "running") await remettreEnFileReportes(id);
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
    fait += ` ${debut} à ${bascule.rythmeReel} articles par jour au lieu de ${bascule.rythmeDemande}, pour tenir dans le plafond commun.`;
  }
  redirect(lienConsole(prefixe, "campagnes", { fait: fait.slice(0, 300) }));
}
