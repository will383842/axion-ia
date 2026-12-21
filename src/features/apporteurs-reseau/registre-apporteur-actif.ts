/**
 * L'entreprise de l'apporteur est-elle fermée au registre public ? (aucun contrat ni commission
 * sans SIREN actif).
 *
 * Pas de `import "server-only"` : ce module tourne aussi dans le worker. Il n'importe pas
 * `verification.ts`.
 *
 * Source : la ligne `ApporteurControleRegistre`, remplie chaque semaine par `controlerUn`. Le relevé
 * peut donc avoir jusqu'à 7 jours de retard ; l'autofacture, elle, relit le registre en direct et
 * rattrape l'écart. Un seul relevé « fermee » suffit à bloquer ; « introuvable » et « aucun relevé »
 * ne bloquent pas.
 *
 * Exception : une entreprise cessée avec un justificatif d'immatriculation « Conforme » jugé il y a
 * 90 jours au plus (`preuveRecenteDe`) ne bloque pas.
 */
import { preuveRecenteDe } from "./preuve-immatriculation";

/** Le sous-ensemble de Prisma lu ici (le client réel ou une transaction). */
export interface DbRegistreApporteur {
  apporteurControleRegistre: {
    findUnique(args: {
      where: { apporteurId: string };
      select: { etat: true };
    }): Promise<{ etat: string } | null>;
  };
  pieceApporteur: {
    findMany(args: {
      where: {
        apporteurId: string;
        type: "immatriculation";
        statut: "conforme";
        remplaceeAt: null;
        purgeeAt: null;
        verifieeAt: { not: null };
      };
      select: { id: true; type: true; statut: true; verifieeAt: true };
    }): Promise<{ id: string; type: string; statut: string; verifieeAt: Date | null }[]>;
  };
}

function tableAbsente(err: unknown): boolean {
  return !!err && typeof err === "object" && (err as { code?: unknown }).code === "P2021";
}

/**
 * `true` : l'entreprise est fermée au registre et aucun justificatif récent ne la couvre.
 * Table absente (migration pas passée) : `false`. Toute autre erreur est relancée : l'appelant
 * décide (refus, ou attente au passage suivant).
 */
export async function entrepriseApporteurBloquee(
  db: DbRegistreApporteur,
  apporteurId: string,
  maintenant: Date = new Date(),
): Promise<boolean> {
  try {
    const ligne = await db.apporteurControleRegistre.findUnique({
      where: { apporteurId },
      select: { etat: true },
    });
    if (!ligne || ligne.etat !== "fermee") return false;
    const pieces = await db.pieceApporteur.findMany({
      where: {
        apporteurId,
        type: "immatriculation",
        statut: "conforme",
        remplaceeAt: null,
        purgeeAt: null,
        verifieeAt: { not: null },
      },
      select: { id: true, type: true, statut: true, verifieeAt: true },
    });
    return preuveRecenteDe(pieces, maintenant) === null;
  } catch (err) {
    if (tableAbsente(err)) return false;
    throw err;
  }
}
