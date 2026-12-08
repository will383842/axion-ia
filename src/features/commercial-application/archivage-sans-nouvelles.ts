// ARCHIVAGE AUTOMATIQUE des « Sans nouvelles » (2026-12-08, décision du propriétaire).
//
// Une personne à qui le lien de l'échange est parti, sans réservation, sans
// réponse et sans nouveau geste depuis 30 jours, n'a rien à faire dans la liste
// « en cours » : ses lignes passent au statut « archivé » qui existe déjà. RIEN
// n'est effacé ; « Archivés » les montre, « Désarchiver » les rouvre.
//
// ── Même modèle que `archivage-auto-apporteurs.ts` ────────────────────────
// Mêmes marques dans `details` (date, motif « sans-nouvelles », statut d'avant),
// même transaction conditionnée à `archivedAt: null`, même journal sans donnée
// personnelle, mêmes relances coupées. Une fiche que Will rouvre à la main garde
// sa marque : elle n'est JAMAIS rangée une seconde fois.
//
// ── Le retour est automatique ─────────────────────────────────────────────
// `rouvrirSansNouvelles` défait SON archivage dès que la personne se manifeste
// (réservation, réponse, nouvelle candidature, nouveau geste). Les relances
// retirées à l'archivage ne repartent pas.
//
// ── Prudence ──────────────────────────────────────────────────────────────
// Les lectures du début du passage ne sont PAS rattrapées : si l'une échoue, tout
// s'arrête, aucune écriture sur des données partielles. Chaque personne est
// revérifiée DANS sa transaction : dossier du réseau (tout statut), échange à
// venir, corbeille, marque déjà posée, ligne apparue depuis la lecture → on
// n'archive pas.
//
// ⚠️ Tourne dans le worker : ni `server-only`, ni `revalidatePath`.

import { prisma } from "@/lib/prisma";
import { decryptPii } from "@/lib/pii-crypto";
import { buildSubmissionsWhere, listSubmissionsSchema } from "@/features/admin-submissions/query";
import {
  doitArchiverAutomatiquement,
  etapeDuSuivi,
  MARQUE_ARCHIVAGE_AUTO,
  MARQUE_ARCHIVAGE_AUTO_MOTIF,
  MARQUE_ARCHIVAGE_AUTO_STATUT,
} from "@/lib/commercial-application/etape-suivi-apporteur";
import {
  aArchiverSansNouvelles,
  dateReference,
  signeDeVieDepuis,
  type SigneDeVie,
} from "@/lib/commercial-application/sans-nouvelles-archivage";
import { lireDossiersApporteurListe } from "./etape-apporteur-liste";
import { lireSuiviInvitationListe } from "./invitation-apporteur";
import { annulerRelancesLeadApporteur } from "./relances-lead-apporteur";
import { MOTIF_RELANCES } from "./archivage-auto-apporteurs";
import type { Prisma, SubmissionStatus } from "../../../prisma/generated/client";

const MOTIF = "sans-nouvelles" as const;
const JOUR_MS = 24 * 60 * 60 * 1000;

export interface BilanArchivageSansNouvelles {
  /** Personnes lues (fiches actives du périmètre apporteurs). */
  readonly personnesExaminees: number;
  /** Personnes rangées (ou à ranger, à blanc). */
  readonly personnesArchivees: number;
  /** Lignes rangées (ou à ranger, à blanc). */
  readonly archivees: number;
  /** Personnes écartées par la revérification (dossier, échange à venir, corbeille, marque…). */
  readonly abandonnees: number;
  /** Faux pour un essai à blanc. */
  readonly ecrit: boolean;
}

export interface BilanRetourSansNouvelles {
  /** Lignes rouvertes (ou à rouvrir, à blanc). */
  readonly rouvertes: number;
  /** Personnes concernées. */
  readonly personnes: number;
  readonly ecrit: boolean;
}

type Client = Pick<
  Prisma.TransactionClient,
  "submission" | "apporteurReseau" | "calendlyEvent" | "submissionInboundReply"
>;

const cle = (l: { id: string; contactEmailHash: string | null }) =>
  l.contactEmailHash ?? `id:${l.id}`;

const detailsDe = (d: unknown): Record<string, unknown> =>
  d && typeof d === "object" && !Array.isArray(d) ? (d as Record<string, unknown>) : {};

/** Les statuts qu'un retour peut rendre : tous, sauf « archivé ». */
const STATUTS_ACTIFS: ReadonlySet<string> = new Set<Exclude<SubmissionStatus, "archived">>([
  "new",
  "in_progress",
  "processed",
  "qualifying",
  "negotiating",
  "converted",
  "lost",
]);

interface LigneLue {
  readonly id: string;
  readonly contactEmailHash: string | null;
  readonly contactEmail: string;
  readonly submittedAt: Date;
  readonly details: unknown;
  readonly status: string;
  readonly archivedAt: Date | null;
  readonly deletedAt: Date | null;
}

