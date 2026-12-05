/** Lecture console des invitations (L9, L10) : adresse MASQUÉE, jamais en clair. */

import { prisma } from "@/lib/prisma";
import { jobIdDemande } from "@/lib/reviews/demandes-avis";
import { decryptPii } from "@/lib/pii-crypto";
import {
  etatInvitation,
  masquerAdresse,
  type EtatInvitation,
  type PublicDemandes,
} from "@/lib/reviews/demandes";

export interface LigneInvitation {
  readonly id: string;
  readonly etat: EtatInvitation;
  readonly adresseMasquee: string;
  readonly role: string | null;
  readonly offre: string | null;
  readonly entreprise: string | null;
  readonly creeAt: Date;
  readonly envoyeeAt: Date | null;
  readonly relanceAt: Date | null;
  readonly utiliseeAt: Date | null;
  readonly expireAt: Date;
  readonly revocationMotif: string | null;
  /** M15 : pourquoi une demande « en attente d'envoi » n'est pas partie (lu par jobId). */
  readonly raisonRetenue: string | null;
}

export type EmailRetenu = {
  status: string;
  bounceType: string | null;
} | null;

/** Traduit la ligne du journal d'e-mails de l'envoi en une phrase pour l'administrateur. */
export function raisonRetenue(
  log: EmailRetenu,
  sortie: { statut: string } | null,
  opposition: boolean,
): string | null {
  if (opposition) return "adresse en opposition : aucun envoi ne partira";
  if (log?.bounceType === "hard") return "adresse en rebond définitif";
  if (log?.status === "failed") return "dernier envoi en échec, nouvelle tentative prévue";
  if (log?.status === "pending") return "envoi en file d'attente";
  if (sortie?.statut === "a_valider") return "message mis de côté, à valider";
  return null;
}

export async function listerInvitations(
  p: PublicDemandes,
  maintenant: Date = new Date(),
  limite = 200,
): Promise<LigneInvitation[]> {
  const lignes = await prisma.reviewInvitation.findMany({
    where: { publicCible: p === "clients" ? "client" : "collaborateur" },
    orderBy: { creeAt: "desc" },
    take: limite,
    select: {
      id: true,
      role: true,
      offre: true,
      entreprise: true,
      emailEnc: true,
      emailHash: true,
      creeAt: true,
      envoyeeAt: true,
      relanceAt: true,
      utiliseeAt: true,
      expireAt: true,
      revoqueeAt: true,
      revocationMotif: true,
    },
  });
  // M15 : pour les demandes encore « retenues », on lit le journal d'e-mails PAR jobId.
  const retenues = lignes.filter((l) => etatInvitation(l, maintenant) === "retenue");
  const parJob = new Map<string, EmailRetenu>();
  const enOpposition = new Set<string>();
  const parJobSortie = new Map<string, { statut: string }>();
  if (retenues.length > 0) {
    const jobIds = retenues.map((l) => jobIdDemande(l.id));
    try {
      const logs = await prisma.emailLog.findMany({
        where: { jobId: { in: jobIds } },
        select: { jobId: true, status: true, bounceType: true },
      });
      for (const g of logs) if (g.jobId) parJob.set(g.jobId, g);
    } catch {
      // lecture facultative : l'écran reste utilisable sans la raison
    }
    try {
      const op = await prisma.emailOpposition.findMany({
        where: { emailHash: { in: retenues.map((l) => l.emailHash) } },
        select: { emailHash: true },
      });
      for (const o of op) enOpposition.add(o.emailHash);
    } catch {
      // idem
    }
    try {
      const sorties = await prisma.emailOutbox.findMany({
        where: { jobId: { in: jobIds } },
        select: { jobId: true, statut: true },
      });
      for (const o of sorties) if (o.jobId) parJobSortie.set(o.jobId, o);
    } catch {
      // idem
    }
  }
  return lignes.map((l) => {
    let adresse = "***";
    try {
      adresse = masquerAdresse(decryptPii(l.emailEnc));
    } catch {
      // clé absente : on n'affiche rien de plus qu'un masque complet
    }
    return {
      id: l.id,
      etat: etatInvitation(l, maintenant),
      adresseMasquee: adresse,
      role: l.role,
      offre: l.offre,
      entreprise: l.entreprise,
      creeAt: l.creeAt,
      envoyeeAt: l.envoyeeAt,
      relanceAt: l.relanceAt,
      utiliseeAt: l.utiliseeAt,
      expireAt: l.expireAt,
      revocationMotif: l.revocationMotif,
      raisonRetenue: (() => {
        const job = jobIdDemande(l.id);
        const opp = enOpposition.has(l.emailHash);
        if (!opp && !parJob.has(job) && !parJobSortie.has(job)) return null;
        return raisonRetenue(parJob.get(job) ?? null, parJobSortie.get(job) ?? null, opp);
      })(),
    };
  });
}
