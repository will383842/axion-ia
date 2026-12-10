// Réseau d'apporteurs — les COORDONNÉES SÉPARÉES d'une entreprise présentée (2026-12-10, décision de Will) :
// prénom et nom de famille de la personne rencontrée, adresse de l'établissement et son origine.
//
// Table séparée, sans clé étrangère, tolérante à son absence EN LECTURE (fenêtre app/worker), comme
// `presentation_etablissement`. Une présentation SANS ligne est d'avant : elle garde son `personneNom`
// d'origine, jamais découpé. L'ÉCRITURE ne rattrape rien : elle est dans la transaction de création.
// Prénom, nom de famille et adresse sont chiffrés (`encryptPii`) ; l'origine ne porte aucune personne.
//
// L'export art. 15 et l'effacement RGPD lisent et anonymisent la table dans `rgpd-reseau-apporteur.ts` et
// `rgpd-erase.ts` (la ligne est ANONYMISÉE, jamais supprimée).
//
// ⚠️ Atteint par le WORKER : aucun `server-only`.

import { decryptPii, encryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";

import type { OrigineAdresse } from "./origines-adresse";
import { tableAbsente } from "./reservation-presentation";

export { ORIGINES_ADRESSE, type OrigineAdresse } from "./origines-adresse";

export interface CoordonneesPresentation {
  prenom: string;
  nomFamille: string;
  adresse: string;
  origine: OrigineAdresse;
}

export interface CoordonneesLues {
  prenom: string | null;
  nomFamille: string | null;
  adresse: string | null;
  origine: string | null;
}

/** « Prénom Nom » : la valeur écrite dans l'ancien `personneNom` pour les nouvelles déclarations. */
export function nomAffiche(prenom: string, nomFamille: string): string {
  return `${prenom.trim()} ${nomFamille.trim()}`.trim();
}

/** Ne rattrape AUCUNE erreur (pas même la table absente) : la transaction de création s'annule. */
export async function enregistrerCoordonnees(
  presentationId: string,
  c: CoordonneesPresentation,
  db: Pick<typeof prisma, "presentationCoordonnees"> = prisma,
): Promise<void> {
  await db.presentationCoordonnees.create({
    data: {
      presentationId,
      personnePrenom: encryptPii(c.prenom.trim()),
      personneNomFamille: encryptPii(c.nomFamille.trim()),
      adresse: encryptPii(c.adresse.trim()),
      adresseOrigine: c.origine,
    },
  });
}

/** Les coordonnées des présentations ; sans ligne ou table absente : absentes de la carte. */
export async function lireCoordonnees(
  ids: readonly string[],
): Promise<Map<string, CoordonneesLues>> {
  const m = new Map<string, CoordonneesLues>();
  if (ids.length === 0) return m;
  try {
    const ls = await prisma.presentationCoordonnees.findMany({
      where: { presentationId: { in: [...ids] } },
      select: {
        presentationId: true,
        personnePrenom: true,
        personneNomFamille: true,
        adresse: true,
        adresseOrigine: true,
      },
    });
    for (const l of ls)
      m.set(l.presentationId, {
        prenom: decryptPii(l.personnePrenom),
        nomFamille: decryptPii(l.personneNomFamille),
        adresse: decryptPii(l.adresse),
        origine: l.adresseOrigine,
      });
  } catch (err) {
    if (!tableAbsente(err)) throw err;
  }
  return m;
}
