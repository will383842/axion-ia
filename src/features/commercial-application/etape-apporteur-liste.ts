// La colonne « Étape » de la liste des apporteurs — la LECTURE du dossier du
// réseau (2026-10-07). La règle vit dans `lib/commercial-application/
// etape-suivi-apporteur.ts` ; ici, seulement ce qu'il faut lire en base, en un
// nombre fixe de requêtes pour toute la page (jamais une par ligne).
//
// Ce module n'est PAS `"use server"` : c'est une lecture appelée par la liste,
// pas une action exposée au navigateur.

import { prisma } from "@/lib/prisma";
import { lireContratEnvoyeLe } from "@/features/apporteurs-reseau/contrat-envoye-le";
import {
  motifSansLien,
  type DossierApporteurResume,
  type MotifSansLien,
} from "@/lib/commercial-application/etape-suivi-apporteur";

const SELECT_RESUME = {
  id: true,
  statut: true,
  signeParSocieteAt: true,
  signeParApporteurAt: true,
  submissionId: true,
  emailHash: true,
} as const;

interface LigneResume {
  id: string;
  statut: DossierApporteurResume["statut"];
  signeParSocieteAt: Date | null;
  signeParApporteurAt: Date | null;
  submissionId: string | null;
  emailHash: string;
}

async function resumesDe(dossiers: LigneResume[]): Promise<Map<string, DossierApporteurResume>> {
  // La date « Contrat envoyé le » : règle unique (`lireContratEnvoyeLe`), en lot pour toute la page.
  const contratEnvoyeLe = await lireContratEnvoyeLe(
    dossiers.map((d) => ({
      cle: d.id,
      apporteurId: d.id,
      emailHash: d.emailHash,
      ...(d.submissionId ? { submissionIds: [d.submissionId] } : {}),
    })),
  );

  // Les dossiers classés (« retirés du réseau », non remis) : table absente → personne n'est classé.
  const classes = new Set<string>();
  try {
    const lignes = await prisma.apporteurReseauRetrait.findMany({
      where: { remisLe: null, apporteurId: { in: dossiers.map((d) => d.id) } },
      select: { apporteurId: true },
    });
    for (const l of lignes) classes.add(l.apporteurId);
  } catch (err) {
    if ((err as { code?: unknown } | null)?.code !== "P2021") throw err;
  }

  return new Map(
    dossiers.map((d) => [
      d.id,
      {
        id: d.id,
        statut: d.statut,
        signeParSocieteAt: d.signeParSocieteAt,
        contratEnvoyeLe: contratEnvoyeLe.get(d.id) ?? null,
        classe: classes.has(d.id),
        signeParApporteurAt: d.signeParApporteurAt,
      },
    ]),
  );
}

/** Le même résumé, par identifiant de dossier : une seule lecture pour la console et l'envoi. */
export async function lireResumesDossiers(
  apporteurIds: readonly string[],
): Promise<Map<string, DossierApporteurResume>> {
  if (apporteurIds.length === 0) return new Map();
  const dossiers = await prisma.apporteurReseau.findMany({
    where: { id: { in: [...apporteurIds] } },
    select: SELECT_RESUME,
  });
  return resumesDe(dossiers);
}

/**
 * Le dossier du réseau de chaque ligne affichée, s'il existe — rattaché par la
 * candidature d'origine (`submissionId`) OU par l'empreinte de l'adresse (une
 * personne a souvent plusieurs lignes : premier contact, dossier…).
 */
export async function lireDossiersApporteurListe(
  ids: readonly string[],
): Promise<Map<string, DossierApporteurResume>> {
  const resultat = new Map<string, DossierApporteurResume>();
  if (ids.length === 0) return resultat;

  const affichees = await prisma.submission.findMany({
    where: { id: { in: [...ids] } },
    select: { id: true, contactEmailHash: true },
  });
  const empreintes = [
    ...new Set(affichees.map((l) => l.contactEmailHash).filter((h): h is string => !!h)),
  ];
  const dossiers = await prisma.apporteurReseau.findMany({
    where: {
      OR: [
        { submissionId: { in: [...ids] } },
        ...(empreintes.length ? [{ emailHash: { in: empreintes } }] : []),
      ],
    },
    select: SELECT_RESUME,
  });
  if (dossiers.length === 0) return resultat;
  const resumes = await resumesDe(dossiers);

  for (const l of affichees) {
    const d =
      dossiers.find((x) => x.submissionId === l.id) ??
      (l.contactEmailHash ? dossiers.find((x) => x.emailHash === l.contactEmailHash) : undefined);
    if (!d) continue;
    resultat.set(l.id, resumes.get(d.id)!);
  }
  return resultat;
}

/**
 * Pourquoi le lien de réservation n'est pas parti, pour chaque ligne qui n'a
 * PAS reçu d'invitation (2026-10-07, précision de Will). Deux lectures pour
 * toute la page : les fiches (leur `details`) et les oppositions (par empreinte).
 * Seulement des données existantes — une ligne sans raison connue n'en a pas.
 */
export async function lireMotifsSansLien(
  ids: readonly string[],
): Promise<Map<string, MotifSansLien>> {
  const resultat = new Map<string, MotifSansLien>();
  if (ids.length === 0) return resultat;
  const lignes = await prisma.submission.findMany({
    where: { id: { in: [...ids] } },
    select: { id: true, contactEmailHash: true, details: true },
  });
  const empreintes = [
    ...new Set(lignes.map((l) => l.contactEmailHash).filter((h): h is string => !!h)),
  ];
  const oppositions = empreintes.length
    ? await prisma.emailOpposition.findMany({
        where: { emailHash: { in: empreintes } },
        select: { emailHash: true },
      })
    : [];
  const opposees = new Set(oppositions.map((o) => o.emailHash));
  for (const l of lignes) {
    const motif = motifSansLien({
      details: l.details,
      opposee: l.contactEmailHash !== null && opposees.has(l.contactEmailHash),
    });
    if (motif) resultat.set(l.id, motif);
  }
  return resultat;
}
