/**
 * Challenges d'apporteurs — l'état d'un challenge en console, et sa SUSPENSION (fiches CH-03 et CH-17).
 *
 * Suspendre un challenge annoncé avec une erreur : plus aucune annonce ni prime nouvelle ; les primes
 * déjà enregistrées restent dues. La raison est écrite par l'administrateur. Rien n'est supprimé,
 * le statut ne change pas, et la reprise est possible. Aucune donnée d'apporteur n'est lue.
 */
import { Prisma } from "../../../prisma/generated/client";

import { prisma } from "@/lib/prisma";

import { etatVisibiliteChallenge, type EtatVisibilite } from "./challenge-etat";
import type { StatutChallenge } from "./challenge-regles";
import { reglesPropresDe } from "./challenge-regles-propres";
import type { ReglesPropres } from "./challenge-reglement-genere";

export const RAISON_MAX = 300;

export const MESSAGES_SUSPENSION = {
  inconnu: "Challenge inconnu.",
  modifie: "Ce challenge vient d'être modifié : rechargez la page et relisez-le.",
  raison: `Écrivez la raison (${RAISON_MAX} caractères au plus), sans aucun nom.`,
  pas_annonce:
    "Seul un challenge publié et déjà annoncé se suspend. Avant son annonce, dépubliez-le.",
  deja_suspendu: "Ce challenge est déjà suspendu.",
  pas_suspendu: "Ce challenge n'est pas suspendu.",
} as const;

export type ResultatSuspension = { ok: true } | { ok: false; message: string };

const refus = (code: keyof typeof MESSAGES_SUSPENSION): ResultatSuspension => ({
  ok: false,
  message: MESSAGES_SUSPENSION[code],
});

type Lecture = Pick<
  Prisma.TransactionClient,
  "challengeApporteur" | "challengeAnnonce" | "challengePrime" | "challengePalier"
>;

async function lire(db: Lecture, id: string, maintenant: Date) {
  const c = await db.challengeApporteur.findUnique({ where: { id } });
  if (!c) return null;
  const etat = etatVisibiliteChallenge(
    {
      statut: c.statut as StatutChallenge,
      debutLe: c.debutLe.toISOString().slice(0, 10),
      annonceDecision: c.annonceDecision ?? null,
      annonceTermineeAt: c.annonceTermineeAt ?? null,
      annonces: await db.challengeAnnonce.count({ where: { challengeId: id } }),
      primes: await db.challengePrime.count({ where: { challengeId: id } }),
    },
    maintenant,
  );
  return { c, etat };
}

export interface EtatConsoleChallenge {
  etat: EtatVisibilite;
  suspendu: { le: Date; raison: string } | null;
  /** Saisie à niveaux (plusieurs niveaux, ou créé avec) ; faux : un seul seuil. */
  aNiveaux: boolean;
  niveau: string | null;
  theme: string | null;
  saison: string | null;
  couleurFamille: string | null;
  accrocheEmail: string | null;
  /** Les règles d'un seul type (Premiers pas, Présenter un contact). */
  propres?: ReglesPropres;
  /** Les niveaux de la version en cours. */
  paliers: Array<{
    seuilJournees: number;
    montantHtCents: number;
    typeRecompense: string;
    libelleRecompense: string | null;
  }>;
}

export async function lireEtatConsoleChallenge(
  id: string,
  maintenant: Date = new Date(),
): Promise<EtatConsoleChallenge | null> {
  const lu = await lire(prisma, id, maintenant);
  if (!lu) return null;
  const { c, etat } = lu;
  const paliers = await prisma.challengePalier.findMany({
    where: { challengeId: id, versionReglement: c.version ?? 1 },
    orderBy: { seuilJournees: "asc" },
  });
  return {
    etat,
    suspendu: c.suspenduLe ? { le: c.suspenduLe, raison: c.suspensionMotif ?? "" } : null,
    aNiveaux: paliers.length > 1 || (paliers.length > 0 && (c.niveau ?? null) !== null),
    niveau: c.niveau ?? null,
    theme: c.theme ?? null,
    saison: c.saison ?? null,
    couleurFamille: c.couleurFamille ?? null,
    accrocheEmail: c.accrocheEmail ?? null,
    propres: reglesPropresDe(c),
    paliers,
  };
}

async function historiser(
  tx: Prisma.TransactionClient,
  objetId: string,
  auteur: string,
  motif: string,
  avant: object,
  apres: object,
): Promise<void> {
  await tx.challengeHistorique.create({
    data: { objetType: "challenge", objetId, avant, apres, auteur, motif },
  });
}

export async function suspendreChallenge(
  id: string,
  auteur: string,
  version: string,
  raisonSaisie: string,
): Promise<ResultatSuspension> {
  const raison = raisonSaisie.trim();
  if (!raison || raison.length > RAISON_MAX) return refus("raison");
  return prisma.$transaction(
    async (tx) => {
      const maintenant = new Date();
      const lu = await lire(tx, id, maintenant);
      if (!lu) return refus("inconnu");
      const { c, etat } = lu;
      if (c.majAt.toISOString() !== version) return refus("modifie");
      if (c.suspenduLe) return refus("deja_suspendu");
      if (c.statut !== "publie" || etat !== "annonce") return refus("pas_annonce");
      const annulee = c.annonceDecision === "a_envoyer";
      const r = await tx.challengeApporteur.updateMany({
        where: { id, statut: "publie" },
        data: {
          suspenduLe: maintenant,
          suspenduPar: auteur,
          suspensionMotif: raison,
          // L'annonce encore à envoyer est annulée : un worker plus ancien ne l'enverra pas non plus.
          ...(annulee ? { annonceDecision: "annulee" } : {}),
        },
      });
      if (r.count !== 1) return refus("modifie");
      await historiser(
        tx,
        id,
        auteur,
        "suspension",
        { suspendu: false, annonceDecision: c.annonceDecision ?? null },
        { suspendu: true, raison, ...(annulee ? { annonceDecision: "annulee" } : {}) },
      );
      return { ok: true } as const;
    },
    { isolationLevel: "Serializable" },
  );
}

export async function reprendreChallenge(
  id: string,
  auteur: string,
  version: string,
): Promise<ResultatSuspension> {
  return prisma.$transaction(
    async (tx) => {
      const c = await tx.challengeApporteur.findUnique({ where: { id } });
      if (!c) return refus("inconnu");
      if (c.majAt.toISOString() !== version) return refus("modifie");
      if (!c.suspenduLe) return refus("pas_suspendu");
      // Annonce annulée par la suspension et jamais partie : elle redevient à décider, jamais seule.
      const aRedecider = c.annonceDecision === "annulee" && c.statut === "publie";
      const r = await tx.challengeApporteur.updateMany({
        where: { id },
        data: {
          suspenduLe: null,
          suspenduPar: null,
          suspensionMotif: null,
          ...(aRedecider
            ? { annonceDecision: null, annonceDecideePar: null, annonceDecideeAt: null }
            : {}),
        },
      });
      if (r.count !== 1) return refus("modifie");
      await historiser(
        tx,
        id,
        auteur,
        "reprise",
        { suspendu: true, raison: c.suspensionMotif },
        { suspendu: false },
      );
      return { ok: true } as const;
    },
    { isolationLevel: "Serializable" },
  );
}
