"use server";

/**
 * Actions de la console « Collaborateurs » pour la mise en forme automatique des textes (RED-3) :
 * relancer, améliorer encore, garder ou écarter une proposition. Rôle administrateur revérifié dans
 * CHAQUE action. « Garder » n'écrase rien : une ligne `will` nouvelle, puis la proposition est écartée.
 *
 * ⚠️ Module `"use server"` : il n'exporte QUE des fonctions asynchrones.
 */
import { redirect } from "next/navigation";

import { prisma } from "@/lib/prisma";
import { revaliderFicheEquipe } from "@/lib/equipe/revalider";
import { idSchema } from "@/lib/equipe/console/schemas";
import { exigerAdministrateur, type AdministrateurEquipe } from "@/server/equipe-garde";
import { demanderAmelioration, type OrigineDemande } from "@/server/equipe/textes/demander";
import { changerStatutTexte, ecrireTexte } from "@/server/equipe/textes/ecrire";

async function adminOuRefus(): Promise<AdministrateurEquipe | null> {
  try {
    return await exigerAdministrateur();
  } catch {
    return null;
  }
}

/** Chemin relatif de la console seulement (jamais une adresse extérieure). */
function cheminRetour(fd: FormData): string {
  const brut = String(fd.get("retour") ?? "");
  return brut.startsWith("/") && !brut.startsWith("//") && !brut.includes("\\")
    ? brut.split("?")[0]!
    : "/";
}

function aller(retour: string, resultat: string): never {
  return redirect(`${retour}?amelioration=${resultat}`);
}

async function demander(fd: FormData, origine: OrigineDemande): Promise<void> {
  const retour = cheminRetour(fd);
  const admin = await adminOuRefus();
  if (!admin) aller(retour, "refus");
  const id = idSchema.safeParse(fd.get("memberId"));
  if (!id.success) aller(retour, "indisponible");
  const r = await demanderAmelioration({
    memberId: id.data,
    origine,
    demandePar: admin.userId,
  });
  if (r.ok) aller(retour, "lancee");
  aller(
    retour,
    r.motif === "eteint"
      ? "eteinte"
      : r.motif === "deja_en_cours"
        ? "en-cours"
        : r.motif === "limite"
          ? "limite"
          : "indisponible",
  );
}

export async function relancerAmeliorationAction(fd: FormData): Promise<void> {
  await demander(fd, "console_relancer");
}

/** Sur une fiche non publiée le résultat devient `en_vigueur` ; sur une fiche publiée, `proposition` (RED-1b). */
export async function ameliorerEncoreAction(fd: FormData): Promise<void> {
  await demander(fd, "console_ameliorer_encore");
}

export async function garderPropositionAction(fd: FormData): Promise<void> {
  const retour = cheminRetour(fd);
  const admin = await adminOuRefus();
  if (!admin) aller(retour, "refus");
  const id = idSchema.safeParse(fd.get("texteId"));
  if (!id.success) aller(retour, "indisponible");

  const ligne = await prisma.teamMemberTexte.findUnique({
    where: { id: id.data },
    select: {
      id: true,
      memberId: true,
      section: true,
      statut: true,
      texte: true,
      member: { select: { slug: true, status: true } },
    },
  });
  if (!ligne || ligne.statut !== "proposition") aller(retour, "indisponible");

  await prisma.$transaction(async (tx) => {
    await ecrireTexte(
      {
        memberId: ligne.memberId,
        section: ligne.section,
        version: "will",
        statut: "en_vigueur",
        texte: ligne.texte,
        auteur: admin.userId,
        changeLeFond: false,
      },
      tx,
    );
    await changerStatutTexte(ligne.id, "proposition", "ecartee", tx);
    await tx.teamMemberEvent.create({
      data: {
        memberId: ligne.memberId,
        action: "texte_version_retenue",
        actor: admin.userId,
        details: { section: ligne.section },
      },
    });
  });
  if (ligne.member.status === "publie") await revaliderFicheEquipe(ligne.member.slug);
  aller(retour, "gardee");
}

export async function ecarterPropositionAction(fd: FormData): Promise<void> {
  const retour = cheminRetour(fd);
  const admin = await adminOuRefus();
  if (!admin) aller(retour, "refus");
  const id = idSchema.safeParse(fd.get("texteId"));
  if (!id.success) aller(retour, "indisponible");
  await changerStatutTexte(id.data, "proposition", "ecartee");
  aller(retour, "ecartee");
}
