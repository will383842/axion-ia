/**
 * Le lien personnel du dossier (contrat à signer) EXPIRE 30 jours après le dernier lien ENVOYÉ,
 * tant que le contrat n'est pas signé (décision du propriétaire, 2026-12-08).
 *
 * Aucune migration : l'origine des 30 jours se lit au journal des e-mails (`EmailLog`).
 * Règles pures + lecture de l'origine (Prisma seul : léger, importé par le worker). Le renouvellement vit dans `renouvellement-lien.ts`. Pas de `server-only` : le worker
 * (passage quotidien) importe ce module.
 */

import { prisma } from "@/lib/prisma";

export const LIEN_DOSSIER_VALIDITE_JOURS = 30;
const JOUR_MS = 86_400_000;

/** Préfixe de la clé d'envoi d'un rappel : ces envois ne sont JAMAIS l'origine d'un délai. */
export const PREFIXE_JOB_RAPPEL_DOSSIER = "apporteur-dossier-rappel-";

/** Un envoi du lien retrouvé au journal (statut, dates, clé d'envoi). */
export interface EnvoiOrigine {
  status: string;
  sentAt: Date | null;
  createdAt: Date;
  jobId: string | null;
}

/** Seul un dossier en cours, non signé, a un lien qui expire. */
export function lienConcerne(a: { statut: string; signeParApporteurAt: Date | null }): boolean {
  return a.statut === "dossier_en_cours" && a.signeParApporteurAt === null;
}

/**
 * Date du dernier lien ENVOYÉ : hors rappels, hors envois en échec ; `sentAt ?? createdAt`.
 * `null` si aucun envoi.
 */
export function origineDuLien(envois: readonly EnvoiOrigine[]): Date | null {
  let meilleure: Date | null = null;
  for (const e of envois) {
    if (e.status === "failed" || e.status === "cancelled") continue;
    if ((e.jobId ?? "").startsWith(PREFIXE_JOB_RAPPEL_DOSSIER)) continue;
    const d = e.sentAt ?? e.createdAt;
    if (meilleure === null || d.getTime() > meilleure.getTime()) meilleure = d;
  }
  return meilleure;
}

/** Fin de validité : origine + 30 jours. */
export function finValidite(origine: Date): Date {
  return new Date(origine.getTime() + LIEN_DOSSIER_VALIDITE_JOURS * JOUR_MS);
}

/**
 * Dernier jour où le lien fonctionne (celui qu'on AFFICHE : « valable jusqu'au JJ/MM ») : la veille
 * de `finValidite`, puisque le lien est mort dès `origine + 30 j`.
 */
export function dernierJourDuLien(origine: Date): Date {
  return new Date(finValidite(origine).getTime() - JOUR_MS);
}

/** Expiré dès que `maintenant >= origine + 30 j`. Sans envoi, l'origine est la création de la fiche. */
export function lienExpire(origine: Date | null, creeAt: Date, maintenant: Date): boolean {
  return maintenant.getTime() >= finValidite(origine ?? creeAt).getTime();
}

const FORMAT_JJMM = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Europe/Paris",
  day: "2-digit",
  month: "2-digit",
});

/** « JJ/MM » en heure de Paris. */
export function jjmmParis(d: Date): string {
  return FORMAT_JJMM.format(d);
}

// ── Base de données ──────────────────────────────────────────────────────

/** Origine lue au journal : lien manuel (fiche) + e-mail « Retenu » (candidature). */
export async function origineEnBase(id: string, submissionId: string | null): Promise<Date | null> {
  const select = { status: true, sentAt: true, createdAt: true, jobId: true } as const;
  const lien = await prisma.emailLog.findMany({
    where: {
      template: "apporteur-dossier-lien",
      entityType: "ApporteurReseau",
      entityId: id,
      status: { not: "failed" },
    },
    orderBy: { createdAt: "desc" },
    take: 20,
    select,
  });
  const retenu = submissionId
    ? await prisma.emailLog.findMany({
        where: {
          template: "apporteur-issue-retenu",
          entityType: "Submission",
          entityId: submissionId,
          status: { not: "failed" },
        },
        orderBy: { createdAt: "desc" },
        take: 5,
        select,
      })
    : [];
  return origineDuLien([...lien, ...retenu]);
}
