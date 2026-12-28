"use server";

/**
 * Réseau d'apporteurs — action de l'onglet « Documents envoyés aux apporteurs » : remplacer un
 * document joint aux e-mails. Le rôle est REVÉRIFIÉ ici (même garde que les autres actions
 * apporteurs : `peutEngager(role, "contresigner")`), jamais seulement sur la page.
 */

import { requeteScellee } from "./message-scelle";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { peutEngager } from "@/server/auth/habilitations";

import { remplacerDocumentAnnexe, type ResultatRemplacement } from "./documents-annexes-console";

export async function remplacerDocumentAnnexeAction(
  formData: FormData,
): Promise<ResultatRemplacement> {
  const session = await auth();
  if (!session?.user?.id) return { ok: false, message: "Session expirée : reconnectez-vous." };
  const role = (session.user as { role?: string }).role ?? "";
  if (!peutEngager(role, "contresigner"))
    return { ok: false, message: "Réservé aux administrateurs." };

  const documentId = formData.get("documentId");
  const fichier = formData.get("fichier");
  if (typeof documentId !== "string" || !(fichier instanceof File))
    return { ok: false, message: "Choisissez un fichier PDF." };

  const r = await remplacerDocumentAnnexe({
    documentId,
    contenu: Buffer.from(await fichier.arrayBuffer()),
    type: fichier.type,
    nomFichier: fichier.name,
    deposePar: `console:${session.user.id}`,
  });
  if (r.ok) {
    try {
      await prisma.activityLog.create({
        data: {
          adminUserId: session.user.id,
          action: "apporteur_reseau.document_annexe_remplace",
          targetType: "document_annexe",
          targetId: documentId.slice(0, 40),
          changes: { taille: fichier.size },
        },
      });
    } catch {
      // La trace ne fait jamais échouer un remplacement déjà enregistré.
    }
    revalidatePath("/[locale]/[adminPrefix]/apporteurs/documents", "page");
  }
  return r;
}

/** Seule destination de retour acceptée : la page elle-même (jamais une adresse libre). */
const RETOUR_VALIDE = /^\/fr\/[A-Za-z0-9_-]+\/apporteurs\/documents$/;

/**
 * Même remplacement, appelé par un FORMULAIRE de la page (sans JavaScript client) : le résultat
 * revient dans l'adresse de la page (`ok`, `m`), que la page relit. Rôle revérifié par l'action.
 */
export async function remplacerDocumentFormulaireAction(formData: FormData): Promise<void> {
  const retour = formData.get("retour");
  if (typeof retour !== "string" || !RETOUR_VALIDE.test(retour)) return;
  const r = await remplacerDocumentAnnexeAction(formData);
  redirect(`${retour}?${requeteScellee(r.ok ? "retour" : "erreur", r.message.slice(0, 300))}`);
}
