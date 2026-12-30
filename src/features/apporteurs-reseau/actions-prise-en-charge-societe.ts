"use server";

// « Prise en charge par Axion IA » (contrat 2.8, art. 3.5) : la Société prend une entreprise en
// charge pour 60 jours, dans les mêmes bornes qu'un apporteur. Réservé aux ADMINISTRATEURS.
// Le refus ne révèle jamais qui occupe l'entreprise : « déjà prise », sans identité.

import { revalidatePath } from "next/cache";
import * as Sentry from "@sentry/nextjs";

import { auth } from "@/auth";
import { adminPath } from "@/lib/admin-path";
import { prisma } from "@/lib/prisma";
import { fromParisLocalInput } from "@/lib/calendar-grid";
import { sirenValide } from "@/lib/siret";

import type { EtatAction } from "./actions-presentations";
import { siretNet } from "./etablissement-presentation";
import { ConflitSerialisationError, MESSAGE_CONFLIT_SERIALISATION } from "./serialisation";
import {
  noterRendezVousAnnulePriseEnCharge,
  noterRendezVousPrisPriseEnCharge,
  noterRendezVousTenuPriseEnCharge,
  prendreEnCharge,
} from "./prise-en-charge-societe";
import { erreurNeutre } from "./nom-erreur-neutre";
import { finReserveVerification } from "./verifications-enregistrees";

const ROLES = new Set(["super_admin", "admin"]);

function texte(fd: FormData, cle: string): string {
  const v = fd.get(cle);
  return typeof v === "string" ? v.trim() : "";
}

export async function prendreEnChargeAction(_prev: EtatAction, fd: FormData): Promise<EtatAction> {
  const session = await auth();
  if (!session?.user?.id) return { etat: "erreur", message: "Session expirée : reconnectez-vous." };
  const role = (session.user as { role?: string }).role ?? "";
  if (!ROLES.has(role)) return { etat: "erreur", message: "Réservé aux administrateurs." };
  const siren = texte(fd, "siren").replace(/\s+/g, "");
  if (!sirenValide(siren)) return { etat: "erreur", message: "SIREN invalide (9 chiffres)." };
  const siretBrut = texte(fd, "siret");
  const siret = siretNet(siretBrut || null);
  if (siretBrut && !siret) return { etat: "erreur", message: "SIRET invalide (14 chiffres)." };
  if (siret && siret.slice(0, 9) !== siren)
    return { etat: "erreur", message: "Le SIRET n'appartient pas à ce SIREN." };
  const motif = texte(fd, "motif").slice(0, 1000) || null;
  try {
    const maintenant = new Date();
    const reserve = await finReserveVerification(siren, siret, maintenant);
    if (reserve)
      return {
        etat: "erreur",
        message: `Un apporteur a vérifié cette entreprise il y a moins de 30 jours : la Société ne peut pas la prendre en charge jusqu'au ${reserve.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" })} inclus (contrat, article 3.5).`,
      };
    const r = await prendreEnCharge(siren, siret, session.user.id, motif, maintenant);
    if (!r.ok) {
      return {
        etat: "erreur",
        message:
          r.motif === "occupee"
            ? "Cette entreprise est déjà prise : la Société ne peut pas la prendre en charge."
            : "Un apporteur en attente au premier rang dispose encore de quinze jours.",
      };
    }
    revalidatePath(adminPath("fr", "apporteurs/entreprises/file-attente"));
    // La prise en charge est écrite : un échec du journal ne la transforme jamais en « a échoué ».
    // Le motif libre n'est pas copié en clair dans le journal (identifiant et longueur seulement).
    try {
      await prisma.activityLog.create({
        data: {
          adminUserId: session.user.id,
          action: "prise_en_charge_societe",
          targetType: "prise_en_charge_societe",
          targetId: r.id,
          changes: { siren, siret, motifLongueur: motif?.length ?? 0 } as object,
        },
      });
    } catch (errJournal) {
      Sentry.captureException(erreurNeutre(errJournal, "apporteurs"), {
        tags: { action: "prise-en-charge-societe-journal" },
      });
    }
    return { etat: "ok", message: "Entreprise prise en charge par Axion-IA.com pour 60 jours." };
  } catch (err) {
    if (err instanceof ConflitSerialisationError)
      return { etat: "erreur", message: MESSAGE_CONFLIT_SERIALISATION };
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "prise-en-charge-societe" },
    });
    return { etat: "erreur", message: "La prise en charge a échoué. Réessayez dans un instant." };
  }
}

