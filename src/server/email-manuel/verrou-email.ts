/**
 * Verrou de la ligne d'un e-mail écrit à la main et lecture du journal d'effacement.
 *
 * Module commun aux pièces jointes (F7), au brouillon, à l'aperçu, à l'envoi et au rejeu.
 *
 * 🔑 Toujours DEUX instructions : le verrou `FOR UPDATE` d'abord, le journal
 * `effacements_journal` ensuite. En READ COMMITTED, une instruction prend sa photo à son DÉBUT :
 * si elle attend un verrou de ligne, elle relit la ligne verrouillée à jour, mais les AUTRES tables
 * restent vues avec l'ancienne photo, et un effacement en cours serait invisible. Ne JAMAIS
 * refusionner les deux requêtes (garde de source sur tout le dossier).
 */

import { Prisma } from "../../../prisma/generated/client";

type Tx = Prisma.TransactionClient;

// READ COMMITTED explicite (et non le défaut de la base) : chaque instruction prend une photo neuve,
// ce dont la lecture du journal dépend (elle suit l'obtention du verrou de ligne).
export const OPTIONS_TRANSACTION = {
  timeout: 10_000,
  maxWait: 5_000,
  isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
} as const;

/**
 * Ce que la lecture rend de la ligne de l'e-mail. `neutralise` vient du JOURNAL d'effacement
 * (`effacements_journal`, en ajout seul, écrit par l'effacement RGPD dans la transaction qui verrouille
 * la ligne : `<id>` en mode destinataire, `<id>:contenu` en mode contenu), jamais d'une colonne de
 * l'e-mail : aucune colonne ne distingue sans faux positif un brouillon neutralisé d'un brouillon normal.
 */
export interface LigneEmail {
  readonly id: string;
  readonly statut: string;
  readonly ecrit_par_id: string | null;
  readonly neutralise: boolean | null;
}

/** Le brouillon a-t-il été neutralisé par un effacement ? Fonction pure. */
export function brouillonNeutralise(l: { neutralise: boolean | null }): boolean {
  return l.neutralise === true;
}

/** Le journal d'effacement, lu dans une instruction À PART (voir l'en-tête). */
async function lireNeutralise(client: Pick<Tx, "$queryRaw">, id: string): Promise<boolean> {
  const idMin = id.toLowerCase();
  const lignes = await client.$queryRaw<Array<{ neutralise: boolean | null }>>`
    SELECT EXISTS (SELECT 1 FROM "effacements_journal" j WHERE j."table_cible" = 'emails_manuels' AND j."ligne_id" IN (${idMin}::text, ${idMin}::text || ':contenu')) AS neutralise`;
  return lignes[0]?.neutralise === true;
}

/**
 * Verrou de la ligne de l'e-mail (même verrou que l'effacement RGPD : e-mail, puis pièces), PUIS lecture
 * du journal dans une seconde instruction.
 */
export async function lireEmailVerrouille(tx: Tx, id: string): Promise<LigneEmail | undefined> {
  const lignes = await tx.$queryRaw<Array<Omit<LigneEmail, "neutralise">>>`
    SELECT e.id, e.statut, e.ecrit_par_id FROM "emails_manuels" e WHERE e.id = ${id.toLowerCase()}::uuid FOR UPDATE`;
  const e = lignes[0];
  if (!e) return undefined;
  return { ...e, neutralise: await lireNeutralise(tx, id) };
}

/** Lecture simple (sans verrou) : évite une copie inutile, ne garantit rien. Deux instructions aussi. */
export async function lireEmail(
  client: Pick<Tx, "$queryRaw">,
  id: string,
): Promise<LigneEmail | undefined> {
  const lignes = await client.$queryRaw<Array<Omit<LigneEmail, "neutralise">>>`
    SELECT e.id, e.statut, e.ecrit_par_id FROM "emails_manuels" e WHERE e.id = ${id.toLowerCase()}::uuid`;
  const e = lignes[0];
  if (!e) return undefined;
  return { ...e, neutralise: await lireNeutralise(client, id) };
}
