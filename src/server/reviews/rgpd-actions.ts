// Geste d'ADMINISTRATEUR : neutraliser les avis d'une personne (RGPD art. 17), lot L12.
// Jamais automatique : super_admin, confirmation saisie mot pour mot. Aucune suppression (cf.
// `@/lib/rgpd-avis`) ; un avis publié est retiré du site (masqué), puis les caches sont revalidés.

"use server";

import { z } from "zod";
import { revalidatePath, revalidateTag } from "next/cache";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { EXPIRATION_IMMEDIATE } from "@/server/cache/expiration-immediate";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { cibleIdAlerteDepuisEmpreinte } from "@/server/rgpd/constantes";
import {
  CONFIRMATION_EFFACEMENT_AVIS,
  apercuAvisDe,
  memePerimetre,
  neutraliserAvisDe,
  type LigneApercuAvis,
  type BilanNeutralisationAvis,
} from "@/lib/rgpd-avis";
import { MOTIFS_EFFACEMENT_AVIS } from "@/lib/reviews/motifs-effacement";
import {
  GABARIT_OFFRE_EMPLOI,
  PAGES_AVEC_AVIS_COLLABORATEURS,
  TAG_AVIS_COLLABORATEURS,
} from "@/lib/reviews/collaborateurs-pages";

const ids = z.array(z.string().min(1).max(64)).max(500);

const schema = z.object({
  email: z.string().email().toLowerCase().trim(),
  // Identifiants VUS à l'écran d'aperçu : l'action n'efface que ceux-là.
  invitationIds: ids,
  clientIds: ids,
  collaborateurIds: ids,
  confirmation: z.literal(CONFIRMATION_EFFACEMENT_AVIS),
  motif: z.enum(MOTIFS_EFFACEMENT_AVIS).default("autre"),
});

export type EtatApercuAvis =
  | {
      ok: true;
      lignes: readonly LigneApercuAvis[];
      invitationIds: string[];
      clientIds: string[];
      collaborateurIds: string[];
      avertissements: string[];
    }
  | { ok: false; error: string };

/** Étape 1 : aperçu en lecture seule. Rien n'est écrit, rien n'est journalisé avec l'adresse. */
export async function apercuAvisPersonneAction(input: { email: string }): Promise<EtatApercuAvis> {
  const session = await auth();
  const role = (session?.user as { role?: string } | undefined)?.role;
  if (!session?.user?.id || role !== "super_admin") {
    return { ok: false, error: "Réservé au super administrateur." };
  }
  const parsed = z.string().email().toLowerCase().trim().safeParse(input.email);
  if (!parsed.success) return { ok: false, error: "Adresse e-mail invalide." };
  try {
    const { perimetre, lignes } = await apercuAvisDe(parsed.data);
    return {
      ok: true,
      lignes,
      invitationIds: perimetre.invitationIds,
      clientIds: perimetre.clientIds,
      collaborateurIds: perimetre.collaborateurIds,
      avertissements: perimetre.avertissements,
    };
  } catch {
    return { ok: false, error: "Aperçu impossible : rien n'a été modifié." };
  }
}

export type EtatNeutralisationAvis =
  { ok: true; bilan: BilanNeutralisationAvis } | { ok: false; error: string };

export async function neutraliserAvisPersonneAction(
  input: z.input<typeof schema>,
): Promise<EtatNeutralisationAvis> {
  const session = await auth();
  const role = (session?.user as { role?: string } | undefined)?.role;
  if (!session?.user?.id || role !== "super_admin") {
    return { ok: false, error: "Réservé au super administrateur." };
  }
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: `Confirmation requise : saisir « ${CONFIRMATION_EFFACEMENT_AVIS} ».`,
    };
  }
  try {
    // La liste a-t-elle changé depuis l'aperçu ? Alors on refuse : l'administrateur doit revoir.
    const actuel = await apercuAvisDe(parsed.data.email);
    const vu = {
      invitationIds: parsed.data.invitationIds,
      clientIds: parsed.data.clientIds,
      collaborateurIds: parsed.data.collaborateurIds,
    };
    if (!memePerimetre(actuel.perimetre, vu)) {
      return {
        ok: false,
        error: "La liste a changé depuis l'aperçu. Rien n'a été modifié : relancez la recherche.",
      };
    }
    const bilan = await neutraliserAvisDe(parsed.data.email, new Date(), vu);
    // Journal sans donnée de personne : identifiant dérivé de l'empreinte et décomptes seulement.
    try {
      await prisma.activityLog.create({
        data: {
          adminUserId: session.user.id,
          action: "avis.rgpd_neutralisation",
          targetType: "avis_rgpd",
          // Colonne UUID : on y met un UUID dérivé de l'empreinte, jamais l'adresse.
          targetId: cibleIdAlerteDepuisEmpreinte(hashEmailForLookup(parsed.data.email) ?? ""),
          changes: { ...bilan, motif: parsed.data.motif },
        },
      });
    } catch {
      // le journal ne doit pas défaire le geste
    }
    if (bilan.avisPublieMasques > 0) {
      revalidateTag("avis", EXPIRATION_IMMEDIATE);
      revalidateTag(TAG_AVIS_COLLABORATEURS, EXPIRATION_IMMEDIATE);
      revalidatePath("/fr/avis");
      for (const p of PAGES_AVEC_AVIS_COLLABORATEURS) revalidatePath(p);
      revalidatePath(GABARIT_OFFRE_EMPLOI, "page");
    }
    return { ok: true, bilan };
  } catch {
    return {
      ok: false,
      error: "Neutralisation impossible : vérifiez l'état avant de recommencer.",
    };
  }
}