/**
 * Relit la personne DANS la transaction et dit si on peut la ranger : les lignes
 * actives à écrire, ou `null` pour renoncer.
 */
async function lignesARanger(
  client: Client,
  p: { readonly ids: readonly string[]; readonly hash: string | null; readonly maintenant: Date },
): Promise<LigneLue[] | null> {
  const lues = await client.submission.findMany({
    where: {
      OR: [{ id: { in: [...p.ids] } }, ...(p.hash ? [{ contactEmailHash: p.hash }] : [])],
    },
    select: {
      id: true,
      contactEmailHash: true,
      contactEmail: true,
      submittedAt: true,
      details: true,
      status: true,
      archivedAt: true,
      deletedAt: true,
    },
  });
  // Une fiche en corbeille : on ne touche pas à cette personne.
  if (lues.some((l) => l.deletedAt !== null)) return null;
  // Déjà marquée (rangée puis rouverte par Will, ou rangée pour un autre motif).
  if (lues.some((l) => detailsDe(l.details)[MARQUE_ARCHIVAGE_AUTO] !== undefined)) return null;
  const actives = lues.filter((l) => l.archivedAt === null && l.status !== "archived");
  // Une ligne active apparue depuis la lecture : la personne vient de se manifester.
  if (actives.some((l) => !p.ids.includes(l.id))) return null;
  if (actives.length === 0 || !actives.every((l) => doitArchiverAutomatiquement(l))) return null;

  // Un dossier du réseau, à n'importe quel statut : la personne est déjà dans le parcours.
  const dossiers = await client.apporteurReseau.count({
    where: {
      OR: [...(p.hash ? [{ emailHash: p.hash }] : []), { submissionId: { in: [...p.ids] } }],
    },
  });
  if (dossiers > 0) return null;
  // Un échange à venir (non annulé), sur TOUTES les lignes de l'empreinte : une sœur
  // déjà rangée à la main peut porter l'échange.
  const toutesLesLignes = lues.map((l) => l.id);
  const aVenir = await client.calendlyEvent.count({
    where: {
      linkedSubmissionId: { in: toutesLesLignes },
      status: { not: "canceled" },
      startTime: { gt: p.maintenant },
    },
  });
  if (aVenir > 0) return null;
  // Une réponse humaine de moins de 30 jours. Lecture SANS repli (`lireSuiviInvitationListe`
  // avale cette erreur) : si elle échoue, l'erreur remonte, la transaction est défaite et
  // personne n'est archivé sur une lecture manquante.
  const reponses = await client.submissionInboundReply.count({
    where: {
      submissionId: { in: toutesLesLignes },
      auto: false,
      receivedAt: { gt: new Date(p.maintenant.getTime() - 30 * JOUR_MS) },
    },
  });
  if (reponses > 0) return null;
  return actives;
}

