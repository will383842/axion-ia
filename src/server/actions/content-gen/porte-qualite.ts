"use server";

/**
 * Porte qualité : lecture pour l'écran de console (Q8) et enregistrement des réglages (Q14).
 * Les réglages n'agissent que sur la notation en ombre tant que le point final (Q10) n'est
 * pas allumé : rien ne change sur le site public. La liste des interdits n'a AUCUNE écriture.
 */

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin, requireSuperAdminWriteRateLimited } from "./_auth";
import { writeContentGenConfig } from "./_settings";
import { readContentGenConfigDirect } from "@/server/content-gen/config-store";
import {
  lireVuePorte,
  lireVueReglagesJournal,
  type VueReglagesJournal,
} from "@/server/content-gen/porte-qualite-io";
import { lireVueCohortes } from "@/server/content-gen/porte-qualite-cohortes-io";
import {
  choisirPlafondDepart,
  enregistrerActionManuelle,
  lireVueCoupeCircuitIo,
  rearmerCoupeCircuit,
  releverPlafondSecurite,
} from "@/server/content-gen/porte-qualite-coupe-circuit-io";
import {
  CLE_CONFIG_PORTE,
  fusionnerReglages,
  type VueCohortes,
  type VueCoupeCircuit,
  type VuePorte,
} from "@/server/content-gen/porte-qualite";

const prefixeAdmin = (): string => process.env.ADMIN_URL_PREFIX ?? "admin";
const CHEMIN_PORTE = (): string => `/fr/${prefixeAdmin()}/content-gen/porte-qualite`;

/** Construit une URL de la porte avec une chaîne de requête toujours valide. */
const urlPorte = (parametres: Readonly<Record<string, string>>): string =>
  `${CHEMIN_PORTE()}?${new URLSearchParams(parametres).toString()}`;

/**
 * Retour par défaut : l'onglet « Vue d'ensemble ». L'URL contient déjà un « ? »,
 * sinon les paramètres ajoutés (`&etat=ok`, `&erreur=…`) produisaient un 404.
 */
const retourPorte = (): string => urlPorte({ onglet: "vue" });
const versErreur = (raison: string): string =>
  urlPorte({ onglet: "vue", erreur: raison.slice(0, 300) });
const versSucces = (): string => urlPorte({ onglet: "vue", etat: "ok" });

export async function getVuePorteQualite(): Promise<VuePorte> {
  await requireAdmin();
  return lireVuePorte();
}

export async function getVueReglagesJournal(): Promise<VueReglagesJournal> {
  await requireAdmin();
  return lireVueReglagesJournal();
}

/** Onglet 1 : état du coupe-circuit et proposition de relèvement (Q13). */
export async function getVueCoupeCircuit(): Promise<VueCoupeCircuit> {
  await requireAdmin();
  return lireVueCoupeCircuitIo();
}

/**
 * Bouton de Will (§ 12.2) : relève le plafond d'un pas. Le back-end recalcule
 * toutes les conditions ; une proposition périmée est refusée.
 */
export async function releverPlafondSecuriteAction(formData: FormData): Promise<void> {
  const session = await requireSuperAdminWriteRateLimited("porte-qualite:relever-plafond");
  // Le plafond affiché est renvoyé par le formulaire : s'il a changé en base
  // depuis (double envoi, autre onglet), le back-end refuse au lieu de relever
  // deux fois la même proposition.
  const brutAttendu = formData.get("plafondAttendu");
  const plafondAttendu =
    typeof brutAttendu === "string" && /^\d+$/.test(brutAttendu.trim())
      ? Number(brutAttendu.trim())
      : null;
  const r = await releverPlafondSecurite(session, plafondAttendu).catch(() => null);
  if (r === null) redirect(versErreur("Le relèvement du plafond a échoué. Réessayez."));
  if (!r.ok) redirect(versErreur(r.raison));
  revalidatePath(retourPorte());
  redirect(versSucces());
}

/** Plafond de départ des mises en ligne par jour, choisi par le propriétaire (1 à 20). */
export async function choisirPlafondDepartAction(formData: FormData): Promise<void> {
  const session = await requireSuperAdminWriteRateLimited("porte-qualite:plafond-depart");
  const brut = formData.get("plafondDepart");
  const choisi =
    typeof brut === "string" && /^\d{1,3}$/.test(brut.trim()) ? Number(brut.trim()) : null;
  const r = await choisirPlafondDepart(session, choisi).catch(() => null);
  if (r === null) redirect(versErreur("L’enregistrement a échoué. Réessayez."));
  if (!r.ok) redirect(versErreur(r.raison));
  revalidatePath(retourPorte());
  redirect(versSucces());
}

/** Réarmement humain du coupe-circuit : jamais automatique (§ 10.3). */
export async function rearmerCoupeCircuitAction(formData: FormData): Promise<void> {
  const session = await requireSuperAdminWriteRateLimited("porte-qualite:rearmer-coupe-circuit");
  const aucuneActionManuelle = formData.get("aucuneActionManuelle") === "oui";
  const r = await rearmerCoupeCircuit({ acteur: session, aucuneActionManuelle }).catch(() => null);
  if (r === null) redirect(versErreur("Le réarmement a échoué. Réessayez."));
  if (!r.ok) redirect(versErreur(r.raison));
  revalidatePath(retourPorte());
  redirect(versSucces());
}

/**
 * D6 : Will confirme (ou signale) l'action manuelle Google. Une confirmation
 * « aucune » rend le relèvement possible pendant 7 jours ; une action signalée
 * déclenche le coupe-circuit sans attendre le cron.
 */
export async function enregistrerActionManuelleAction(formData: FormData): Promise<void> {
  const session = await requireSuperAdminWriteRateLimited("porte-qualite:action-manuelle");
  const action = formData.get("action");
  if (action !== "aucune" && action !== "signalee") {
    redirect(versErreur("Action manuelle inconnue."));
  }
  const noteBrute = formData.get("note");
  const note =
    typeof noteBrute === "string" && noteBrute.trim() ? noteBrute.trim().slice(0, 300) : null;
  const r = await enregistrerActionManuelle({
    acteur: session,
    signalee: action === "signalee",
    note,
  });
  if (!r.ok) redirect(versErreur(r.raison));
  revalidatePath(retourPorte());
  redirect(versSucces());
}

/** Onglet 3 (Q12) : instantanés hebdomadaires, lecture seule. */
export async function getVueCohortes(): Promise<VueCohortes> {
  await requireAdmin();
  return lireVueCohortes();
}

/** Formulaire de l'onglet 4 : validé par le schéma Zod unique du back-end, tracé au journal d'audit. */
export async function enregistrerReglagesPorte(formData: FormData): Promise<void> {
  const session = await requireAdmin();
  const saisie: Record<string, string> = {};
  for (const [k, v] of formData.entries()) if (typeof v === "string") saisie[k] = v;
  // Lecture qui lève : une panne ne doit jamais faire écraser la config (phase, plafond) par des défauts.
  const existante = await readContentGenConfigDirect<unknown>(CLE_CONFIG_PORTE, {});
  const r = fusionnerReglages(existante, saisie);
  const retour = urlPorte({ onglet: "reglages" });
  if (!r.ok) {
    redirect(urlPorte({ onglet: "reglages", erreur: r.erreurs.join(" ; ").slice(0, 300) }));
  }
  await writeContentGenConfig(
    CLE_CONFIG_PORTE,
    r.config,
    session.userId,
    "Porte qualité — réglages modifiés depuis l'écran de la console",
  );
  revalidatePath(retour);
  redirect(urlPorte({ onglet: "reglages", etat: "ok" }));
}
