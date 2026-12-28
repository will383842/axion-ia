/**
 * « Un candidat demande son contrat » : l'alerte naît d'un clic, et restait ouverte après l'envoi du
 * contrat. Elle se ferme sur une PREUVE (contrat parti après la demande, signé, ou dossier clos),
 * jamais par ancienneté. Une panne de lecture ne ferme rien.
 */
import { prisma } from "@/lib/prisma";
import { origineEnBaseGroupee } from "@/features/apporteurs-reseau/expiration-lien";
import { fermerAvecMotif } from "./fermer-avec-motif";
import { MOTIF_CONTRAT_PARTI } from "@/lib/alertes/motif-fermeture";

const CODE = "apporteur_contrat_demande";
const STATUTS_AVEC_SUITE: readonly string[] = ["signe", "refuse", "resilie"];

export async function fermerDemandesDeContratServies(): Promise<number> {
  try {
    const lues = await prisma.alerteSysteme.findMany({
      where: { code: CODE, resolue: false, cibleId: { not: null } },
      select: { id: true, code: true, cibleId: true, createdAt: true, metadata: true },
    });
    const ouvertes = lues.filter((a) => a.code === CODE && a.cibleId !== null);
    if (ouvertes.length === 0) return 0;

    const dossiers = await prisma.apporteurReseau.findMany({
      where: { submissionId: { in: ouvertes.map((a) => a.cibleId as string) } },
      select: { id: true, submissionId: true, statut: true, signeParApporteurAt: true },
    });
    if (dossiers.length === 0) return 0;
    const envois = await origineEnBaseGroupee(dossiers, { partisSeulement: true });

    const servies = ouvertes.filter((a) => {
      const d = dossiers.find((x) => x.submissionId === a.cibleId);
      if (!d) return false;
      if (d.signeParApporteurAt !== null || STATUTS_AVEC_SUITE.includes(d.statut)) return true;
      const parti = envois.get(d.id) ?? null;
      return parti !== null && parti.getTime() >= a.createdAt.getTime();
    });
    return servies.length === 0 ? 0 : await fermerAvecMotif(servies, MOTIF_CONTRAT_PARTI);
  } catch (err) {
    console.error(
      "[alertes] fermeture des demandes de contrat impossible (fail-soft) :",
      err instanceof Error ? err.name : "inconnue",
    );
    return 0;
  }
}
