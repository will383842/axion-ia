// Article 15.4 de l'avenant « option d'appel » : la fin de l'avenant, lue dans une transaction.
// Fichier à part, sans `server-only` ni gros import : atteint par le worker éventuellement.
import { VERSION_AVENANT_APPEL } from "@/features/apporteurs-reseau/avenant-page/texte-option-appel";
import type { prisma } from "@/lib/prisma";

/**
 * L'avenant de l'option d'appel de cet apporteur a-t-il PRIS FIN à `date` (article 15.4) ? Vrai SEULEMENT si
 * l'apporteur a déjà accepté cet avenant (au moins une ligne de la version) ET qu'aucune ligne n'est encore vivante :
 * une ligne `accepte`, ou une ligne `retire` dont le `retire_at` est dans le futur (préavis de la Société), la garde
 * vivante. Une ligne acceptée plus tard (nouvelle proposition) rend donc « pas fini ».
 * Sert à refuser la PRISE d'une offre non prise ; ne dit rien d'une option déjà prise (elle se poursuit).
 * Fermé dans l'autre sens que `avenantAppelEnVigueur` : délégué absent ou aucune ligne = faux (rien ne change pour
 * une demande qui n'a jamais eu d'avenant à finir) ; une erreur de lecture remonte et fait échouer la transaction
 * (dans le doute, pas de prise). Lit UNIQUEMENT par `db` (la transaction).
 */
export async function avenantAppelFini(
  apporteurId: string,
  date: Date,
  db: Partial<Pick<typeof prisma, "teamPageAvenant">>,
): Promise<boolean> {
  const avenants = db.teamPageAvenant;
  if (typeof avenants?.findMany !== "function") return false;
  const lignes = await avenants.findMany({
    where: {
      apporteurId,
      version: VERSION_AVENANT_APPEL,
      statut: { in: ["accepte", "retire"] },
      accepteAt: { not: null },
    },
    select: { statut: true, retireAt: true },
  });
  if (lignes.length === 0) return false;
  const vivante = lignes.some(
    (l) =>
      l.statut === "accepte" ||
      (l.statut === "retire" && l.retireAt !== null && l.retireAt.getTime() > date.getTime()),
  );
  return !vivante;
}
