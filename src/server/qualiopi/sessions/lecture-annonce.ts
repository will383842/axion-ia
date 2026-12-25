/**
 * L5d, temps 2 — lectures communes à l'écran « Prévenir les inscrits » et à son action : qui serait
 * prévenu, et de quoi. Aucune écriture.
 */

import { prisma } from "@/lib/prisma";
import { decryptPii } from "@/lib/pii-crypto";
import { dateDeMiseAEcart } from "@/server/email/verdict-envoi";
import { inscriptionsActives } from "@/server/qualiopi/inscriptions/inscriptions-actives";
import { payeurDe } from "@/server/qualiopi/notifications/champs-convocation";
import {
  empreinteEtatSession,
  SELECTION_ETAT_ANNONCE,
} from "@/server/qualiopi/sessions/etat-annonce";
import {
  annonceDeLaCharge,
  changementAAnnoncer,
  refusDeSession,
  MOTIF_RIEN,
  MOTIF_RIEN_SANS_ANNONCE,
  type Annonce,
  type Verdict,
} from "@/server/qualiopi/sessions/changements-a-annoncer";

export const GABARITS_CHANGEMENT = [
  "session-changement-stagiaire",
  "session-changement-entreprise",
];

const JOURNAL_LU = [
  "qualiopi.session.create",
  "qualiopi.session.dates.set",
  "qualiopi.session.lieu.set",
  "qualiopi.session.jours.save",
  "qualiopi.session.assign_formateur",
  "qualiopi.mission.rang_suivant",
];

export interface Stagiaire {
  readonly inscriptionId: string;
  readonly inscritLe: Date;
  readonly prenom: string;
  readonly nom: string;
  readonly email: string;
  readonly estTestInterne: boolean;
  readonly payeurId: string | null;
}

export interface Entreprise {
  readonly clientId: string;
  /** Inscription d'essai dans une session réelle : isolée, jugée sur son propre drapeau. */
  readonly essaiIsole: boolean;
  readonly email: string;
  readonly civilite: string | null;
  readonly prenom: string | null;
  readonly nomFamille: string | null;
  readonly stagiaires: ReadonlyArray<Stagiaire>;
}

/** Le destinataire d'un `jobId` : le `jobId` sans son empreinte d'état. */
function cleDuJob(jobId: string, sessionId: string): string {
  const fin = jobId.indexOf(`-${sessionId}-`) + sessionId.length + 1;
  return `${jobId.slice(0, fin)}${jobId.endsWith("-essai") ? "-essai" : ""}`;
}

export const cleDestinataire = (id: string, sessionId: string, essai = false): string =>
  `session-changement-${id}-${sessionId}${essai ? "-essai" : ""}`;

/** La dernière annonce réellement partie vers chaque destinataire de la session. */
async function dernieresAnnonces(sessionId: string): Promise<Map<string, Annonce>> {
  const envoyees = await prisma.emailOutbox.findMany({
    where: {
      template: { in: GABARITS_CHANGEMENT },
      jobId: { contains: `-${sessionId}-` },
      statut: "envoye",
      effaceLe: null,
    },
    orderBy: { createdAt: "desc" },
    select: { id: true, jobId: true, payload: true },
  });
  const annonces = new Map<string, Annonce>();
  if (envoyees.length === 0) return annonces;
  // Retenue au départ, en échec ou rebond : la personne n'a rien reçu.
  const perdues = await prisma.emailLog.findMany({
    where: {
      jobId: { in: envoyees.map((l) => `outbox-${l.id}`) },
      status: { in: ["cancelled", "failed", "bounced"] },
    },
    select: { jobId: true },
  });
  const nonRecues = new Set(perdues.map((p) => p.jobId));
  for (const ligne of envoyees) {
    if (ligne.jobId === null || nonRecues.has(`outbox-${ligne.id}`)) continue;
    const cle = cleDuJob(ligne.jobId, sessionId);
    const annonce = annonceDeLaCharge(ligne.payload);
    if (annonce !== null && !annonces.has(cle)) annonces.set(cle, annonce);
  }
  return annonces;
}

/**
 * Qui pourrait être prévenu : les inscrits actifs, et une ligne par entreprise payeuse.
 *
 * ⛔ Une personne qui a demandé l'effacement n'entre dans aucune liste (ni la sienne, ni celle de
 * son entreprise) : elle n'est que comptée dans `ecartes`. Une panne de lecture LÈVE.
 */
