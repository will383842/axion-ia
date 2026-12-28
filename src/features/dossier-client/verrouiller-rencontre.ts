/**
 * Verrouiller un rendez-vous pour un geste qui écrit selon sa fiche.
 *
 * UN SEUL ORDRE, partout : les FICHES (par identifiant), PUIS le rendez-vous.
 * C'est celui de la fusion, de « Défaire » et de la suppression. L'ordre inverse
 * s'interbloque : tenir le rendez-vous puis écrire une ligne qui référence une
 * fiche attend la fusion, qui tient la fiche et attend le rendez-vous.
 *
 * · Les fiches en `FOR KEY SHARE` : assez pour attendre une fusion (`FOR UPDATE`),
 *   sans gêner deux gestes ordinaires entre eux.
 * · Le rendez-vous en `FOR NO KEY UPDATE` par défaut : les écritures du circuit
 *   qui le référencent passent. « Déplacer » change sa fiche : `FOR UPDATE`.
 * · La fiche du rendez-vous se lit d'abord sans verrou. Si elle a changé pendant
 *   l'attente, on prend la nouvelle SANS ATTENDRE (`NOWAIT` : on ne peut pas
 *   attendre une fiche en tenant le rendez-vous) ; si elle est tenue, la
 *   transaction est annulée et l'appelant la rejoue (`reessayerSiInterblocage`).
 *
 * À appeler en PREMIER dans la transaction.
 */

import type { Tx } from "./base";
import { FichesDeplaceesPendantLeVerrou } from "./couper-acces-espace-client";

/** `55P03` : verrou non obtenu sous `NOWAIT`. */
function estVerrouIndisponible(x: unknown): boolean {
  if (typeof x !== "object" || x === null) return false;
  const c = x as { code?: unknown; meta?: { code?: unknown }; message?: unknown };
  if (c.code === "55P03" || c.meta?.code === "55P03") return true;
  return typeof c.message === "string" && /\b55P03\b/.test(c.message);
}

async function ficheDe(tx: Tx, rencontreId: string): Promise<string | null> {
  const r = await tx.rencontre.findUnique({
    where: { id: rencontreId },
    select: { clientId: true },
  });
  return r?.clientId ?? null;
}

export async function verrouillerFichesPuisRencontre(
  tx: Tx,
  rencontreId: string,
  options: {
    /** Les autres fiches que le geste écrit (fiche d'arrivée). */
    readonly autresFiches?: readonly string[];
    /** Vrai si le geste change la fiche du rendez-vous. */
    readonly changeDeFiche?: boolean;
  } = {},
): Promise<void> {
  const fiche = await ficheDe(tx, rencontreId);
  const tenues = new Set(options.autresFiches ?? []);
  if (fiche !== null) tenues.add(fiche);
  if (tenues.size > 0) {
    await tx.$queryRaw`SELECT id FROM clients WHERE id = ANY(${[...tenues]}::uuid[]) ORDER BY id FOR KEY SHARE`;
  }
  if (options.changeDeFiche) {
    await tx.$queryRaw`SELECT id FROM rencontres WHERE id = ${rencontreId}::uuid FOR UPDATE`;
  } else {
    await tx.$queryRaw`SELECT id FROM rencontres WHERE id = ${rencontreId}::uuid FOR NO KEY UPDATE`;
  }
  const apres = await ficheDe(tx, rencontreId);
  if (apres === null || tenues.has(apres)) return;
  try {
    await tx.$queryRaw`SELECT id FROM clients WHERE id = ${apres}::uuid FOR KEY SHARE NOWAIT`;
  } catch (e) {
    if (!estVerrouIndisponible(e)) throw e;
    throw new FichesDeplaceesPendantLeVerrou(
      "La fiche de ce rendez-vous est en train de changer : réessayez.",
    );
  }
}
