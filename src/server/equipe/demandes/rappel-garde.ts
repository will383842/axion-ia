/**
 * Rappel « une heure avant la fin de l'offre » : un choix de l'apporteur, NON coché par défaut (décision du 17/12/2026).
 *
 * Stocké sans migration, dans `site_settings` : une ligne `equipe.demandes.rappel.<apporteurId>` = `{ "actif": true }`
 * n'existe que si l'apporteur a coché la case ; décocher la supprime. Aucune ligne = pas de rappel.
 * Lecture sûre : toute erreur = pas de rappel. Sans `server-only` : lu aussi par le worker.
 */
import { prisma } from "@/lib/prisma";

export const PREFIXE_RAPPEL_GARDE = "equipe.demandes.rappel.";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Db = Pick<typeof prisma, "siteSetting">;

const cle = (apporteurId: string) => `${PREFIXE_RAPPEL_GARDE}${apporteurId}`;

/** Cet apporteur a-t-il demandé le rappel ? Non par défaut, et sur toute erreur. */
export async function rappelGardeActif(apporteurId: string, db: Db = prisma): Promise<boolean> {
  if (!UUID.test(apporteurId)) return false;
  try {
    const l = await db.siteSetting.findUnique({
      where: { key: cle(apporteurId) },
      select: { value: true },
    });
    return (l?.value as { actif?: unknown } | null | undefined)?.actif === true;
  } catch {
    return false;
  }
}

/** Coche ou décoche le rappel. Rend `false` si l'écriture n'a pas pu se faire. */
export async function choisirRappelGarde(
  apporteurId: string,
  actif: boolean,
  db: Db = prisma,
): Promise<boolean> {
  if (!UUID.test(apporteurId)) return false;
  try {
    if (actif) {
      await db.siteSetting.upsert({
        where: { key: cle(apporteurId) },
        create: {
          key: cle(apporteurId),
          value: { actif: true },
          category: "general",
          description: "Rappel avant la fin d'une offre (choix de l'apporteur)",
        },
        update: { value: { actif: true } },
      });
    } else {
      await db.siteSetting.deleteMany({ where: { key: cle(apporteurId) } });
    }
    return true;
  } catch {
    return false;
  }
}

/** Les apporteurs qui ont coché le rappel (pour le passage planifié). Erreur : liste vide. */
export async function apporteursAvecRappel(db: Db = prisma): Promise<string[]> {
  try {
    const lignes = await db.siteSetting.findMany({
      where: { key: { startsWith: PREFIXE_RAPPEL_GARDE } },
      select: { key: true, value: true },
      take: 5000,
    });
    return lignes
      .filter((l) => (l.value as { actif?: unknown } | null)?.actif === true)
      .map((l) => l.key.slice(PREFIXE_RAPPEL_GARDE.length))
      .filter((id) => UUID.test(id));
  } catch {
    return [];
  }
}
