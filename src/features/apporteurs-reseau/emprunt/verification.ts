/**
 * « VOIR EN TANT QUE » — la vérification, côté serveur, d'une requête faite sur l'espace emprunté
 * (`/apporteur/dossier/<id>/voir-en-tant-que/…`). Appelée par `etatLienDossier` (donc par TOUTES
 * les pages, routes et actions de l'espace) quand le segment du jeton vaut `JETON_EMPRUNT`.
 *
 * Une requête n'est acceptée que si, à CHAQUE requête :
 *   1. le cookie d'emprunt est intact, non expiré, et fait pour CET apporteur ;
 *   2. la session admin courante (`auth()`) est celle du compte qui a ouvert l'emprunt ;
 *   3. ce compte a toujours un rôle administrateur (`super_admin` ou `admin`) ;
 *   4. pour une ÉCRITURE (Server Action) : le dossier est un dossier d'ESSAI, ou l'administrateur
 *      a confirmé « Agir comme lui » (mode `action`). Chaque écriture acceptée ou refusée est
 *      inscrite au journal d'audit.
 *
 * Rien n'est écrit dans l'historique de connexions de l'apporteur. Le contenu du cookie n'est
 * jamais journalisé.
 */

import "server-only";

import { cookies, headers } from "next/headers";
import { cache } from "react";

import { auth } from "@/auth";
import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";

import { estDossierEssaiParIdentite } from "../dossier-essai";
import { signalerErreurReseau } from "../signaler";
import {
  COOKIE_EMPRUNT,
  estRequeteEcriture,
  lireEmprunt,
  peutEmprunterEspace,
  type ModeEmprunt,
} from "./jeton-emprunt";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export interface EmpruntValide {
  adminId: string;
  apporteurId: string;
  mode: ModeEmprunt;
  expireA: number;
}

/** Le cookie ET la session admin concordent. Mémoïsée par requête. */
export const empruntDeLaRequete = cache(async function empruntDeLaRequete(
  apporteurId: string,
): Promise<EmpruntValide | null> {
  const id = apporteurId.toLowerCase();
  if (!UUID.test(id)) return null;
  const valeur = (await cookies()).get(COOKIE_EMPRUNT)?.value;
  const s = lireEmprunt(valeur, id);
  if (!s) return null;
  const session = await auth();
  const user = session?.user as { id?: string | null; role?: string | null } | undefined;
  if (!user?.id || user.id.toLowerCase() !== s.adminId) return null;
  if (!peutEmprunterEspace(user.role ?? null)) return null;
  return s;
});

/**
 * Prénom, nom (pour le bandeau) et dossier d'ESSAI ou non (SIREN de la Société, note
 * « ESSAI recette », ou nom ESSAI + `+essai@` : `estDossierEssaiParIdentite`). Mémoïsée par requête.
 */
export const identiteEmprunt = cache(async function identiteEmprunt(
  id: string,
): Promise<{ prenom: string; nom: string; essai: boolean } | null> {
  const a = await prisma.apporteurReseau.findUnique({
    where: { id },
    select: { prenom: true, siren: true, nom: true, email: true, noteInterne: true },
  });
  if (!a) return null;
  const nom = decryptPii(a.nom);
  return {
    prenom: decryptPii(a.prenom) ?? "",
    nom: nom ?? "",
    essai: estDossierEssaiParIdentite({
      siren: a.siren,
      nomClair: nom,
      emailClair: decryptPii(a.email),
      noteInterne: a.noteInterne,
    }),
  };
});

/** Inscrit une trace d'audit. Ne lève jamais. */
export async function tracerEmprunt(
  adminId: string | null,
  action: string,
  apporteurId: string,
  details: Record<string, string | number | boolean | null>,
): Promise<void> {
  try {
    await prisma.activityLog.create({
      data: {
        adminUserId: adminId && UUID.test(adminId) ? adminId : null,
        action,
        targetType: "apporteur_reseau",
        targetId: apporteurId,
        changes: details,
      },
    });
  } catch (err) {
    signalerErreurReseau("apporteurs-emprunt:journal", err);
  }
}

/** Le chemin de la page d'où part l'action (sans requête ni fragment), s'il est dans l'espace. */
function cheminDepuisReferent(referent: string | null): string | null {
  if (!referent) return null;
  try {
    const p = new URL(referent).pathname;
    return p.startsWith("/apporteur/dossier/") ? p.slice(0, 300) : null;
  } catch {
    return null;
  }
}

export type EtatEmprunt =
  "invalide" | { ok: true; statut: string; versionLien: number } | { refuse: "consultation" };

/**
 * L'état du lien emprunté pour la requête courante. `refuse: "consultation"` : écriture sur un
 * apporteur RÉEL sans « Agir comme lui » — l'appelant la traite comme un lien invalide.
 */
export async function etatEmpruntBrut(apporteurId: string): Promise<EtatEmprunt> {
  if (process.env.DATABASE_URL?.includes("stub.invalid")) return "invalide";
  const s = await empruntDeLaRequete(apporteurId);
  if (!s) return "invalide";
  const a = await prisma.apporteurReseau.findUnique({
    where: { id: s.apporteurId },
    select: { statut: true, versionLien: true },
  });
  if (!a) return "invalide";

  const entetes = await headers();
  if (estRequeteEcriture(entetes)) {
    const essai = (await identiteEmprunt(s.apporteurId))?.essai === true;
    const details = {
      mode: s.mode,
      essai,
      actionId: (entetes.get("next-action") ?? "").slice(0, 80) || null,
      chemin: cheminDepuisReferent(entetes.get("referer")),
    };
    if (!essai && s.mode !== "action") {
      await tracerEmprunt(
        s.adminId,
        "apporteur_reseau.emprunt_action_refusee",
        s.apporteurId,
        details,
      );
      return { refuse: "consultation" };
    }
    await tracerEmprunt(s.adminId, "apporteur_reseau.emprunt_action", s.apporteurId, details);
  }
  return { ok: true, statut: a.statut, versionLien: a.versionLien };
}

/** Mémoïsée par requête : layout, page et action partagent la même vérification (et la trace). */
export const etatEmprunt = cache(etatEmpruntBrut);