const IDENTIFIANT = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const MESSAGES_REFUS: Record<string, string> = {
  introuvable: "Prise en charge introuvable.",
  deja_protegee: "Cette prise en charge est déjà validée.",
  echue: "Cette prise en charge est échue.",
  deja_tenu: "Le rendez-vous a déjà eu lieu.",
  pris_avant_saisie: "Ce rendez-vous a été pris avant l'enregistrement.",
  reservation_terminee: "Les 60 jours sont passés : un rendez-vous ne peut plus être pris.",
  pris_dans_le_futur: "Un rendez-vous pris ne peut pas l'être dans le futur.",
  modifiee_entre_temps: "La prise en charge a changé entre-temps : rechargez la page.",
  pris_apres_reservation: "Les 60 jours sont passés : le rendez-vous ne peut plus être pris.",
  pas_de_rendez_vous_pris: "Aucun rendez-vous n'a été noté comme pris.",
  pas_encore_tenu: "Le rendez-vous n'a pas encore eu lieu.",
  tenu_avant_declaration: "Le rendez-vous a eu lieu avant la déclaration.",
  non_fixe_a_l_avance: "Le rendez-vous n'a pas été fixé à l'avance.",
  tenu_avant_prise: "Le rendez-vous est antérieur à sa prise.",
};

/** Garde commune : session admin et identifiant de prise en charge. */
async function gardeRendezVous(
  fd: FormData,
): Promise<{ erreur: EtatAction } | { adminId: string; id: string }> {
  const session = await auth();
  if (!session?.user?.id)
    return { erreur: { etat: "erreur", message: "Session expirée : reconnectez-vous." } };
  const role = (session.user as { role?: string }).role ?? "";
  if (!ROLES.has(role))
    return { erreur: { etat: "erreur", message: "Réservé aux administrateurs." } };
  const id = texte(fd, "id");
  if (!IDENTIFIANT.test(id))
    return { erreur: { etat: "erreur", message: "Prise en charge invalide." } };
  return { adminId: session.user.id, id };
}

/** Le rendez-vous vient d'être PRIS (écrit `rendezVousPrisAt` si on est dans les 60 jours). */
export async function rendezVousPrisPriseEnChargeAction(
  _prev: EtatAction,
  fd: FormData,
): Promise<EtatAction> {
  const g = await gardeRendezVous(fd);
  if ("erreur" in g) return g.erreur;
  try {
    const maintenant = new Date();
    const prisAt = dateSaisie(fd, "prisLe", maintenant);
    if (!prisAt) return { etat: "erreur", message: "Date de prise du rendez-vous illisible." };
    const r = await noterRendezVousPrisPriseEnCharge(g.id, prisAt, maintenant);
    if (!r.ok) return { etat: "erreur", message: MESSAGES_REFUS[r.motif] ?? "Refusé." };
    // L'écriture est faite : un échec du journal ne la transforme jamais en « a échoué ».
    try {
      await prisma.activityLog.create({
        data: {
          adminUserId: g.adminId,
          action: "prise_en_charge_rendez_vous_pris",
          targetType: "prise_en_charge_societe",
          targetId: g.id,
        },
      });
    } catch (errJournal) {
      Sentry.captureException(erreurNeutre(errJournal, "apporteurs"), {
        tags: { action: "prise-en-charge-rdv-pris-journal" },
      });
    }
    revalidatePath(adminPath("fr", "apporteurs/entreprises/file-attente"));
    return { etat: "ok", message: "Rendez-vous noté comme pris." };
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "prise-en-charge-rdv-pris" },
    });
    return { etat: "erreur", message: "L'enregistrement a échoué. Réessayez dans un instant." };
  }
}

