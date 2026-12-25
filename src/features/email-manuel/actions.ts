"use server";

/**
 * Actions du composeur « Envoyer un e-mail » (parcours E1). Chaque action :
 *   1. identifie l'administrateur (session) ; sans session, refus ;
 *   2. délègue à `server/email-manuel/*`, qui tient l'acte `ecrire_email_manuel`, l'interrupteur
 *      `EMAIL_MANUEL_ACTIF`, le contrôle d'auteur et les règles d'opposition ;
 *   3. ne rend que du texte et des identifiants : jamais d'adresse en dehors de la liste des
 *      contacts de la fiche.
 *
 * ⚠️ Fichier « use server » : seules des fonctions asynchrones y sont exportées. Les types vivent
 * dans `./types.ts`, jamais ici.
 */

import { revalidatePath } from "next/cache";

import { auth } from "@/auth";
import { adminPath } from "@/lib/admin-path";
import { prisma } from "@/lib/prisma";
import {
  ouvrirBrouillon,
  modifierBrouillon,
  type ActeurBrouillon,
} from "@/server/email-manuel/brouillon";
import { envoyerEmailManuel } from "@/server/email-manuel/envoyer";
import { gelerBrouillon, piecesJoignables } from "@/server/email-manuel/geler";
import {
  finaliserPiecesJointesEmail,
  ouvrirEnvoisPiecesJointesEmail,
} from "@/server/email-manuel/pieces-jointes";
import { retirerPieceJointe } from "@/server/email-manuel/retirer-piece";

import type { ApercuFige, ErreurAction, OuvertureComposeur } from "./types";

const REFUS_SESSION: ErreurAction = { ok: false, message: "Session expirée : reconnectez-vous." };

async function acteurCourant(): Promise<ActeurBrouillon | null> {
  const session = await auth();
  if (!session?.user?.id) return null;
  const u = session.user as {
    id: string;
    role?: string;
    name?: string | null;
    email?: string | null;
  };
  return { id: u.id, role: u.role, nom: u.name ?? u.email ?? u.id };
}

export async function ouvrirComposeurAction(entree: {
  clientId: string;
  projetId?: string | null;
  cleIdempotence: string;
}): Promise<OuvertureComposeur | ErreurAction> {
  const acteur = await acteurCourant();
  if (!acteur) return REFUS_SESSION;
  const r = await ouvrirBrouillon({
    acteur,
    clientId: entree.clientId,
    projetId: entree.projetId ?? null,
    cleIdempotence: entree.cleIdempotence,
  });
  if (!r.ok) return { ok: false, message: r.message };
  return {
    ok: true,
    brouillon: r.brouillon,
    destinataires: r.destinataires,
    pieces: await piecesJoignables(r.brouillon.id),
  };
}

/** Enregistre ce qui est saisi, puis fige et rend l'aperçu EXACT de ce qui partira. */
export async function apercuAction(entree: {
  emailManuelId: string;
  adresseId: string;
  objet: string;
  corpsSource: string;
  tutoiement: boolean;
}): Promise<ApercuFige | ErreurAction> {
  const acteur = await acteurCourant();
  if (!acteur) return REFUS_SESSION;
  const m = await modifierBrouillon({ acteur, ...entree });
  if (!m.ok) return { ok: false, message: m.message };
  const g = await gelerBrouillon({ acteur, emailManuelId: entree.emailManuelId });
  return g.ok ? g : { ok: false, message: g.message };
}

export async function envoyerAction(entree: {
  emailManuelId: string;
  empreinte: string;
}): Promise<{ ok: true; dejaParti: boolean } | ErreurAction> {
  const acteur = await acteurCourant();
  if (!acteur) return REFUS_SESSION;
  const r = await envoyerEmailManuel({ acteur, ...entree });
  if (!r.ok) return { ok: false, message: r.message };
  const l = await prisma.emailManuel.findUnique({
    where: { id: entree.emailManuelId },
    select: { clientId: true },
  });
  if (l?.clientId) revalidatePath(adminPath("fr", `qualiopi/clients/${l.clientId}`));
  return { ok: true, dejaParti: r.dejaParti };
}

export async function annoncerPiecesAction(entree: {
  emailManuelId: string;
  pieces: Array<{ nom: string; taille: number }>;
}) {
  const acteur = await acteurCourant();
  if (!acteur) return REFUS_SESSION;
  const r = await ouvrirEnvoisPiecesJointesEmail({
    acteur: { id: acteur.id, role: acteur.role },
    emailManuelId: entree.emailManuelId,
    pieces: entree.pieces,
  });
  return r.ok ? r : { ok: false as const, message: r.message };
}

export async function finaliserPiecesAction(entree: { emailManuelId: string; jeton: string }) {
  const acteur = await acteurCourant();
  if (!acteur) return REFUS_SESSION;
  const r = await finaliserPiecesJointesEmail({
    acteur: { id: acteur.id, role: acteur.role },
    emailManuelId: entree.emailManuelId,
    jeton: entree.jeton,
  });
  if (!r.ok) return { ok: false as const, message: r.message };
  return {
    ok: true as const,
    pieces: r.pieces,
    joignables: await piecesJoignables(entree.emailManuelId),
  };
}

export async function retirerPieceAction(entree: { emailManuelId: string; pieceId: string }) {
  const acteur = await acteurCourant();
  if (!acteur) return REFUS_SESSION;
  const r = await retirerPieceJointe({ acteur, ...entree });
  if (!r.ok) return { ok: false as const, message: r.message };
  return { ok: true as const, joignables: await piecesJoignables(entree.emailManuelId) };
}
