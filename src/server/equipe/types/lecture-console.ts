/**
 * F2 (lot L4) : lecture de TOUS les types (actifs et inactifs) pour la console, avec l'état de leur hub.
 * Aucun cache (la console lit la base telle qu'elle est). Base en erreur : liste vide.
 */
import { prisma } from "@/lib/prisma";
import { listPublishedMembers } from "@/lib/equipe/collaborateurs";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { composerHubType, type EtatHubType } from "@/lib/equipe/hub-type";
import {
  depuisLigne,
  type LigneType,
  type TypeCollaborateur,
} from "@/lib/equipe/types-collaborateur";

export interface TypeConsole {
  readonly type: TypeCollaborateur;
  readonly etat: EtatHubType;
  /** Fiches indexables du type (N). */
  readonly n: number;
  /** Fiches publiées du type (indexables ou non) : > 0 = adresse figée. */
  readonly publiees: number;
}

export async function lireTypesConsole(): Promise<TypeConsole[]> {
  try {
    const [lignes, membres] = await Promise.all([
      prisma.teamMemberType.findMany({ orderBy: [{ ordre: "asc" }, { slug: "asc" }] }),
      listPublishedMembers(),
    ]);
    const logoPhoto = await interrupteurEquipeActif(CLES_EQUIPE.logoPhoto).catch(() => false);
    return (lignes as LigneType[]).map((l) => {
      const type = depuisLigne(l);
      const hub = composerHubType(type, membres, [], logoPhoto);
      return {
        type,
        etat: hub.etat,
        n: hub.total,
        publiees: membres.filter((m) => m.category === type.slug).length,
      };
    });
  } catch {
    return [];
  }
}