export async function archiverSansNouvelles(opts: {
  /** Faux : on compte, on n'écrit rien. */
  readonly appliquer: boolean;
  readonly maintenant?: Date;
}): Promise<BilanArchivageSansNouvelles> {
  const maintenant = opts.maintenant ?? new Date();

  // 1. Les fiches actives du périmètre apporteurs, SANS déchiffrer.
  const lues = await prisma.submission.findMany({
    where: buildSubmissionsWhere(listSubmissionsSchema.parse({ perimetre: "apporteurs" })),
    select: {
      id: true,
      contactEmailHash: true,
      contactEmail: true,
      submittedAt: true,
      details: true,
      status: true,
      archivedAt: true,
      deletedAt: true,
    },
    orderBy: { submittedAt: "desc" },
  });

  // 2. Une personne = une empreinte ; sa ligne la plus récente la représente.
  const parPersonne = new Map<string, LigneLue[]>();
  for (const l of lues) parPersonne.set(cle(l), [...(parPersonne.get(cle(l)) ?? []), l]);
  const recentes = [...parPersonne.values()].map((lignes) => lignes[0] as LigneLue);

  // 3. Les lectures du suivi : SANS repli. Une erreur arrête tout le passage.
  const ids = recentes.map((l) => l.id);
  const suivis = await lireSuiviInvitationListe(ids);
  const dossiers = await lireDossiersApporteurListe(ids);

  let personnesArchivees = 0;
  let archivees = 0;
  let abandonnees = 0;
  for (const recente of recentes) {
    const suivi = suivis.get(recente.id) ?? null;
    const etape = etapeDuSuivi(
      {
        suivi,
        dossier: dossiers.get(recente.id) ?? null,
        sansSuite: !!detailsDe(recente.details)["sansSuiteAt"],
      },
      maintenant,
    );
    if (!aArchiverSansNouvelles(etape, suivi, maintenant) || etape.type !== "lien-envoye") continue;
    const jours = Math.floor(
      (maintenant.getTime() - dateReference(etape, suivi).getTime()) / JOUR_MS,
    );
    const lignes = parPersonne.get(cle(recente)) as LigneLue[];
    const verif = { ids: lignes.map((l) => l.id), hash: recente.contactEmailHash, maintenant };

    if (!opts.appliquer) {
      const aRanger = await lignesARanger(prisma, verif);
      if (!aRanger) {
        abandonnees += 1;
        continue;
      }
      personnesArchivees += 1;
      archivees += aRanger.length;
      continue;
    }

    // 4. Une transaction par personne, tout ou rien.
    const rangees = await prisma.$transaction(async (tx) => {
      const aRanger = await lignesARanger(tx, verif);
      if (!aRanger) return null;
      const ecrites: LigneLue[] = [];
      for (const l of aRanger) {
        // 🔑 Fusion EN BASE : `details` n'est jamais relu puis réécrit en entier, une clé
        // posée entre-temps (webhook, geste de Will) survit. Mêmes gardes qu'avant, plus
        // le statut lu : la marque « statut d'avant » doit rester exacte.
        const marques = JSON.stringify({
          [MARQUE_ARCHIVAGE_AUTO]: maintenant.toISOString(),
          [MARQUE_ARCHIVAGE_AUTO_MOTIF]: MOTIF,
          [MARQUE_ARCHIVAGE_AUTO_STATUT]: l.status,
        });
        const touchees = await tx.$executeRaw`
          UPDATE "submissions"
             SET "status" = 'archived'::"SubmissionStatus",
                 "archived_at" = ${maintenant},
                 "needs_attention" = false,
                 "updated_at" = now(),
                 "details" = COALESCE("details", '{}'::jsonb) || ${marques}::jsonb
           WHERE "id" = ${l.id}::uuid
             AND "archived_at" IS NULL
             AND "deleted_at" IS NULL
             AND "status" = ${l.status}::"SubmissionStatus"`;
        if (touchees === 0) continue;
        await tx.activityLog.create({
          data: {
            adminUserId: null,
            action: "submission.archivage_auto",
            targetType: "submission",
            targetId: l.id,
            // Aucune donnée personnelle au journal : l'identifiant suffit.
            changes: { motif: MOTIF, jours },
          },
        });
        ecrites.push(l);
      }
      return ecrites;
    });
    if (rangees === null) {
      abandonnees += 1;
      continue;
    }
    if (rangees.length === 0) continue;
    personnesArchivees += 1;
    archivees += rangees.length;

    // 5. Les relances encore en file s'arrêtent. Leur échec ne défait rien.
    const adresses = new Set(rangees.map((l) => decryptPii(l.contactEmail)).filter(Boolean));
    for (const adresse of adresses) {
      try {
        await annulerRelancesLeadApporteur(adresse as string, MOTIF_RELANCES[MOTIF]);
      } catch {
        /* la fiche est archivée ; les relances vérifient aussi la fiche close */
      }
    }
  }

  return {
    personnesExaminees: recentes.length,
    personnesArchivees,
    archivees,
    abandonnees,
    ecrit: opts.appliquer,
  };
}

/** Cette ligne a-t-elle été rangée PAR CE PASSAGE, et l'est-elle encore telle quelle ? */
function rangeeParLePassage(l: {
  readonly archivedAt: Date | null;
  readonly deletedAt: Date | null;
  readonly status: string;
  readonly details: unknown;
}): boolean {
  if (l.deletedAt !== null || l.archivedAt === null || l.status !== "archived") return false;
  const d = detailsDe(l.details);
  return (
    d[MARQUE_ARCHIVAGE_AUTO_MOTIF] === MOTIF &&
    d[MARQUE_ARCHIVAGE_AUTO] === l.archivedAt.toISOString()
  );
}

