/**
 * L5d, temps 2 — « Prévenir les inscrits » : prépare, sur un clic, un e-mail « à valider » par
 * stagiaire et un par entreprise payeuse, quand la session est annulée, reportée ou modifiée.
 *
 * ⛔ Rien ne part sans validation (`exigerValidation: true`, quelle que soit la règle posée).
 * Aucune ligne n'est supprimée : un e-mail en attente devenu faux passe à « refusé ».
 * Aucun nom ni adresse dans les journaux : identifiants seulement.
 */

"use server";

import * as Sentry from "@sentry/nextjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { enqueueEmail } from "@/server/queue/queues";
import { requireAdminWrite, logQualiopiActivity } from "@/server/actions/qualiopi/_guards";
import { formatLieu } from "@/server/qualiopi/lieu/format-lieu";
import {
  GABARITS_CHANGEMENT,
  lireAnnonce,
  lireDestinataires,
} from "@/server/qualiopi/sessions/lecture-annonce";

export interface BilanPreparation {
  prepares: number;
  dejaPrepares: number;
  sansAdresse: number;
  retenus: number;
  echecs: number;
}

type ActionResult<T> = { data: T } | { error: string };

const MOTIF_PERIME =
  "Retrait automatique : la session ou la liste des participants a changé depuis la préparation.";

const schema = z.object({ sessionId: z.string().uuid() });

/** `aaaa-mm-jj` → `jj/mm/aaaa`. */
const fr = (jour: string): string => jour.split("-").reverse().join("/");

interface Ligne {
  readonly template: "session-changement-stagiaire" | "session-changement-entreprise";
  readonly jobId: string;
  readonly to: string;
  readonly payload: Record<string, unknown>;
  readonly inscriptions: readonly string[];
  readonly entityType: "Enrollment" | "TrainingSession";
  readonly entityId: string;
  readonly clientId: string | null;
}

const memesListes = (a: unknown, b: readonly string[]): boolean =>
  Array.isArray(a) && JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());

