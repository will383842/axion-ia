/**
 * Lecture / écriture des deux interrupteurs de demandes d'avis (L9, L10).
 * Stockés dans `SiteSetting` (catégorie `general`) : `avis.demandes.<public>.actif` (booléen)
 * et `avis.demandes.<public>.depuis` (ISO, posé À L'ALLUMAGE, jamais ailleurs).
 * Toute lecture en erreur = ÉTEINT (on n'envoie jamais dans le doute).
 */

import { prisma } from "@/lib/prisma";
import {
  cleActif,
  cleDepuis,
  reglageDepuisValeurs,
  REGLAGE_ETEINT,
  type PublicDemandes,
  type ReglageDemandes,
} from "@/lib/reviews/demandes";

export async function lireReglageDemandes(p: PublicDemandes): Promise<ReglageDemandes> {
  try {
    const lignes = await prisma.siteSetting.findMany({
      where: { key: { in: [cleActif(p), cleDepuis(p)] } },
      select: { key: true, value: true },
    });
    const valeur = (k: string) => lignes.find((l) => l.key === k)?.value;
    return reglageDepuisValeurs(valeur(cleActif(p)), valeur(cleDepuis(p)));
  } catch {
    return REGLAGE_ETEINT;
  }
}

/**
 * Allume ou éteint. À l'allumage (éteint → allumé) la date `depuis` est posée à `maintenant` :
 * rien d'antérieur ne déclenchera de demande. Rallumer repose la date (jamais de rattrapage).
 * Éteindre garde la dernière date (information), sans effet : `actif = false` suffit à tout couper.
 */
export async function ecrireReglageDemandes(
  p: PublicDemandes,
  actif: boolean,
  adminId: string | null,
  maintenant: Date = new Date(),
): Promise<ReglageDemandes> {
  const avant = await lireReglageDemandes(p);
  const poserDate = actif && !avant.actif;
  const description = `Demandes d'avis automatiques (${p}) — chantier Avis.`;
  const commun = { category: "general" as const, description, updatedByAdminId: adminId };
  await prisma.$transaction([
    prisma.siteSetting.upsert({
      where: { key: cleActif(p) },
      create: { key: cleActif(p), value: actif, ...commun },
      update: { value: actif, ...commun },
    }),
    ...(poserDate
      ? [
          prisma.siteSetting.upsert({
            where: { key: cleDepuis(p) },
            create: { key: cleDepuis(p), value: maintenant.toISOString(), ...commun },
            update: { value: maintenant.toISOString(), ...commun },
          }),
        ]
      : []),
  ]);
  return { actif, depuis: poserDate ? maintenant : avant.depuis };
}