export async function rouvrirSansNouvelles(opts: {
  readonly appliquer: boolean;
  readonly maintenant?: Date;
}): Promise<BilanRetourSansNouvelles> {
  const maintenant = opts.maintenant ?? new Date();

  const rangees = await prisma.submission.findMany({
    where: {
      archivedAt: { not: null },
      deletedAt: null,
      status: "archived",
      details: { path: [MARQUE_ARCHIVAGE_AUTO_MOTIF], equals: MOTIF },
    },
    select: {
      id: true,
      contactEmailHash: true,
      contactEmail: true,
      submittedAt: true,
      details: true,
      status: true,
      archivedAt: true,
      deletedAt: true,
    },
    orderBy: { submittedAt: "desc" },
  });
  const candidates = rangees.filter(rangeeParLePassage);
  if (candidates.length === 0) return { rouvertes: 0, personnes: 0, ecrit: opts.appliquer };

  const parPersonne = new Map<string, LigneLue[]>();
  for (const l of candidates) parPersonne.set(cle(l), [...(parPersonne.get(cle(l)) ?? []), l]);
  const recentes = [...parPersonne.values()].map((lignes) => lignes[0] as LigneLue);

  // La candidature la plus récente de chaque empreinte, toutes lignes confondues (hors corbeille).
  const hashes = [
    ...new Set(recentes.map((l) => l.contactEmailHash).filter((h): h is string => !!h)),
  ];
  const toutes = hashes.length
    ? await prisma.submission.findMany({
        where: { contactEmailHash: { in: hashes }, deletedAt: null },
        select: { contactEmailHash: true, submittedAt: true },
      })
    : [];
  const derniereCandidature = new Map<string, Date>();
  for (const l of toutes) {
    if (!l.contactEmailHash) continue;
    const avant = derniereCandidature.get(l.contactEmailHash);
    if (!avant || l.submittedAt > avant) derniereCandidature.set(l.contactEmailHash, l.submittedAt);
  }

  // Lectures SANS repli : une erreur arrête le passage, rien n'est rouvert sur du partiel.
  const ids = recentes.map((l) => l.id);
  const suivis = await lireSuiviInvitationListe(ids);
  const dossiers = await lireDossiersApporteurListe(ids);

  let rouvertes = 0;
  let personnes = 0;
  for (const recente of recentes) {
    // Classée « sans suite » à la main : la personne est close, pas manifestée.
    if (detailsDe(recente.details)["sansSuiteAt"]) continue;
    const suivi = suivis.get(recente.id) ?? null;
    const etape = etapeDuSuivi(
      { suivi, dossier: dossiers.get(recente.id) ?? null, sansSuite: false },
      maintenant,
    );
    // La marque la plus ANCIENNE de la personne (`Math.min`) : tout signe postérieur à la première
    // ligne rangée compte, et un signe plus ancien qu'elle est déjà connu.
    const marque = new Date(
      Math.min(
        ...(parPersonne.get(cle(recente)) as LigneLue[]).map((l) =>
          (l.archivedAt as Date).getTime(),
        ),
      ),
    );
    const signe: SigneDeVie | null = signeDeVieDepuis(
      marque,
      etape,
      suivi,
      recente.contactEmailHash ? (derniereCandidature.get(recente.contactEmailHash) ?? null) : null,
    );
    if (!signe) continue;

    let rouvertesPersonne = 0;
    for (const l of parPersonne.get(cle(recente)) as LigneLue[]) {
      if (!opts.appliquer) {
        rouvertesPersonne += 1;
        continue;
      }
      const ecrite = await prisma.$transaction(async (tx) => {
        const fraiche = await tx.submission.findUnique({
          where: { id: l.id },
          select: { details: true, archivedAt: true, deletedAt: true, status: true },
        });
        if (!fraiche || !rangeeParLePassage(fraiche)) return false;
        const statutAvant = detailsDe(fraiche.details)[MARQUE_ARCHIVAGE_AUTO_STATUT];
        const statut =
          typeof statutAvant === "string" && STATUTS_ACTIFS.has(statutAvant)
            ? statutAvant
            : "in_progress";
        // 🔑 Retrait des trois marques EN BASE (`details - clé`), jamais une réécriture
        // entière. Conditionnée à l'archivage QUE CE PASSAGE a posé : une fiche
        // ré-archivée à la main entre-temps n'est pas touchée.
        const touchees = await tx.$executeRaw`
          UPDATE "submissions"
             SET "status" = ${statut}::"SubmissionStatus",
                 "archived_at" = NULL,
                 "updated_at" = now(),
                 "details" = "details" - ${MARQUE_ARCHIVAGE_AUTO}::text
                                        - ${MARQUE_ARCHIVAGE_AUTO_MOTIF}::text
                                        - ${MARQUE_ARCHIVAGE_AUTO_STATUT}::text
           WHERE "id" = ${l.id}::uuid
             AND "archived_at" = ${fraiche.archivedAt as Date}
             AND "status" = 'archived'::"SubmissionStatus"
             AND "deleted_at" IS NULL`;
        if (touchees === 0) return false;
        await tx.activityLog.create({
          data: {
            adminUserId: null,
            action: "submission.desarchivage_auto",
            targetType: "submission",
            targetId: l.id,
            changes: { motif: "signe-de-vie", signe },
          },
        });
        return true;
      });
      // Les relances retirées à l'archivage ne repartent pas (comme « Désarchiver »).
      if (ecrite) rouvertesPersonne += 1;
    }
    if (rouvertesPersonne > 0) {
      personnes += 1;
      rouvertes += rouvertesPersonne;
    }
  }
  return { rouvertes, personnes, ecrit: opts.appliquer };
}
