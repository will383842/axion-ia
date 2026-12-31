// RATTRAPAGE, UNE SEULE FOIS : les lignes qu'une ancienne règle a rangées d'office sur la seule foi d'une
// adresse « noreply » reviennent dans « À traiter » (`estDemandeSousAdresseRobot`).
//
// Seules les lignes encore rangées AUTOMATIQUEMENT (`message-automatique`) : ni traitées, ni reprises à la
// main, ni écartées. Une écriture sur la ligne existante, jamais de nouvelle ligne. Seuls les en-têtes des
// lignes candidates sont relus ; illisibles, la ligne revient quand même.

import { PII_DECRYPT_PLACEHOLDER, decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import type { Entetes } from "@/lib/commercial-application/reponse-entrante";
import type { ClientZohoMail } from "@/server/zoho-mail/client";
import { estCategorie, type MotifRangement } from "./categories";
import { estDemandeSousAdresseRobot } from "./classer";

export const CLE_REPECHAGE = "emails-non-ranges.repechage";
/** Numéro de la règle appliquée : un état qui le porte avec `fini` ne relit plus rien. */
const REGLE = 3;
const LECTURES_MAX = 100;

const RANGEE_D_OFFICE = {
  rangeLe: { not: null },
  rangeMotif: "message-automatique" satisfies MotifRangement,
  traiteLe: null,
  ecarteLe: null,
} as const;

function dechiffrer(chiffre: string): string | null {
  try {
    const clair = decryptPii(chiffre);
    return clair && clair !== PII_DECRYPT_PLACEHOLDER ? clair.trim() : null;
  } catch {
    return null;
  }
}

/** Nombre de lignes remises à traiter ; `undefined` : déjà fait. Inachevé, il reprend au passage suivant. */
export async function repecherLignesRangees(
  client: Pick<ClientZohoMail, "lireEntetes">,
  maintenant: Date,
  finMs: number,
): Promise<number | undefined> {
  const etat = (await prisma.setting.findUnique({ where: { key: CLE_REPECHAGE } }))?.value as {
    regle?: unknown;
    fini?: unknown;
    apres?: unknown;
  } | null;
  if (etat?.regle === REGLE && etat.fini === true) return undefined;
  let apres = etat?.regle === REGLE && typeof etat.apres === "string" ? etat.apres : null;
  const lignes = await prisma.emailNonRange.findMany({
    where: { ...RANGEE_D_OFFICE, ...(apres ? { id: { gt: apres } } : {}) },
    select: {
      id: true,
      zohoMessageId: true,
      zohoFolderId: true,
      adresseChiffree: true,
      objetChiffre: true,
      categorie: true,
      aPieceJointe: true,
    },
    orderBy: { id: "asc" },
  });

  let lectures = 0;
  let remises = 0;
  let fini = true;
  for (const l of lignes) {
    const adresse = dechiffrer(l.adresseChiffree);
    const candidate = {
      adresse: adresse ?? "",
      objet: (l.objetChiffre ? dechiffrer(l.objetChiffre) : null) ?? "",
      categorie: estCategorie(l.categorie) ? l.categorie : ("autre" as const),
      aPieceJointe: l.aPieceJointe,
    };
    if (adresse && estDemandeSousAdresseRobot({ ...candidate, entetes: null })) {
      if (lectures >= LECTURES_MAX || Date.now() >= finMs) {
        fini = false;
        break;
      }
      lectures += 1;
      let entetes: Entetes | null = null;
      try {
        entetes = await client.lireEntetes(l.zohoFolderId ?? "", l.zohoMessageId);
      } catch {
        // En-têtes illisibles (message déplacé, Zoho muet) : dans le doute, la ligne revient.
      }
      if (estDemandeSousAdresseRobot({ ...candidate, entetes })) {
        // Les conditions sont redites à l'écriture : un humain a pu agir entre-temps.
        const r = await prisma.emailNonRange.updateMany({
          where: { ...RANGEE_D_OFFICE, id: l.id },
          data: { rangeLe: null, rangeMotif: null },
        });
        remises += r.count;
      }
    }
    apres = l.id;
  }

  const value = { regle: REGLE, fini, apres, le: maintenant.toISOString() };
  await prisma.setting.upsert({
    where: { key: CLE_REPECHAGE },
    create: {
      key: CLE_REPECHAGE,
      value,
      description: "Relevé des e-mails non rangés : rattrapage unique des lignes rangées à tort.",
    },
    update: { value },
  });
  return remises;
}
