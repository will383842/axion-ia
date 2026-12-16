// Server Actions de la page « Réglages des avis » (console, super_admin seulement).

"use server";

import { ecrireReglagePublication } from "./publication";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { adminPath } from "@/lib/admin-path";
import { appliquerAffichage } from "./affichage-effets";
import { CLE_INTERRUPTEUR_REFUS } from "./envoi-avis";
import { CLE_LIEN_GOOGLE_AVIS, validerLienGoogle } from "./interrupteur";

export type EtatReglagesAvis = { ok: true; message: string } | { ok: false; error: string };

async function exigerSuperAdmin(): Promise<{ userId: string; email: string } | null> {
  const session = await auth();
  const user = session?.user as { id?: string; email?: string | null; role?: string } | undefined;
  if (!user?.id || !user.email || user.role !== "super_admin") return null;
  return { userId: user.id, email: user.email };
}

const MOT_ALLUMER = "ALLUMER";
const MOT_ETEINDRE = "ETEINDRE";

/** Allume ou éteint tous les avis. Confirmation : saisir le mot demandé. */
export async function basculerAffichageAvisAction(
  _prev: EtatReglagesAvis | undefined,
  fd: FormData,
): Promise<EtatReglagesAvis> {
  const session = await exigerSuperAdmin();
  if (!session) return { ok: false, error: "Seul un super administrateur peut faire cela." };

  const actif = fd.get("actif") === "true";
  const saisi = String(fd.get("confirmation") ?? "")
    .trim()
    .toUpperCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
  if (saisi !== (actif ? MOT_ALLUMER : MOT_ETEINDRE)) {
    return {
      ok: false,
      error: `Pour confirmer, tapez le mot « ${actif ? MOT_ALLUMER : "ÉTEINDRE"} ».`,
    };
  }

  try {
    const r = await appliquerAffichage(actif, session);
    revalidatePath(adminPath("fr", "avis/reglages"));
    const delai = "Effectif sur le site sous environ 1 minute ; e-mails sous 1 minute.";
    return {
      ok: true,
      message:
        (actif ? "Les avis sont allumés. " : "Les avis sont éteints. ") +
        delai +
        (r.erreurs.length
          ? " Attention : une étape de mise à jour a échoué, vérifiez le site."
          : ""),
    };
  } catch {
    return { ok: false, error: "L'enregistrement a échoué. Rien n'a changé." };
  }
}

/** Enregistre le lien d'avis de la fiche Google (vide = pas de bouton). */
export async function enregistrerLienGoogleAction(
  _prev: EtatReglagesAvis | undefined,
  fd: FormData,
): Promise<EtatReglagesAvis> {
  const session = await exigerSuperAdmin();
  if (!session) return { ok: false, error: "Seul un super administrateur peut faire cela." };

  const url = validerLienGoogle(String(fd.get("url") ?? ""));
  if (url === null) {
    return { ok: false, error: "Le lien doit être une adresse complète commençant par https://" };
  }
  try {
    await prisma.siteSetting.upsert({
      where: { key: CLE_LIEN_GOOGLE_AVIS },
      create: { key: CLE_LIEN_GOOGLE_AVIS, value: { url }, category: "general" },
      update: { value: { url } },
    });
    try {
      await prisma.activityLog.create({
        data: {
          adminUserId: session.userId,
          action: "avis.lienGoogle.modifie",
          targetType: "site_setting",
          changes: { url },
        },
      });
    } catch {
      // le journal ne doit jamais empêcher l'enregistrement
    }
    revalidatePath(adminPath("fr", "avis/reglages"));
    return {
      ok: true,
      message: url ? "Lien enregistré." : "Lien retiré : le bouton Google est absent.",
    };
  } catch {
    return { ok: false, error: "L'enregistrement a échoué." };
  }
}

/**
 * Allume ou éteint l'e-mail qui informe l'auteur d'un avis REFUSÉ (`avis.refus.notifier`).
 *
 * 🔴 L13 : cet interrupteur existait, éteint par défaut, sans AUCUN écran pour le changer — alors
 * que la fiche d'un avis annonce « Motif du refus (lu par l'auteur, par e-mail) ». Un refus
 * n'informait donc jamais personne. Il se pilote maintenant ici, comme le reste.
 */
export async function basculerNotificationRefusAction(
  _prev: EtatReglagesAvis | undefined,
  fd: FormData,
): Promise<EtatReglagesAvis> {
  const session = await exigerSuperAdmin();
  if (!session) return { ok: false, error: "Seul un super administrateur peut faire cela." };
  const actif = fd.get("actif") === "true";
  try {
    await prisma.siteSetting.upsert({
      where: { key: CLE_INTERRUPTEUR_REFUS },
      create: {
        key: CLE_INTERRUPTEUR_REFUS,
        value: actif,
        category: "general",
        description: "Informer par e-mail l'auteur d'un avis refusé — chantier Avis.",
        updatedByAdminId: session.userId,
      },
      update: { value: actif, updatedByAdminId: session.userId },
    });
    revalidatePath(adminPath("fr", "avis/reglages"));
    return {
      ok: true,
      message: actif
        ? "L'auteur d'un avis refusé recevra un e-mail avec le motif."
        : "L'auteur d'un avis refusé ne reçoit plus d'e-mail.",
    };
  } catch {
    return { ok: false, error: "L'enregistrement a échoué. Rien n'a changé." };
  }
}

/**
 * Allume ou éteint l'e-mail « Votre avis est publié » (`avis.publication.notifier`, M23).
 * ÉTEINT par défaut. À l'allumage la date est posée : les avis publiés avant ne sont jamais notifiés.
 */
export async function basculerNotificationPublicationAction(
  _prev: EtatReglagesAvis | undefined,
  fd: FormData,
): Promise<EtatReglagesAvis> {
  const session = await exigerSuperAdmin();
  if (!session) return { ok: false, error: "Seul un super administrateur peut faire cela." };
  const actif = fd.get("actif") === "true";
  try {
    await ecrireReglagePublication(actif, session.userId);
    revalidatePath(adminPath("fr", "avis/reglages"));
    return {
      ok: true,
      message: actif
        ? "L'auteur d'un avis recevra un e-mail à la publication (avis publiés à partir de maintenant)."
        : "L'auteur d'un avis publié ne reçoit plus d'e-mail.",
    };
  } catch {
    return { ok: false, error: "L'enregistrement a échoué. Rien n'a changé." };
  }
}
