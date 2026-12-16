/**
 * Changement d'adresse e-mail : les BLOCAGES lus en base (correction de la PR 3592, paquet A).
 *
 * Deux questions, partagées par le cœur (demande, confirmation), le changement d'IBAN et l'écran de validation :
 *  - quand l'adresse d'un apporteur a-t-elle changé pour la dernière fois (retours en arrière compris) ?
 *  - une opposition « sans retour » est-elle encore active (accès coupé, adresse de la fiche douteuse) ?
 *
 * Sans `server-only`. Table absente (P2021) : « pas de blocage » (le service est de toute façon fermé).
 */

import { prisma } from "@/lib/prisma";

import { MOTIF_OPPOSITION_SANS_RETOUR, dateDuChangement } from "./changement-email-regles";

function tableAbsente(err: unknown): boolean {
  return !!err && typeof err === "object" && (err as { code?: unknown }).code === "P2021";
}

export type OrigineChangement = "espace" | "console";

/**
 * Date du dernier changement d'adresse EFFECTIF postérieur à `depuis` : une ligne confirmée, ou une ligne remise en
 * arrière (datée par l'opposition : l'adresse a alors bougé une seconde fois). `null` si aucun.
 */
export async function dernierChangementAdresse(
  apporteurId: string,
  depuis: Date,
  opts?: { origines?: ReadonlyArray<OrigineChangement> },
): Promise<Date | null> {
  try {
    const lignes = await prisma.apporteurChangementEmail.findMany({
      where: {
        apporteurId,
        ...(opts?.origines ? { origine: { in: [...opts.origines] } } : {}),
        OR: [
          { statut: "confirmee", confirmeeAt: { gt: depuis } },
          { statut: "annulee_retour", opposeeAt: { gt: depuis } },
          { statut: "annulee_retour", opposeeAt: null, confirmeeAt: { gt: depuis } },
        ],
      },
      // Les plus récents d'abord : le plafond de 20 ne peut pas écarter le changement le plus récent.
      orderBy: [
        { opposeeAt: { sort: "desc", nulls: "last" } },
        { confirmeeAt: { sort: "desc", nulls: "last" } },
      ],
      take: 20,
      select: {
        statut: true,
        confirmeeAt: true,
        opposeeAt: true,
        ancienEmailHash: true,
        nouvelEmailHash: true,
      },
    });
    let plus: Date | null = null;
    for (const l of lignes) {
      // Une ligne de VÉRIFICATION (ancien = nouveau : « Adresse vérifiée par appel ») n'est pas un changement.
      if (l.ancienEmailHash && l.ancienEmailHash === l.nouvelEmailHash) continue;
      const d = dateDuChangement(l);
      if (d && d.getTime() > depuis.getTime() && (!plus || d.getTime() > plus.getTime())) plus = d;
    }
    return plus;
  } catch (err) {
    if (tableAbsente(err)) return null;
    throw err;
  }
}

/**
 * Une opposition « sans retour » est-elle active ? Oui s'il existe une ligne marquée dont l'opposition est
 * POSTÉRIEURE à la dernière correction d'adresse faite par la console (celle-ci lève la marque).
 */
export async function oppositionSansRetourActive(
  apporteurId: string,
  client: Pick<typeof prisma, "apporteurChangementEmail"> = prisma,
): Promise<boolean> {
  try {
    const marques = await client.apporteurChangementEmail.findMany({
      where: { apporteurId, motifAbandon: MOTIF_OPPOSITION_SANS_RETOUR },
      select: { opposeeAt: true },
    });
    if (marques.length === 0) return false;
    const console = await client.apporteurChangementEmail.findFirst({
      where: { apporteurId, origine: "console", statut: "confirmee" },
      orderBy: { confirmeeAt: "desc" },
      select: { confirmeeAt: true },
    });
    const seuil = console?.confirmeeAt?.getTime() ?? Number.NEGATIVE_INFINITY;
    return marques.some((m) => (m.opposeeAt?.getTime() ?? Number.NEGATIVE_INFINITY) > seuil);
  } catch (err) {
    if (tableAbsente(err)) return false;
    throw err;
  }
}
