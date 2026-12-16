// « Créer la fiche prospect » depuis un message (lot L1b du chantier « échanges console »).
//
// Le geste existe pour les messages que le balayage ne traite pas tout seul (type « autre »,
// chatbot) ou quand son interrupteur est éteint. Il ne fait AUCUNE écriture lui-même : il appelle
// `assurerFicheDemande` en mode manuel, donc la porte unique `creerOuRetrouverClient` (verrou par
// adresse, anti-doublon) et l'écriture de `Submission.ficheClientId`. Deux clics = une seule fiche :
// le second retrouve la fiche du premier et s'y relie.
//
// Refus (mêmes que le balayage) : apporteur, captcha non validé, corbeille, archivé, adresse
// effacée, exclue du CRM ou sous opposition, plusieurs fiches à la même adresse.

"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import * as Sentry from "@sentry/nextjs";
import { prisma } from "@/lib/prisma";
import { adminPath } from "@/lib/admin-path";
import { requireAdminWrite } from "@/server/actions/qualiopi/_guards";
import { assurerFicheDemande, type RaisonDemande } from "@/features/dossier-client/fiche-demande";

export type ResultatFicheProspect =
  | { readonly ok: true; readonly clientId: string | null; readonly message: string }
  | { readonly ok: false; readonly message: string };

const idSchema = z.object({ id: z.string().uuid() });

const MESSAGE_DOUTE: Readonly<Record<RaisonDemande, string>> = {
  adresse_illisible: "L'adresse de cette personne est illisible : la fiche n'a pas été créée.",
  sans_nom: "Ni nom d'entreprise ni nom de la personne : créez la fiche à la main.",
  plusieurs_fiches: "Plusieurs fiches portent déjà cette adresse : tranchez-les d'abord.",
  type_a_confirmer: "Ce message ne crée pas de fiche.",
  opposition: "Cette personne s'est opposée aux envois : aucune fiche n'a été créée.",
  effacee: "Les données de cette personne ont été effacées : aucune fiche n'a été créée.",
  refus_porte:
    "La fiche n'a pas pu être créée (une fiche très proche existe peut-être). Créez-la à la main.",
};

export async function creerFicheProspectAction(id: string): Promise<ResultatFicheProspect> {
  let session: { userId: string };
  try {
    session = await requireAdminWrite();
  } catch {
    return { ok: false, message: "Vous n'avez pas le droit de créer une fiche." };
  }
  const parsed = idSchema.safeParse({ id });
  if (!parsed.success) return { ok: false, message: "Message introuvable." };

  let issue;
  try {
    issue = await assurerFicheDemande(prisma, parsed.data.id, {
      manuelle: { parAdminId: session.userId },
    });
  } catch (e) {
    Sentry.captureException(e, {
      tags: { ecran: "fiche-message", etape: "creer-fiche-prospect" },
    });
    return { ok: false, message: "La fiche n'a pas pu être créée. Rien n'a été écrit." };
  }

  revalidatePath(adminPath("fr", "contacts/messages"));
  revalidatePath(adminPath("fr", `contacts/messages/${parsed.data.id}`));

  switch (issue.statut) {
    case "creee":
      return { ok: true, clientId: issue.clientId, message: "La fiche prospect est créée." };
    case "liee":
      return {
        ok: true,
        clientId: issue.clientId,
        message: "Une fiche existait déjà à cette adresse : le message y est relié.",
      };
    case "deja_liee":
      return { ok: true, clientId: null, message: "Ce message a déjà sa fiche." };
    case "doute":
      return { ok: false, message: MESSAGE_DOUTE[issue.raison] };
    default:
      return {
        ok: false,
        message: "Ce message ne donne pas lieu à une fiche (apporteur, corbeille ou archivé).",
      };
  }
}
