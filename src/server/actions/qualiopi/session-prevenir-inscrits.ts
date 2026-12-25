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
  cleDestinataire,
  GABARITS_CHANGEMENT,
  lireAnnonce,
} from "@/server/qualiopi/sessions/lecture-annonce";
import type { Verdict } from "@/server/qualiopi/sessions/changements-a-annoncer";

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

/** Au-delà, le verrou de la transaction (60 s) risque de tomber : le reste est compté en échec. */
const BUDGET_PREPARATION_MS = 50_000;

type Changement = Extract<Verdict, { type: "changement" }>;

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
  readonly verdict: Changement;
}

const memesListes = (a: unknown, b: unknown): boolean =>
  Array.isArray(a) &&
  Array.isArray(b) &&
  JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());

/** Sans espaces ni casse, comme le filet du départ. */
const adresse = (a: string): string => a.replace(/\s+/g, "").toLowerCase();

async function preparer(
  sessionId: string,
  compteur: { refuses: number },
): Promise<ActionResult<BilanPreparation>> {
  const depart = Date.now();
  const lu = await lireAnnonce(sessionId, new Date());
  if (lu === null) return { error: "Session introuvable" };
  const { session, etat, refus, stagiaires, entreprises } = lu;

  // Les lignes encore « à valider » de cette session, devenues fausses : refusées, jamais
  // supprimées. Avant tout refus : « rien à annoncer » peut venir d'un retour en arrière.
  const existantes = await prisma.emailOutbox.findMany({
    where: { template: { in: GABARITS_CHANGEMENT }, jobId: { contains: `-${sessionId}-` } },
    select: { id: true, jobId: true, recipient: true, statut: true, payload: true, effaceLe: true },
  });
  const retirees = new Set<string>();
  /** Faux si la ligne a été validée entre la lecture et le refus : elle n'est pas retirée. */
  const refuser = async (id: string): Promise<boolean> => {
    const { count } = await prisma.emailOutbox.updateMany({
      where: { id, statut: "a_valider" },
      data: { statut: "refuse", refuseAt: new Date(), refuseMotif: MOTIF_PERIME },
    });
    if (count !== 1) return false;
    retirees.add(id);
    compteur.refuses++;
    return true;
  };
  const charge = (l: (typeof existantes)[number]) => (l.payload ?? {}) as Record<string, unknown>;

  // Les lignes attendues aujourd'hui : un `jobId` absent de cette liste n'a plus de destinataire
  // (inscription sortie, entreprise sans inscrit, personne écartée).
  const attendus = new Set<string>([
    ...stagiaires
      .filter((s) => s.email !== "")
      .map((s) => `${cleDestinataire(s.inscriptionId, sessionId)}-${etat}`),
    ...entreprises
      .filter((e) => e.email !== "")
      .map(
        (e) => `${cleDestinataire(e.clientId, sessionId)}-${etat}${e.essaiIsole ? "-essai" : ""}`,
      ),
  ]);
  for (const l of existantes) {
    if (l.statut !== "a_valider" || l.effaceLe !== null) continue;
    if (charge(l)["etat"] !== etat || l.jobId === null || !attendus.has(l.jobId)) {
      await refuser(l.id);
    }
  }

  if (refus !== null) return { error: refus };

  const formateur =
    session.formateurPrincipalId === null
      ? null
      : await prisma.trainer.findUnique({
          where: { id: session.formateurPrincipalId },
          select: { prenom: true, nom: true },
        });
  // Jamais le lien de visio dans la charge.
  const lieu = formatLieu({ ...session, lieuVisioUrl: null });
  const commun = (verdict: Changement) => ({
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
  });

  const bilan: BilanPreparation = {
    prepares: 0,
    dejaPrepares: 0,
    sansAdresse: 0,
    // Demande d'effacement : ni nommés, ni préparés.
    retenus: lu.ecartes,
    echecs: 0,
  };

  const lignes: Ligne[] = [];
  for (const s of stagiaires) {
    if (s.verdict.type !== "changement") continue;
    if (s.email === "") {
      bilan.sansAdresse++;
      continue;
    }
    lignes.push({
      template: "session-changement-stagiaire",
      jobId: `${cleDestinataire(s.inscriptionId, sessionId)}-${etat}`,
      to: s.email,
      payload: {
        ...commun(s.verdict),
        prenom: s.prenom,
        nomFamille: s.nom,
        inscriptions: [s.inscriptionId],
      },
      inscriptions: [s.inscriptionId],
      entityType: "Enrollment",
      entityId: s.inscriptionId,
      clientId: s.payeurId,
      verdict: s.verdict,
    });
  }
  for (const e of entreprises) {
    if (e.verdict.type !== "changement") continue;
    if (e.email === "") {
      bilan.sansAdresse++;
      continue;
    }
    const inscriptions = e.stagiaires.map((s) => s.inscriptionId);
    lignes.push({
      template: "session-changement-entreprise",
      jobId: `${cleDestinataire(e.clientId, sessionId)}-${etat}${e.essaiIsole ? "-essai" : ""}`,
      to: e.email,
      payload: {
        ...commun(e.verdict),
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
      verdict: e.verdict,
    });
  }

  for (const ligne of lignes) {
    if (Date.now() - depart > BUDGET_PREPARATION_MS) {
      bilan.echecs++;
      continue;
    }
    // Même destinataire, même état, même annonce, pas encore parti : déjà préparé. Une ligne
    // refusée ne compte pas ; une ligne envoyée non plus (le net est déjà calculé contre elle, et
    // un retour à un état annoncé autrefois doit se redire).
    const jumelles = existantes.filter(
      (l) =>
        l.jobId === ligne.jobId &&
        (l.statut === "a_valider" || l.statut === "approuve") &&
        !retirees.has(l.id),
    );
    // En attente avec une autre adresse, d'autres noms ou une autre annonce : refaite.
    const depassee = (l: (typeof existantes)[number]) => {
      if (l.statut !== "a_valider" || l.effaceLe !== null) return false;
      const c = charge(l);
      return (
        adresse(l.recipient) !== adresse(ligne.to) ||
        c["cas"] !== ligne.verdict.cas ||
        !memesListes(c["changements"], ligne.verdict.changements) ||
        !memesListes(c["inscriptions"], ligne.inscriptions) ||
        c["prenom"] !== ligne.payload["prenom"] ||
        c["nomFamille"] !== ligne.payload["nomFamille"] ||
        (ligne.template === "session-changement-entreprise" &&
          !memesListes(c["stagiaires"], ligne.payload["stagiaires"]))
      );
    };
    let restantes = jumelles.length;
    for (const l of jumelles.filter(depassee)) if (await refuser(l.id)) restantes--;
    if (restantes > 0) {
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

  const compteur = { refuses: 0 };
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
        return preparer(sessionId, compteur);
      },
      { maxWait: 10_000, timeout: 60_000 },
    );
  } catch (err) {
    Sentry.captureException(err, {
      tags: { action: "prevenirInscritsAction" },
      extra: { sessionId },
    });
    resultat = {
      error: "La préparation a échoué. Vérifiez les e-mails à valider, puis réessayez.",
    };
  }

  // Les refus automatiques sont tracés même quand l'action finit sans rien préparer.
  if ("data" in resultat || compteur.refuses > 0) {
    await logQualiopiActivity({
      action: "qualiopi.session.prevenir_inscrits",
      targetType: "TrainingSession",
      targetId: sessionId,
      changes: {
        ...("data" in resultat ? resultat.data : {}),
        ...(compteur.refuses > 0 ? { refuses: compteur.refuses } : {}),
      },
      session: admin,
    });
  }
  return resultat;
}
