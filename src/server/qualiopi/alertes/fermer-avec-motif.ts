import { prisma } from "@/lib/prisma";
import { CLE_MOTIF, enObjet } from "@/lib/alertes/motif-fermeture";

/** `update` filtré sur `resolue: false` : déjà fermée ailleurs (P2025), on la laisse telle quelle. */
export async function sauterSiAbsente(ecriture: PromiseLike<unknown>): Promise<boolean> {
  try {
    await ecriture;
    return true;
  } catch (e) {
    if ((e as { code?: string } | null)?.code === "P2025") return false;
    throw e;
  }
}

/**
 * Ferme des alertes en écrivant pourquoi. Une seule commande pour celles sans métadonnées (le cas
 * courant) ; une par alerte pour les autres, dont les métadonnées sont conservées.
 */
export async function fermerAvecMotif(
  alertes: ReadonlyArray<{ readonly id: string; readonly metadata?: unknown }>,
  motif: string,
): Promise<number> {
  const resolueAt = new Date();
  const nues = alertes.filter((a) => Object.keys(enObjet(a.metadata)).length === 0);
  let fermees = 0;
  if (nues.length > 0) {
    const { count } = await prisma.alerteSysteme.updateMany({
      where: { id: { in: nues.map((a) => a.id) }, resolue: false },
      data: { resolue: true, resolueAt, metadata: { [CLE_MOTIF]: motif } },
    });
    fermees += count;
  }
  for (const a of alertes) {
    if (nues.includes(a)) continue;
    const ecrite = await sauterSiAbsente(
      prisma.alerteSysteme.update({
        where: { id: a.id, resolue: false },
        data: {
          resolue: true,
          resolueAt,
          metadata: { ...enObjet(a.metadata), [CLE_MOTIF]: motif } as never,
        },
      }),
    );
    if (ecrite) fermees += 1;
  }
  return fermees;
}
