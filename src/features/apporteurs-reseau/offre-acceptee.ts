// Offre de priorité (avenant [X].3, verdict final G1) : une réservation NÉE D'UNE ACCEPTATION vaut échange avec la
// personne. Elle ne peut être ni « démentie » par l'entreprise (art. 3.7) ni sanctionnée au titre du manquement de
// l'article 3.7 : l'apporteur a répondu à une demande que la personne a elle-même adressée à Axion-IA.com.
//
// L'origine se lit dans la demande liée (jamais dans la `note` de la présentation, que l'on peut modifier) :
// `presentationId` + régime « garde_v3 » + issue « acceptee ». Aucune migration. Valeurs identiques à
// `server/equipe/demandes/garde-repository.ts` (`REGIME_GARDE`, `ISSUE_ACCEPTEE`), verrouillées par un test.
//
// Une présentation DÉJÀ déclarée avant l'acceptation, puis seulement liée à la demande par le clic, n'est PAS née de
// l'acceptation : elle reste démentissable. L'acceptation crée la présentation dans la même transaction que
// `rappelPersonneAt` ; on ne retient donc que celle dont la création (`creeAt`) n'est pas antérieure à l'acceptation,
// à une tolérance d'horloge près (heure de la base contre heure de l'application). Aucune migration.
//
// Lecture sûre côté panne : colonne ou table absente = pas d'origine connue (le geste reste possible comme avant) ;
// toute autre erreur est relancée (on ne tranche pas à l'aveugle sur une sanction).
import { prisma } from "@/lib/prisma";

export const REGIME_OFFRE = "garde_v3";
export const ISSUE_OFFRE_ACCEPTEE = "acceptee";

export const MESSAGE_VAUT_ECHANGE = "Demande faite depuis la page : vaut échange (avenant [X].3).";

/** Écart d'horloge toléré entre l'heure de la base (`creeAt`) et celle de l'application (`rappelPersonneAt`). */
export const TOLERANCE_HORLOGE_MS = 5_000;

type Db = Pick<typeof prisma, "teamMemberDemande" | "presentationEntreprise">;

/** Cette présentation est-elle née de l'acceptation d'une offre de priorité ? */
export async function presentationNeeDUneAcceptation(
  presentationId: string,
  db: Db = prisma,
): Promise<boolean> {
  try {
    const d = await db.teamMemberDemande.findFirst({
      where: {
        presentationId,
        regime: REGIME_OFFRE,
        rappelPersonneIssue: ISSUE_OFFRE_ACCEPTEE,
      },
      select: { rappelPersonneAt: true },
    });
    if (d === null || !d.rappelPersonneAt) return false;
    const p = await db.presentationEntreprise.findUnique({
      where: { id: presentationId },
      select: { creeAt: true },
    });
    if (!p) return false;
    return p.creeAt.getTime() >= d.rappelPersonneAt.getTime() - TOLERANCE_HORLOGE_MS;
  } catch (e) {
    const code = (e as { code?: unknown } | null)?.code;
    if (code === "P2021" || code === "P2022") return false;
    throw e;
  }
}
