// Effacement d'un apporteur dont RIEN n'oblige à garder le dossier (ni contrat, ni commission) : ce que d'autres
// tables que la fiche portent encore de son identité professionnelle et de son compte. Les lignes restent, vidées.
// Appelé AVANT l'écriture de la fiche : une panne ici laisse l'adresse, donc la possibilité de recommencer.
import { MARQUEUR_IBAN_PURGE } from "@/features/apporteurs-reseau/iban-purge";
import { enregistrerSiret } from "@/features/apporteurs-reseau/siret-apporteur";
import { prisma } from "@/lib/prisma";

/** Table pas encore migrée (fenêtre app/worker) : rien à vider. */
async function siPresente(vider: () => Promise<unknown>): Promise<void> {
  try {
    await vider();
  } catch (err) {
    if ((err as { code?: unknown } | null)?.code !== "P2021") throw err;
  }
}

export async function viderIdentiteProfessionnelle(
  apporteurId: string,
  maintenant: Date,
): Promise<void> {
  await siPresente(() => enregistrerSiret(apporteurId, null));
  await siPresente(() =>
    prisma.apporteurRegimeTvaChangement.updateMany({
      where: { apporteurId },
      data: { numeroTva: null, numeroTvaAvant: null },
    }),
  );
  await siPresente(() =>
    prisma.apporteurReseauRetrait.updateMany({ where: { apporteurId }, data: { motif: null } }),
  );
  await siPresente(() => viderComptes(apporteurId, maintenant));
}

/**
 * Numéros de compte et RIB des demandes de changement. La base n'accepte cette écriture que sous le réglage local à
 * la transaction ; l'empreinte, les quatre derniers caractères et le navigateur y sont figés (preuve de sécurité).
 */
async function viderComptes(apporteurId: string, maintenant: Date): Promise<void> {
  const demandes = await prisma.apporteurChangementIban.findMany({
    where: { apporteurId },
    select: { id: true },
  });
  const comptes = await prisma.apporteurIbanHistorique.count({ where: { apporteurId } });
  if (demandes.length === 0 && comptes === 0) return;
  const vide = { iban: MARQUEUR_IBAN_PURGE, ibanPurgeAt: maintenant };
  await prisma.$transaction([
    prisma.$queryRaw`SELECT set_config('axion.reecriture_pii', 'purge', true)`,
    prisma.apporteurIbanHistorique.updateMany({
      where: { apporteurId, ibanPurgeAt: null },
      data: vide,
    }),
    prisma.apporteurChangementIban.updateMany({
      where: { apporteurId, ibanPurgeAt: null },
      data: vide,
    }),
    prisma.apporteurChangementIbanRib.updateMany({
      where: { demandeId: { in: demandes.map((d) => d.id) }, purgeAt: null },
      data: { octets: null, purgeAt: maintenant },
    }),
  ]);
}
