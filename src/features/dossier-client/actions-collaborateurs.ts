"use server";

/**
 * Parcours V8 — « Reprendre cette adresse » : Will accepte, d'un clic, l'adresse qu'un collaborateur
 * a déclarée et que la fiche n'avait pas reprise d'office (webmail ou autre domaine).
 *
 * Mêmes habilitations que « Ajouter une personne » (`exigerAccesEchanges`). Rien n'est envoyé,
 * rien n'est supprimé. L'adresse est RELUE côté serveur (jamais lue dans le formulaire) et tous les
 * contrôles sont rejoués : un clic sur une proposition périmée ne pose rien. Aucune adresse en clair
 * dans le journal.
 */

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { adminPath } from "@/lib/admin-path";
import { natureAdresse } from "@/lib/email/nature-adresse";
import { hashEmailForLookup, normalizeEmail } from "@/lib/security/email-hash";
import { logQualiopiActivity } from "@/server/actions/qualiopi/_guards";
import { exigerAccesEchanges } from "@/features/dossier-client/acces";
import { avecMessageDeRetour } from "@/features/dossier-client/message-de-retour";
import { trouverProposition } from "@/features/questionnaire-preaudit/proposition-adresse";

export async function reprendreAdresseCollaborateurFormAction(formData: FormData): Promise<void> {
  const { userId, role } = await exigerAccesEchanges();
  const contactId = z
    .string()
    .uuid()
    .parse(String(formData.get("contactId") ?? ""));

  const clientId = await prisma.$transaction(async (tx) => {
    const p = await trouverProposition(tx, contactId);
    if (p === null) return null;
    const email = normalizeEmail(p.email);
    const emailHash = hashEmailForLookup(email);
    if (emailHash === null) return null;
    await tx.clientContactAdresse.create({
      data: { contactId, email, emailHash, nature: natureAdresse(email) },
    });
    return p.clientId;
  });

  if (clientId === null) {
    const fiche = await prisma.clientContact.findUnique({
      where: { id: contactId },
      select: { clientId: true },
    });
    const base = adminPath("fr", `qualiopi/clients/${fiche?.clientId ?? ""}`);
    redirect(
      avecMessageDeRetour(
        `${base}?onglet=personnes`,
        "erreur",
        "Cette adresse n'est plus à proposer : rien n'a été ajouté.",
      ),
    );
  }

  await logQualiopiActivity({
    action: "dossier_client.adresse_collaborateur_reprise",
    targetType: "ClientContact",
    targetId: contactId,
    changes: { clientId, origine: "questionnaire_preaudit", baseLegale: "6.1.f_art14" },
    session: { userId, role },
  });
  const base = adminPath("fr", `qualiopi/clients/${clientId}`);
  revalidatePath(base);
  redirect(`${base}?onglet=personnes`);
}
