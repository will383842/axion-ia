"use server";

/**
 * Console « À valider » (lot 7) : « Valider et publier » ou « Écarter » une modification demandée pour une page EN
 * LIGNE. Rôle administrateur revérifié AVANT toute lecture. Seul « Valider et publier » remplace les textes en ligne ;
 * l'e-mail « votre page web a été mise à jour » ne part qu'après ce clic, et une seule fois par demande.
 *
 * ⚠️ Module `"use server"` : il n'exporte QUE des fonctions asynchrones.
 */
import { redirect } from "next/navigation";

import { envoyerPageMiseAJour } from "@/features/apporteurs-reseau/envois";
import { revaliderFicheEquipe } from "@/lib/equipe/revalider";
import { idSchema } from "@/lib/equipe/console/schemas";
import { prisma } from "@/lib/prisma";
import { decryptPii } from "@/lib/pii-crypto";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { exigerAdministrateur } from "@/server/equipe-garde";
import { ecarterModification, validerModification } from "@/server/equipe/modification/decider";

const PREFIXE_ADMIN = /^[A-Za-z0-9_-]{1,80}$/;
const brut = (fd: FormData, nom: string): string => {
  const v = fd.get(nom);
  return typeof v === "string" ? v.trim() : "";
};

async function envoyerMiseAJour(e: {
  apporteurId: string;
  memberId: string;
  slug: string;
  chefId: string;
}): Promise<"envoye" | "echec"> {
  try {
    const dossier = await prisma.apporteurReseau.findUnique({
      where: { id: e.apporteurId },
      select: { prenom: true, email: true },
    });
    const destinataire = dossier ? (decryptPii(dossier.email) ?? "") : "";
    if (!dossier || !destinataire.includes("@")) return "echec";
    const r = await envoyerPageMiseAJour({
      apporteurId: e.apporteurId,
      memberId: e.memberId,
      destinataire,
      prenom: dossier.prenom,
      slug: e.slug,
      demandeId: e.chefId,
      demanderModification: await interrupteurEquipeActif(CLES_EQUIPE.modificationPage),
    });
    return r === "envoye" || r === "en-validation" ? "envoye" : "echec";
  } catch {
    return "echec";
  }
}

export type ResultatModificationConsole =
  | "publiee"
  | "publiee_sans_email"
  | "ecartee"
  | "acces"
  | "invalide"
  | "deja_decidee"
  | "pas_en_ligne"
  | "rien_a_publier"
  | "introuvable";

export async function validerModificationPage(
  chefId: unknown,
): Promise<ResultatModificationConsole> {
  let adminId: string;
  try {
    adminId = (await exigerAdministrateur()).userId;
  } catch {
    return "acces";
  }
  const id = idSchema.safeParse(chefId);
  if (!id.success) return "invalide";
  const r = await validerModification(id.data, adminId);
  if (!r.ok) return r.motif;
  await revaliderFicheEquipe(r.slug).catch(() => undefined);
  // E-mail seulement APRÈS le clic, et seulement pour une fiche d'apporteur.
  if (r.apporteurId === null) return "publiee_sans_email";
  const mail = await envoyerMiseAJour({
    apporteurId: r.apporteurId,
    memberId: r.memberId,
    slug: r.slug,
    chefId: id.data,
  });
  return mail === "envoye" ? "publiee" : "publiee_sans_email";
}

export async function ecarterModificationPage(
  chefId: unknown,
): Promise<ResultatModificationConsole> {
  let adminId: string;
  try {
    adminId = (await exigerAdministrateur()).userId;
  } catch {
    return "acces";
  }
  const id = idSchema.safeParse(chefId);
  if (!id.success) return "invalide";
  const r = await ecarterModification(id.data, adminId);
  return r.ok ? "ecartee" : "deja_decidee";
}

function retour(fd: FormData, resultat: ResultatModificationConsole): never {
  const prefixe = brut(fd, "adminPrefix");
  if (!PREFIXE_ADMIN.test(prefixe)) redirect("/");
  return redirect(`/fr/${prefixe}/collaborateurs/a-valider?modification=${resultat}`);
}

export async function validerModificationAction(fd: FormData): Promise<void> {
  const r = await validerModificationPage(brut(fd, "chefId"));
  if (r === "acces") return;
  retour(fd, r);
}

export async function ecarterModificationAction(fd: FormData): Promise<void> {
  const r = await ecarterModificationPage(brut(fd, "chefId"));
  if (r === "acces") return;
  retour(fd, r);
}
