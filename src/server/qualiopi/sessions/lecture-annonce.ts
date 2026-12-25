/**
 * L5d, temps 2 — lectures communes à l'écran « Prévenir les inscrits » et à son action : ce qui a
 * changé, et qui serait prévenu. Aucune écriture.
 */

import { prisma } from "@/lib/prisma";
import { decryptPii } from "@/lib/pii-crypto";
import { inscriptionsActives } from "@/server/qualiopi/inscriptions/inscriptions-actives";
import { payeurDe } from "@/server/qualiopi/notifications/champs-convocation";
import {
  empreinteEtatSession,
  SELECTION_ETAT_ANNONCE,
} from "@/server/qualiopi/sessions/etat-annonce";
import {
  annonceDeLaCharge,
  changementAAnnoncer,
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
];

export interface Stagiaire {
  readonly inscriptionId: string;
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

/** La dernière annonce réellement partie pour cette session. */
async function derniereAnnonceEnvoyee(sessionId: string): Promise<Annonce | null> {
  const envoyees = await prisma.emailOutbox.findMany({
    where: {
      template: { in: GABARITS_CHANGEMENT },
      jobId: { contains: `-${sessionId}-` },
      statut: "envoye",
      effaceLe: null,
    },
    orderBy: { createdAt: "desc" },
    select: { id: true, payload: true },
  });
  if (envoyees.length === 0) return null;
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
    if (nonRecues.has(`outbox-${ligne.id}`)) continue;
    const annonce = annonceDeLaCharge(ligne.payload);
    if (annonce !== null) return annonce;
  }
  return null;
}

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
    },
  });
  if (session === null) return null;

  const [precedente, derniere, journal] = await Promise.all([
    session.sessionReporteeId === null
      ? null
      : prisma.trainingSession.findUnique({
          where: { id: session.sessionReporteeId },
          select: SELECTION_ETAT_ANNONCE,
        }),
    derniereAnnonceEnvoyee(sessionId),
    prisma.activityLog.findMany({
      where: { targetType: "TrainingSession", targetId: sessionId, action: { in: JOURNAL_LU } },
      orderBy: { createdAt: "asc" },
      select: { action: true, changes: true },
    }),
  ]);

  const verdict: Verdict = changementAAnnoncer({
    session,
    precedente,
    derniereAnnonce: derniere,
    journal,
    maintenant,
  });

  return { session, verdict, etat: empreinteEtatSession(session) };
}

/** Qui serait prévenu : les inscrits actifs, et une ligne par entreprise payeuse. */
export async function lireDestinataires(session: {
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
      clientId: true,
      estTestInterne: true,
      trainee: { select: { prenom: true, nom: true, email: true } },
    },
  });
  const stagiaires: Stagiaire[] = lues.map((i) => ({
    inscriptionId: i.id,
    prenom: i.trainee.prenom,
    nom: i.trainee.nom,
    email: (decryptPii(i.trainee.email) ?? "").trim(),
    estTestInterne: i.estTestInterne === true,
    payeurId: payeurDe({ clientId: i.clientId, session }),
  }));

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
  return { stagiaires, entreprises };
}