async function lireDestinataires(session: {
  id: string;
  interEntreprises: boolean;
  clientId: string | null;
  estTestInterne: boolean | null;
}) {
  const lues = await prisma.enrollment.findMany({
    where: { sessionId: session.id, ...inscriptionsActives(), trainee: { deletedAt: null } },
    orderBy: { id: "asc" },
    select: {
      id: true,
      createdAt: true,
      clientId: true,
      estTestInterne: true,
      trainee: { select: { prenom: true, nom: true, email: true } },
    },
  });
  const stagiaires: Stagiaire[] = [];
  let ecartes = 0;
  for (const i of lues) {
    const email = (decryptPii(i.trainee.email) ?? "").trim();
    if ((await dateDeMiseAEcart(email, "session-changement-stagiaire")) !== null) {
      ecartes++;
      continue;
    }
    stagiaires.push({
      inscriptionId: i.id,
      inscritLe: i.createdAt,
      prenom: i.trainee.prenom,
      nom: i.trainee.nom,
      email,
      estTestInterne: i.estTestInterne === true,
      payeurId: payeurDe({ clientId: i.clientId, session }),
    });
  }

  const groupes = new Map<string, { clientId: string; essaiIsole: boolean; liste: Stagiaire[] }>();
  for (const s of stagiaires) {
    if (s.payeurId === null) continue;
    const essaiIsole = s.estTestInterne && session.estTestInterne !== true;
    const cle = `${s.payeurId}:${essaiIsole}`;
    const groupe = groupes.get(cle) ?? { clientId: s.payeurId, essaiIsole, liste: [] };
    groupe.liste.push(s);
    groupes.set(cle, groupe);
  }
  const clients = await prisma.client.findMany({
    where: { id: { in: [...groupes.values()].map((g) => g.clientId) } },
    select: {
      id: true,
      contactEmail: true,
      contactCivilite: true,
      contactPrenom: true,
      contactNomFamille: true,
    },
  });
  const entreprises: Entreprise[] = [...groupes.values()].map((g) => {
    const c = clients.find((x) => x.id === g.clientId);
    return {
      clientId: g.clientId,
      essaiIsole: g.essaiIsole,
      email: (decryptPii(c?.contactEmail) ?? "").trim(),
      civilite: c?.contactCivilite ?? null,
      prenom: c?.contactPrenom ?? null,
      nomFamille: c?.contactNomFamille ?? null,
      stagiaires: g.liste,
    };
  });
  return { stagiaires, entreprises, ecartes };
}

/** La session, ses destinataires, et pour chacun ce qu'il y a à lui annoncer. */
export async function lireAnnonce(sessionId: string, maintenant: Date) {
  const session = await prisma.trainingSession.findUnique({
    where: { id: sessionId },
    select: {
      ...SELECTION_ETAT_ANNONCE,
      titreSession: true,
      estTestInterne: true,
      interEntreprises: true,
      clientId: true,
      sessionReporteeId: true,
      createdAt: true,
      formation: { select: { dureeHeures: true } },
    },
  });
  if (session === null) return null;

  const [precedente, annonces, journal, destinataires] = await Promise.all([
    session.sessionReporteeId === null
      ? null
      : prisma.trainingSession.findUnique({
          where: { id: session.sessionReporteeId },
          select: SELECTION_ETAT_ANNONCE,
        }),
    dernieresAnnonces(sessionId),
    prisma.activityLog.findMany({
      where: { targetType: "TrainingSession", targetId: sessionId, action: { in: JOURNAL_LU } },
      orderBy: { createdAt: "asc" },
      select: { action: true, changes: true, createdAt: true },
    }),
    lireDestinataires({ ...session, id: sessionId }),
  ]);

  const verdictPour = (cle: string, inscritLe: Date): Verdict =>
    changementAAnnoncer({
      session,
      // Inscrite directement à la nouvelle session : elle n'a jamais connu l'ancienne.
      precedente: inscritLe > session.createdAt ? null : precedente,
      derniereAnnonce: annonces.get(cle) ?? null,
      journal,
      maintenant,
      reference: inscritLe,
      dureeHeures: session.formation?.dureeHeures ?? null,
    });

  const stagiaires = destinataires.stagiaires.map((s) => ({
    ...s,
    verdict: verdictPour(cleDestinataire(s.inscriptionId, sessionId), s.inscritLe),
  }));
  const entreprises = destinataires.entreprises.map((e) => ({
    ...e,
    verdict: verdictPour(
      cleDestinataire(e.clientId, sessionId, e.essaiIsole),
      new Date(Math.min(...e.stagiaires.map((s) => s.inscritLe.getTime()))),
    ),
  }));

  const verdicts = [...stagiaires, ...entreprises].map((d) => d.verdict);
  let refus = refusDeSession(session, maintenant);
  if (refus === null && stagiaires.length === 0) refus = "Aucune personne inscrite à prévenir.";
  if (refus === null && verdicts.every((v) => v.type === "refus")) {
    refus = verdicts.some((v) => v.type === "refus" && v.motif === MOTIF_RIEN)
      ? MOTIF_RIEN
      : MOTIF_RIEN_SANS_ANNONCE;
  }

  return {
    session,
    etat: empreinteEtatSession(session),
    refus,
    stagiaires,
    entreprises,
    ecartes: destinataires.ecartes,
  };
}
