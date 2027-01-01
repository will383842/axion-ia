"use server";

/**
 * Avenant 2.8 (lot S3) — les actions de la CONSOLE. Même garde que la contresignature
 * existante : droit « contresigner » (`peutEngager`), jamais une liste de rôles écrite ici.
 * Les règles (éligibilité, J+14, une seule relance, transition `accepte` → `enregistre`) sont
 * refaites côté serveur dans `console.ts` : l'écran ne fait que proposer.
 */

import { revalidatePath } from "next/cache";
import * as Sentry from "@sentry/nextjs";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { peutEngager } from "@/server/auth/habilitations";

import {
  apercuAvenant,
  MESSAGE_VERSION_CHANGEE,
  enregistrerAcceptationAvenant,
  ficheManquante,
  lireEligiblesAvenant,
  proposerAvenant,
  proposerAvenantATous,
  relancerAvenant,
  retirerPropositionAvenant,
  type ApercuAvenant,
  type GesteAvenant,
  type RetourAvenant,
} from "./console";
import { contrat2_11Actif } from "../interrupteur-contrat-2-11";
import { contrat2_12Actif } from "../interrupteur-contrat-2-12";
import { contrat2_13Actif } from "../interrupteur-contrat-2-13";
import { erreurNeutre } from "../nom-erreur-neutre";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function acteur(): Promise<{ id: string } | { erreur: string }> {
  const session = await auth();
  if (!session?.user?.id) return { erreur: "Session expirée : reconnectez-vous." };
  const role = (session.user as { role?: string }).role ?? "";
  if (!peutEngager(role, "contresigner")) return { erreur: "Réservé aux administrateurs." };
  return { id: session.user.id };
}

/** Dépôt SANS e-mail : aucun envoi n'en garde la trace, le journal d'activité la garde. Ne bloque jamais le geste. */
async function tracerDepotSansEmail(
  adminUserId: string,
  apporteurId: string | null,
  changes: Record<string, number | null>,
): Promise<void> {
  try {
    await prisma.activityLog.create({
      data: {
        adminUserId,
        action: "apporteur_avenant.depose_sans_email",
        targetType: "apporteur_reseau",
        targetId: apporteurId,
        changes,
      },
    });
  } catch {
    // La trace ne fait jamais échouer le geste.
  }
}

function rafraichir(apporteurId?: string): void {
  revalidatePath("/[locale]/[adminPrefix]/apporteurs", "page");
  if (apporteurId) revalidatePath(`/[locale]/[adminPrefix]/apporteurs/${apporteurId}`, "page");
}

export async function proposerAvenantAction(input: {
  apporteurId: string;
  /** La version cible montrée à l'aperçu : refus si elle a changé entre l'aperçu et le clic. */
  versionAffichee?: string;
  /** Vrai : déposé dans l'espace de l'apporteur, aucun e-mail. */
  sansEmail?: boolean;
}): Promise<RetourAvenant> {
  const a = await acteur();
  if ("erreur" in a) return { ok: false, message: a.erreur };
  if (!UUID.test(input.apporteurId)) return { ok: false, message: "Apporteur inconnu." };
  try {
    const id = input.apporteurId.toLowerCase();
    const r =
      input.sansEmail === true
        ? await proposerAvenant(id, undefined, new Date(), input.versionAffichee, true)
        : input.versionAffichee === undefined
          ? await proposerAvenant(id)
          : await proposerAvenant(id, undefined, new Date(), input.versionAffichee);
    if (r.ok && input.sansEmail === true) await tracerDepotSansEmail(a.id, id, {});
    if (r.ok) rafraichir(input.apporteurId.toLowerCase());
    return r;
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-avenant-proposer" },
    });
    return { ok: false, message: "La proposition n'a pas pu être enregistrée." };
  }
}

/** Aperçu d'un geste de l'avenant (« Proposer », « Relancer », « Retirer ») : rien n'est écrit ni envoyé. */
export async function apercuAvenantAction(input: {
  apporteurId: string;
  geste: GesteAvenant;
}): Promise<ApercuAvenant> {
  const a = await acteur();
  if ("erreur" in a) return { ok: false, message: a.erreur };
  if (!UUID.test(input.apporteurId)) return { ok: false, message: "Apporteur inconnu." };
  if (!["proposer", "relancer", "retirer"].includes(input.geste))
    return { ok: false, message: "Geste inconnu." };
  try {
    return await apercuAvenant(input.apporteurId.toLowerCase(), input.geste);
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-avenant-apercu-geste" },
    });
    return { ok: false, message: "L'aperçu n'a pas pu être préparé." };
  }
}

