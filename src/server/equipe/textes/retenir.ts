/**
 * Retenir la proposition d'un texte : une ligne `will` nouvelle (jamais d'écrasement), puis la proposition est
 * écartée. Partagé par « Garder cette version » (RED-3) et « Retenir les textes retravaillés » (RED-4i).
 */
import { prisma } from "@/lib/prisma";
import { changerStatutTexte, ecrireTexte } from "@/server/equipe/textes/ecrire";

export interface PropositionRetenue {
  memberId: string;
  slug: string;
  publiee: boolean;
}

/** `null` : la ligne n'existe pas ou n'est plus une proposition. */
export async function retenirProposition(
  texteId: string,
  auteur: string,
): Promise<PropositionRetenue | null> {
  const ligne = await prisma.teamMemberTexte.findUnique({
    where: { id: texteId },
    select: {
      id: true,
      memberId: true,
      section: true,
      statut: true,
      texte: true,
      member: { select: { slug: true, status: true } },
    },
  });
  if (!ligne || ligne.statut !== "proposition") return null;
  await prisma.$transaction(async (tx) => {
    await ecrireTexte(
      {
        memberId: ligne.memberId,
        section: ligne.section,
        version: "will",
        statut: "en_vigueur",
        texte: ligne.texte,
        auteur,
        changeLeFond: false,
      },
      tx,
    );
    await changerStatutTexte(ligne.id, "proposition", "ecartee", tx);
    await tx.teamMemberEvent.create({
      data: {
        memberId: ligne.memberId,
        action: "texte_version_retenue",
        actor: auteur,
        details: { section: ligne.section },
      },
    });
  });
  return {
    memberId: ligne.memberId,
    slug: ligne.member.slug,
    publiee: ligne.member.status === "publie",
  };
}
