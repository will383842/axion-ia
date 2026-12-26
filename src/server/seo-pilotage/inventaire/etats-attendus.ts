/** État attendu (inventaire) d'une liste de chemins du site. Lecture seule ; un chemin inconnu est absent. */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { normaliserAdresse } from "./adresse";

const TAILLE_LOT = 2_000;

export async function lireEtatsAttendus(
  prisma: Pick<PrismaClient, "seoUrlConnue">,
  chemins: ReadonlyArray<string>,
): Promise<Map<string, string>> {
  const parAdresse = new Map<string, string>();
  for (const c of chemins) {
    const adresse = normaliserAdresse(c)?.adresse;
    if (adresse) parAdresse.set(adresse, c);
  }
  const adresses = [...parAdresse.keys()];
  const etats = new Map<string, string>();
  for (let i = 0; i < adresses.length; i += TAILLE_LOT) {
    const lignes = await prisma.seoUrlConnue.findMany({
      where: { adresse: { in: adresses.slice(i, i + TAILLE_LOT) } },
      select: { adresse: true, etatAttendu: true },
    });
    for (const l of lignes) etats.set(parAdresse.get(l.adresse)!, l.etatAttendu);
  }
  return etats;
}