async function preparer(sessionId: string): Promise<ActionResult<BilanPreparation>> {
  const lu = await lireAnnonce(sessionId, new Date());
  if (lu === null) return { error: "Session introuvable" };
  const { session, verdict, etat } = lu;

  // Les lignes encore « à valider » de cette session, devenues fausses : refusées, jamais
  // supprimées. Avant tout refus : « rien à annoncer » peut venir d'un retour en arrière.
  const existantes = await prisma.emailOutbox.findMany({
    where: { template: { in: GABARITS_CHANGEMENT }, jobId: { contains: `-${sessionId}-` } },
    select: { id: true, jobId: true, statut: true, payload: true, effaceLe: true },
  });
  const refuser = async (id: string) => {
    await prisma.emailOutbox.updateMany({
      where: { id, statut: "a_valider" },
      data: { statut: "refuse", refuseAt: new Date(), refuseMotif: MOTIF_PERIME },
    });
  };
  const charge = (l: (typeof existantes)[number]) => (l.payload ?? {}) as Record<string, unknown>;
  const perimees = new Set<string>();
  for (const l of existantes) {
    if (l.statut === "a_valider" && l.effaceLe === null && charge(l)["etat"] !== etat) {
      await refuser(l.id);
      perimees.add(l.id);
    }
  }

  if (verdict.type === "refus") return { error: verdict.motif };

  const { stagiaires, entreprises } = await lireDestinataires({ ...session, id: sessionId });
  if (stagiaires.length === 0) return { error: "Aucune personne inscrite à prévenir." };

  const formateur =
    session.formateurPrincipalId === null
      ? null
      : await prisma.trainer.findUnique({
          where: { id: session.formateurPrincipalId },
          select: { prenom: true, nom: true },
        });
  // Jamais le lien de visio dans la charge.
  const lieu = formatLieu({ ...session, lieuVisioUrl: null });
  const commun = {
    cas: verdict.cas,
    changements: verdict.changements,
    titreFormation: session.titreSession,
    dateDebut: fr(verdict.annonce.debut),
    dateFin: fr(verdict.annonce.fin),
    ancienneDateDebut: fr(verdict.ancienDebut),
    ancienneDateFin: fr(verdict.ancienneFin),
    ...(lieu ? { lieu } : {}),
    ...(formateur ? { formateurNom: `${formateur.prenom} ${formateur.nom}` } : {}),
    sessionId,
    etat,
    annonce: verdict.annonce,
  };

  const bilan: BilanPreparation = {
    prepares: 0,
    dejaPrepares: 0,
    sansAdresse: 0,
    retenus: 0,
    echecs: 0,
  };

  const lignes: Ligne[] = [];
  for (const s of stagiaires) {
    if (s.email === "") {
      bilan.sansAdresse++;
      continue;
    }
    lignes.push({
      template: "session-changement-stagiaire",
      jobId: `session-changement-${s.inscriptionId}-${sessionId}-${etat}`,
      to: s.email,
      payload: {
        ...commun,
        prenom: s.prenom,
        nomFamille: s.nom,
        inscriptions: [s.inscriptionId],
      },
      inscriptions: [s.inscriptionId],
      entityType: "Enrollment",
      entityId: s.inscriptionId,
      clientId: s.payeurId,
    });
  }
  for (const e of entreprises) {
    if (e.email === "") {
      bilan.sansAdresse++;
      continue;
    }
    const inscriptions = e.stagiaires.map((s) => s.inscriptionId);
    lignes.push({
      template: "session-changement-entreprise",
      jobId: `session-changement-${e.clientId}-${sessionId}-${etat}${e.essaiIsole ? "-essai" : ""}`,
      to: e.email,
      payload: {
        ...commun,
        ...(e.civilite ? { civilite: e.civilite } : {}),
        ...(e.prenom ? { prenom: e.prenom } : {}),
        ...(e.nomFamille ? { nomFamille: e.nomFamille } : {}),
        stagiaires: e.stagiaires.map((s) => `${s.prenom} ${s.nom}`),
        inscriptions,
        entrepriseId: e.clientId,
      },
      inscriptions,
      // Inscription d'essai isolée : jugée sur son propre drapeau (liste blanche).
      ...(e.essaiIsole
        ? { entityType: "Enrollment" as const, entityId: inscriptions[0]! }
        : { entityType: "TrainingSession" as const, entityId: sessionId }),
      clientId: e.clientId,
    });
  }

  for (const ligne of lignes) {
    // Même destinataire, même état, même annonce, pas encore parti : déjà préparé. Une ligne
    // refusée ne compte pas ; une ligne envoyée non plus (le net est déjà calculé contre elle, et
    // un retour à un état annoncé autrefois doit se redire).
    const jumelles = existantes.filter(
      (l) =>
        l.jobId === ligne.jobId &&
        (l.statut === "a_valider" || l.statut === "approuve") &&
        !perimees.has(l.id) &&
        (l.effaceLe !== null ||
          (charge(l)["cas"] === verdict.cas &&
            memesListes(charge(l)["changements"], verdict.changements))),
    );
    // En attente avec une autre liste de participants : refaite.
    const depassees = jumelles.filter(
      (l) =>
        l.statut === "a_valider" &&
        l.effaceLe === null &&
        !memesListes(charge(l)["inscriptions"], ligne.inscriptions),
    );
    for (const l of depassees) await refuser(l.id);
    if (jumelles.length > depassees.length) {
      bilan.dejaPrepares++;
      continue;
    }

    try {
      const r = await enqueueEmail(ligne.template, ligne.to, "fr", ligne.payload, {
        jobId: ligne.jobId,
        entityType: ligne.entityType,
        entityId: ligne.entityId,
        clientId: ligne.clientId,
        exigerValidation: true,
      });
      if (r.garePourValidation === true) bilan.prepares++;
      else if (r.retenu !== undefined || r.essaiBloque === true) bilan.retenus++;
      else bilan.echecs++;
    } catch (err) {
      Sentry.captureException(err, {
        tags: { action: "prevenirInscritsAction" },
        extra: { sessionId, entityId: ligne.entityId },
      });
      bilan.echecs++;
    }
  }
  return { data: bilan };
}

export async function prevenirInscritsAction(input: {
  sessionId: string;
}): Promise<ActionResult<BilanPreparation>> {
  const admin = await requireAdminWrite();
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { error: "Données invalides" };
  const { sessionId } = parsed.data;

  let resultat: ActionResult<BilanPreparation>;
  try {
    // La corbeille n'a pas d'unicité sur `jobId` : un verrou consultatif par session évite que
    // deux clics simultanés préparent deux fois (patron de `verrou-facture-session.ts`).
    resultat = await prisma.$transaction(
      async (tx) => {
        const cle = `annonce_session:${sessionId}`;
        const lignes = await tx.$queryRaw<Array<{ acquis: boolean }>>`
          SELECT pg_try_advisory_xact_lock(hashtext(${cle})) AS acquis`;
        if (lignes[0]?.acquis !== true) {
          return { error: "Une préparation est déjà en cours pour cette session." };
        }
        return preparer(sessionId);
      },
      { maxWait: 10_000, timeout: 60_000 },
    );
  } catch (err) {
    Sentry.captureException(err, {
      tags: { action: "prevenirInscritsAction" },
      extra: { sessionId },
    });
    return { error: "La préparation a échoué. Vérifiez les e-mails à valider, puis réessayez." };
  }

  if ("data" in resultat) {
    await logQualiopiActivity({
      action: "qualiopi.session.prevenir_inscrits",
      targetType: "TrainingSession",
      targetId: sessionId,
      changes: resultat.data,
      session: admin,
    });
  }
  return resultat;
}
