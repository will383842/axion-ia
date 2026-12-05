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
  neutraliserAvisDe,
  type BilanNeutralisationAvis,
} from "@/lib/rgpd-avis";
import { MOTIFS_EFFACEMENT_AVIS } from "@/lib/reviews/motifs-effacement";
import {
  GABARIT_OFFRE_EMPLOI,
  PAGES_AVEC_AVIS_COLLABORATEURS,
  TAG_AVIS_COLLABORATEURS,
} from "@/lib/reviews/collaborateurs-pages";

const schema = z.object({
  email: z.string().email().toLowerCase().trim(),
  confirmation: z.literal(CONFIRMATION_EFFACEMENT_AVIS),
  motif: z.enum(MOTIFS_EFFACEMENT_AVIS).default("autre"),
});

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
    const bilan = await neutraliserAvisDe(parsed.data.email);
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