/** `numero` : 1 à 4 (contrats allumés), sinon ignoré ; toute autre valeur venue du navigateur : refusée. */
function numeroValide(numero: unknown): numero is 1 | 2 | 3 | 4 | undefined {
  return numero === undefined || [1, 2, 3, 4].includes(numero as number);
}

export async function apercuTousEligiblesAction(
  numero?: 1 | 2 | 3 | 4,
): Promise<
  | { ok: true; eligibles: Array<{ id: string; nom: string; versionSignee: string }> }
  | { ok: false; message: string }
> {
  const a = await acteur();
  if ("erreur" in a) return { ok: false, message: a.erreur };
  if (!numeroValide(numero)) return { ok: false, message: "Avenant inconnu." };
  if (
    (numero !== undefined && !contrat2_11Actif()) ||
    (numero === 3 && !contrat2_12Actif()) ||
    (numero === 4 && !contrat2_13Actif())
  )
    return { ok: false, message: MESSAGE_VERSION_CHANGEE };
  try {
    const manque = numero === 4 ? await ficheManquante("2.13") : null;
    if (manque) return { ok: false, message: manque };
    return {
      ok: true,
      eligibles: numero ? await lireEligiblesAvenant(numero) : await lireEligiblesAvenant(),
    };
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-avenant-apercu" },
    });
    return { ok: false, message: "L'aperçu n'a pas pu être préparé." };
  }
}

export async function proposerAvenantATousAction(
  numero?: 1 | 2 | 3 | 4,
  sansEmail?: boolean,
): Promise<
  { ok: true; proposes: number; enEchec: number; message: string } | { ok: false; message: string }
> {
  const a = await acteur();
  if ("erreur" in a) return { ok: false, message: a.erreur };
  if (!numeroValide(numero)) return { ok: false, message: "Avenant inconnu." };
  try {
    const r =
      sansEmail === true
        ? await proposerAvenantATous(numero, true)
        : numero
          ? await proposerAvenantATous(numero)
          : await proposerAvenantATous();
    if (r.ok && sansEmail === true)
      await tracerDepotSansEmail(a.id, null, {
        numero: numero ?? null,
        proposes: r.proposes,
        enEchec: r.enEchec,
      });
    if (r.ok) rafraichir();
    return r;
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-avenant-proposer-tous" },
    });
    return { ok: false, message: "La proposition n'a pas pu être enregistrée." };
  }
}

export async function relancerAvenantAction(input: {
  apporteurId: string;
  versionAffichee?: string;
}): Promise<RetourAvenant> {
  const a = await acteur();
  if ("erreur" in a) return { ok: false, message: a.erreur };
  if (!UUID.test(input.apporteurId)) return { ok: false, message: "Apporteur inconnu." };
  try {
    const r =
      input.versionAffichee === undefined
        ? await relancerAvenant(input.apporteurId.toLowerCase())
        : await relancerAvenant(input.apporteurId.toLowerCase(), new Date(), input.versionAffichee);
    if (r.ok) rafraichir(input.apporteurId.toLowerCase());
    return r;
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-avenant-relancer" },
    });
    return { ok: false, message: "La relance n'a pas pu être enregistrée." };
  }
}

export async function retirerPropositionAvenantAction(input: {
  apporteurId: string;
}): Promise<RetourAvenant> {
  const a = await acteur();
  if ("erreur" in a) return { ok: false, message: a.erreur };
  if (!UUID.test(input.apporteurId)) return { ok: false, message: "Apporteur inconnu." };
  try {
    const r = await retirerPropositionAvenant(input.apporteurId.toLowerCase());
    if (r.ok) rafraichir(input.apporteurId.toLowerCase());
    return r;
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-avenant-retirer" },
    });
    return { ok: false, message: "La proposition n'a pas pu être retirée." };
  }
}

export async function enregistrerAcceptationAvenantAction(input: {
  apporteurId: string;
}): Promise<RetourAvenant> {
  const a = await acteur();
  if ("erreur" in a) return { ok: false, message: a.erreur };
  if (!UUID.test(input.apporteurId)) return { ok: false, message: "Apporteur inconnu." };
  try {
    const r = await enregistrerAcceptationAvenant(input.apporteurId.toLowerCase());
    if (r.ok) rafraichir(input.apporteurId.toLowerCase());
    return r;
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-avenant-enregistrer" },
    });
    return { ok: false, message: "L'acceptation n'a pas pu être enregistrée." };
  }
}
