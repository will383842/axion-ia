// Lecture de la présence par région pour la page Rejoindre. Stub-aware : base stub ou table absente
// = liste vide (toutes les régions « place libre »), sans appeler Prisma au build.
import { listPublishedMembers } from "@/lib/equipe/collaborateurs";
import { composerPresenceRegions, type PresenceRegion } from "@/lib/equipe/presence-par-region";

export async function chargerPresenceRegions(): Promise<PresenceRegion[]> {
  let membres: Awaited<ReturnType<typeof listPublishedMembers>> = [];
  try {
    membres = await listPublishedMembers();
  } catch {
    membres = [];
  }
  return composerPresenceRegions(membres);
}