/** Le rendez-vous a EU LIEU : valide la prise en charge (six mois à compter de la tenue). */
export async function rendezVousTenuPriseEnChargeAction(
  _prev: EtatAction,
  fd: FormData,
): Promise<EtatAction> {
  const g = await gardeRendezVous(fd);
  if ("erreur" in g) return g.erreur;
  try {
    const maintenant = new Date();
    const tenuAt = dateSaisie(fd, "tenuLe", maintenant);
    if (!tenuAt) return { etat: "erreur", message: "Date de tenue du rendez-vous illisible." };
    const r = await noterRendezVousTenuPriseEnCharge(g.id, tenuAt, maintenant);
    if (!r.ok) return { etat: "erreur", message: MESSAGES_REFUS[r.motif] ?? "Refusé." };
    // L'écriture est faite : un échec du journal ne la transforme jamais en « a échoué ».
    try {
      await prisma.activityLog.create({
        data: {
          adminUserId: g.adminId,
          action: "prise_en_charge_rendez_vous_tenu",
          targetType: "prise_en_charge_societe",
          targetId: g.id,
        },
      });
    } catch (errJournal) {
      Sentry.captureException(erreurNeutre(errJournal, "apporteurs"), {
        tags: { action: "prise-en-charge-rdv-tenu-journal" },
      });
    }
    revalidatePath(adminPath("fr", "apporteurs/entreprises/file-attente"));
    return { etat: "ok", message: "Rendez-vous tenu : prise en charge protégée six mois." };
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "prise-en-charge-rdv-tenu" },
    });
    return { etat: "erreur", message: "L'enregistrement a échoué. Réessayez dans un instant." };
  }
}

/**
 * « 2026-11-24T14:30 » (heure de Paris) → instant. Champ vide : `maintenant`. Illisible : `null`.
 * Les bornes (pas dans le futur, pas avant l'enregistrement, pas après les 60 jours) sont
 * contrôlées par le module.
 */
function dateSaisie(fd: FormData, cle: string, maintenant: Date): Date | null {
  const brut = texte(fd, cle);
  if (!brut) return maintenant;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(brut)) return null;
  const d = fromParisLocalInput(brut);
  return d && Number.isFinite(d.getTime()) ? d : null;
}

/** Le rendez-vous pris a été annulé ou n'a pas eu lieu : la prise en charge redevient ordinaire. */
export async function rendezVousAnnulePriseEnChargeAction(
  _prev: EtatAction,
  fd: FormData,
): Promise<EtatAction> {
  const g = await gardeRendezVous(fd);
  if ("erreur" in g) return g.erreur;
  try {
    const r = await noterRendezVousAnnulePriseEnCharge(g.id);
    if (!r.ok) return { etat: "erreur", message: MESSAGES_REFUS[r.motif] ?? "Refusé." };
    // L'écriture est faite : un échec du journal ne la transforme jamais en « a échoué ».
    try {
      await prisma.activityLog.create({
        data: {
          adminUserId: g.adminId,
          action: "prise_en_charge_rendez_vous_annule",
          targetType: "prise_en_charge_societe",
          targetId: g.id,
        },
      });
    } catch (errJournal) {
      Sentry.captureException(erreurNeutre(errJournal, "apporteurs"), {
        tags: { action: "prise-en-charge-rdv-annule-journal" },
      });
    }
    revalidatePath(adminPath("fr", "apporteurs/entreprises/file-attente"));
    return {
      etat: "ok",
      message: "Rendez-vous annulé : la prise en charge suit son cours normal.",
    };
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "prise-en-charge-rdv-annule" },
    });
    return { etat: "erreur", message: "L'enregistrement a échoué. Réessayez dans un instant." };
  }
}
