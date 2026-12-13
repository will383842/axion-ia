/**
 * Neutralisation RGPD des changements d'adresse e-mail d'un apporteur (plan 2026-12-12, lot 2, §7 point 7).
 *
 * « On ne purge pas les personnes » : la ligne de `apporteur_changements_email` est une preuve de sécurité (qui a
 * demandé, confirmé ou contesté, depuis quel appareil, quand), conservée. À l'effacement, seules les ADRESSES sont
 * vidées : les deux adresses chiffrées et leurs empreintes passent à `NULL`, les deux masques à « [effacé] », et
 * `efface_at` est posé (c'est ce que le CHECK de la table exige quand les adresses chiffrées sont absentes).
 * Jamais de suppression : un `updateMany`, rien d'autre.
 *
 * Module sans `server-only`, sans import de la base : le client (ou la transaction) est passé par l'appelant.
 */

export const MASQUE_EFFACE = "[effacé]";

/** Le strict nécessaire d'un client Prisma ou d'un client de transaction. */
export interface ClientChangementsEmail {
  readonly apporteurChangementEmail: {
    updateMany(args: {
      where: { apporteurId: string; effaceAt: null };
      data: {
        ancienEmail: null;
        nouvelEmail: null;
        ancienEmailHash: null;
        nouvelEmailHash: null;
        ancienMasque: string;
        nouveauMasque: string;
        effaceAt: Date;
      };
    }): PromiseLike<{ count: number }>;
  };
}

/** Rend le nombre de lignes neutralisées. Idempotent : une ligne déjà neutralisée n'est pas retouchée. */
export async function neutraliserChangementsEmail(
  client: ClientChangementsEmail,
  apporteurId: string,
  maintenant: Date,
): Promise<number> {
  const r = await client.apporteurChangementEmail.updateMany({
    where: { apporteurId, effaceAt: null },
    data: {
      ancienEmail: null,
      nouvelEmail: null,
      ancienEmailHash: null,
      nouvelEmailHash: null,
      ancienMasque: MASQUE_EFFACE,
      nouveauMasque: MASQUE_EFFACE,
      effaceAt: maintenant,
    },
  });
  return r.count;
}
