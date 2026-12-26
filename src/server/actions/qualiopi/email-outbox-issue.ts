/**
 * S6-SORTIE — Server Action : « Vérifié : parti » / « Vérifié : non parti » sur un envoi de la
 * corbeille d'issue inconnue. Rien n'est envoyé ici.
 *
 * Mêmes gardes que `refuserEmailAction`.
 */

"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireAdminWrite, logQualiopiActivity } from "@/server/actions/qualiopi/_guards";
import { estSuperAdmin } from "@/server/auth/habilitations";
import { AccesRefuse, exigerAccesEchanges } from "@/features/dossier-client/acces";
import { echangesExigesPar, NATURE_EMAIL_GARDE } from "@/server/qualiopi/emails/outbox-devis";
import { refusGabaritFormateur } from "@/server/email/outbox-policy";
import { refusGestePiecePdf } from "@/server/qualiopi/emails/outbox-piece-pdf";
import { trancherIssueOutbox } from "@/server/email/trancher-issue-outbox";

const schema = z.object({
  id: z.string().uuid(),
  verdict: z.enum(["parti", "non_parti"]),
});

const REFUS = {
  introuvable: "E-mail introuvable : rechargez la page.",
  pas_inconnue: "Cet e-mail a changé d'état entre-temps : rechargez la page.",
  etat_change: "Cet e-mail a changé d'état entre-temps : rechargez la page.",
  file_injoignable:
    "La file d'envoi ne répond pas : impossible de vérifier pour le moment. Réessayez dans quelques minutes.",
} as const;

export async function trancherIssueOutboxAction(
  input: z.infer<typeof schema>,
): Promise<{ data: { devisBrouillonId: string | null } } | { error: string }> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid") === true) {
    return { error: "Indisponible pendant le build" };
  }
  const session = await requireAdminWrite();
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { error: "Données invalides" };
  const { id, verdict } = parsed.data;

  const ligne = await prisma.emailOutbox.findUnique({
    where: { id },
    select: { template: true, payload: true },
  });
  if (!ligne) return { error: REFUS.introuvable };
  const refusFormateur = refusGabaritFormateur(ligne.template, estSuperAdmin(session.role));
  if (refusFormateur) return { error: refusFormateur };
  const refusPdf = refusGestePiecePdf(ligne.template, session.role);
  if (refusPdf) return { error: refusPdf };

  const exige = echangesExigesPar(ligne.template, ligne.payload);
  if (exige !== null) {
    try {
      await exigerAccesEchanges(
        () =>
          `Trancher l'envoi d'un e-mail ${NATURE_EMAIL_GARDE[exige]} est réservé à la direction et aux administrateurs.`,
      );
    } catch (err) {
      if (err instanceof AccesRefuse) return { error: err.message };
      throw err;
    }
  }

  const res = await trancherIssueOutbox({ id, verdict });
  if (!res.ok) return { error: REFUS[res.raison] };

  // Gabarit et verdict seulement : ni adresse, ni objet, ni lien.
  await logQualiopiActivity({
    action: "email.outbox.issue_tranchee",
    targetType: "EmailOutbox",
    targetId: id,
    changes: { template: res.template, verdict },
    session,
  });

  // Devis resté brouillon : pas de rechargement, sinon la ligne (et ce message) disparaîtrait.
  if (res.devisBrouillonId === null) {
    revalidatePath("/[locale]/(admin)/[adminPrefix]/qualiopi/emails", "page");
  }
  return { data: { devisBrouillonId: res.devisBrouillonId } };
}
