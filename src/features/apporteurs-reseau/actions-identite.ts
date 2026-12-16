"use server";

/**
 * Réseau d'apporteurs — « Corriger le nom » sur la fiche apporteur de la console (2026-10-08).
 * Réservé au droit « contresigner », contrôlé ICI côté serveur ; refusé si le contrat est signé
 * (voir `correction-nom.ts`).
 */

import { revalidatePath } from "next/cache";
import * as Sentry from "@sentry/nextjs";

import { auth } from "@/auth";
import { getClientIp, getClientUserAgent } from "@/lib/client-ip";
import { peutEngager } from "@/server/auth/habilitations";

import { corrigerCoordonnees } from "./correction-coordonnees";
import { corrigerNomApporteur } from "./correction-nom";
import { erreurNeutre } from "./nom-erreur-neutre";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function corrigerNomAction(input: {
  apporteurId: string;
  prenom: string;
  nom: string;
}): Promise<{ ok: true; message: string } | { ok: false; message: string }> {
  const session = await auth();
  if (!session?.user?.id) return { ok: false, message: "Session expirée : reconnectez-vous." };
  const role = (session.user as { role?: string }).role ?? "";
  if (!peutEngager(role, "contresigner"))
    return { ok: false, message: "Réservé aux administrateurs." };
  if (!UUID.test(input.apporteurId)) return { ok: false, message: "Apporteur inconnu." };
  try {
    const r = await corrigerNomApporteur({
      apporteurId: input.apporteurId,
      prenom: String(input.prenom ?? ""),
      nom: String(input.nom ?? ""),
      acteurId: session.user.id,
    });
    if (r.ok) {
      revalidatePath("/[locale]/[adminPrefix]/apporteurs", "page");
      revalidatePath(`/[locale]/[adminPrefix]/apporteurs/${input.apporteurId}`, "page");
    }
    return r;
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-corriger-nom" },
    });
    return { ok: false, message: "La correction n'a pas pu être enregistrée. Réessayez." };
  }
}

/**
 * « Corriger les coordonnées » (lot L8) : e-mail, téléphone, adresse. RÉSERVÉE au super_admin (droit
 * « valider_changement_iban ») : la validation d'un IBAN s'appuie sur ces coordonnées. Refaite ICI côté serveur. Le détail des
 * garde-fous (IBAN en cours fermé, double prévenance, trace) est dans `correction-coordonnees.ts`.
 */
export async function corrigerCoordonneesAction(input: {
  apporteurId: string;
  email?: string;
  telephone?: string;
  adresse?: string;
  /** Bouton « Adresse vérifiée par appel » : lève la marque d'une contestation, sans rien changer. */
  adresseVerifiee?: boolean;
}): Promise<{ ok: true; message: string } | { ok: false; message: string }> {
  const session = await auth();
  if (!session?.user?.id) return { ok: false, message: "Session expirée : reconnectez-vous." };
  const role = (session.user as { role?: string }).role ?? "";
  if (!peutEngager(role, "valider_changement_iban"))
    return { ok: false, message: "Réservé au super administrateur." };
  if (!UUID.test(String(input.apporteurId ?? "")))
    return { ok: false, message: "Apporteur inconnu." };
  const texte = (v: unknown) => (typeof v === "string" ? v : null);
  try {
    // Le contexte de la requête (IP, navigateur) part dans la trace du changement d'adresse, haché / résumé là-bas.
    const [ip, userAgent] = await Promise.all([getClientIp(), getClientUserAgent()]);
    const r = await corrigerCoordonnees({
      apporteurId: input.apporteurId,
      email: texte(input.email),
      telephone: texte(input.telephone),
      adresse: texte(input.adresse),
      adresseVerifiee: input.adresseVerifiee === true,
      acteurId: session.user.id,
      ip,
      userAgent,
    });
    if (r.ok) {
      revalidatePath("/[locale]/[adminPrefix]/apporteurs", "page");
      revalidatePath(`/[locale]/[adminPrefix]/apporteurs/${input.apporteurId}`, "page");
    }
    return r.ok ? { ok: true, message: r.message } : { ok: false, message: r.message };
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-corriger-coordonnees" },
    });
    return { ok: false, message: "La correction n'a pas pu être enregistrée. Réessayez." };
  }
}
