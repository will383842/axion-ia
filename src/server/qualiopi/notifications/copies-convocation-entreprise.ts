/**
 * L5f (b) — la copie de convocation à l'entreprise, UNE par entreprise.
 *
 * Appelé après la boucle des convocations (`handleConvocationJ5`). La sélection est un
 * ÉTAT, pas un événement : un passage manqué se rattrape au suivant, et un retardataire
 * reçoit un second e-mail avec lui seul. La convocation du stagiaire n'est pas touchée.
 *
 * Une inscription est DÉJÀ COUVERTE quand une ligne de la corbeille (quel que soit son
 * statut) la porte et date d'après sa dernière convocation : charge `inscriptions` des
 * copies groupées, ou ancienne clé par inscription. Une nouvelle convocation (session
 * reportée) redonne donc droit à une copie.
 *
 * Une copie EN ATTENTE devenue fausse (un stagiaire nommé n'est plus inscrit à la session
 * pour cette entreprise) est d'abord passée à `refuse` avec `MOTIF_COPIE_PERIMEE` : elle
 * ne couvre alors personne, et les stagiaires restants reçoivent une copie juste.
 *
 * ⚠️ Atteint par le WORKER : aucun import `server-only`, Next ni Server Action.
 * Aucun nom ni adresse dans les journaux : identifiants seulement.
 */

import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { documentPdfKey } from "@/lib/r2-storage";
import { enqueueEmail } from "@/server/queue/queues";
import { ACTION_JOURNAL_CONVOCATION_ENVOYEE } from "@/server/qualiopi/convocation-v2/blocage";
import { libelleModaliteMinuscule } from "@/server/qualiopi/documents/libelles-enumerations";
import { destinatairesAutorises, lireAdressesDEssai } from "@/server/qualiopi/essai/liste-blanche";
import {
  estInscriptionActive,
  inscriptionsActives,
} from "@/server/qualiopi/inscriptions/inscriptions-actives";
import { fmtDate, libellePiece, lieuSiConnu } from "./champs-convocation";

/** Prudence : la limite de taille d'un message chez le prestataire n'est pas vérifiée. */
export const STAGIAIRES_PAR_COPIE = 15;

/** Marge entre l'horodatage de la convocation et celui d'une ligne écrite juste après. */
const MARGE_HORLOGE_MS = 60_000;

const PREFIXE_ANCIEN = "qualiopi-convocation-copie-";
const PREFIXE_GROUPE = `${PREFIXE_ANCIEN}groupe-`;

/** Motif du retrait automatique. Constant et sans nom : il est relu pour la couverture. */
export const MOTIF_COPIE_PERIMEE =
  "Retrait automatique : un stagiaire nommé n'est plus inscrit à cette session pour cette entreprise.";

/** En inter-entreprises, un stagiaire sans employeur n'est rattaché à personne. */
function payeurDe(i: {
  clientId: string | null;
  session: { interEntreprises: boolean; clientId: string | null };
}): string | null {
  return i.clientId ?? (i.session.interEntreprises ? null : i.session.clientId);
}

function idsCouverts(payload: unknown): string[] {
  const ids = (payload as { inscriptions?: unknown } | null)?.inscriptions;
  return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string") : [];
}

/**
 * Passe à `refuse` les copies groupées EN ATTENTE, de sessions pas encore commencées, qui
 * nomment quelqu'un qui n'y est plus. Écriture conditionnelle : une ligne approuvée ou
 * envoyée entre-temps n'est pas touchée. Jamais de suppression.
 */
async function retirerCopiesPerimees(maintenant: Date): Promise<void> {
  const enAttente = await prisma.emailOutbox.findMany({
    where: {
      template: "qualiopi-convocation",
      statut: "a_valider",
      effaceLe: null,
      jobId: { startsWith: PREFIXE_GROUPE },
    },
    select: { id: true, jobId: true, payload: true },
  });
  if (enAttente.length === 0) return;

  const aVenir = await prisma.trainingSession.findMany({
    where: { dateDebut: { gt: maintenant } },
    select: { id: true },
  });
  const lignes = enAttente.filter((l) =>
    aVenir.some((s) => l.jobId?.startsWith(`${PREFIXE_GROUPE}${s.id}-`)),
  );
  if (lignes.length === 0) return;

  const inscriptions = await prisma.enrollment.findMany({
    where: { id: { in: lignes.flatMap((l) => idsCouverts(l.payload)) } },
    select: {
      id: true,
      statut: true,
      clientId: true,
      session: { select: { id: true, statut: true, interEntreprises: true, clientId: true } },
    },
  });
  const parId = new Map(inscriptions.map((i) => [i.id, i]));

  for (const ligne of lignes) {
    const perimee = idsCouverts(ligne.payload).some((id) => {
      const i = parId.get(id);
      if (!i || !estInscriptionActive(i.statut) || i.session.statut === "reportee") return true;
      // La clé de la ligne porte sa session et son payeur.
      return !ligne.jobId?.startsWith(`${PREFIXE_GROUPE}${i.session.id}-${payeurDe(i)}-`);
    });
    if (!perimee) continue;
    await prisma.emailOutbox.updateMany({
      where: { id: ligne.id, statut: "a_valider" },
      data: { statut: "refuse", refuseAt: maintenant, refuseMotif: MOTIF_COPIE_PERIMEE },
    });
  }
}

/** Pure : « A », « A et B », « A, B et C ». */
export function enumererNoms(noms: readonly string[]): string {
  if (noms.length <= 1) return noms[0] ?? "";
  return `${noms.slice(0, -1).join(", ")} et ${noms[noms.length - 1]}`;
}

async function lireCandidates(maintenant: Date) {
  return prisma.enrollment.findMany({
    where: {
      ...inscriptionsActives(),
      convocationEnvoyeeAt: { not: null },
      trainee: { deletedAt: null },
      session: { statut: "planifiee", dateDebut: { gt: maintenant } },
    },
    orderBy: { id: "asc" },
    select: {
      id: true,
      estTestInterne: true,
      clientId: true,
      convocationEnvoyeeAt: true,
      trainee: { select: { prenom: true, nom: true } },
      session: {
        select: {
          id: true,
          estTestInterne: true,
          interEntreprises: true,
          clientId: true,
          numero: true,
          titreSession: true,
          dateDebut: true,
          dateFin: true,
          modalite: true,
          lieuType: true,
          lieuIntitule: true,
          lieuAdresse: true,
          lieuCodePostal: true,
          lieuVille: true,
          lieuSalle: true,
          lieuVisioUrl: true,
        },
      },
    },
  });
}

type Candidate = Awaited<ReturnType<typeof lireCandidates>>[number] & {
  /** Les pièces jointes à SA convocation, telles que journalisées. */
  documentIds: readonly string[];
};

interface Groupe {
  readonly clientId: string;
  /** Inscription d'essai dans une session réelle : isolée, jugée sur son propre drapeau. */
  readonly essaiIsole: boolean;
  readonly inscriptions: Candidate[];
}

export async function preparerCopiesConvocationEntreprise(
  maintenant: Date,
): Promise<{ prepares: number; erreurs: number }> {
  const bilan = { prepares: 0, erreurs: 0 };
  // Avant toute sortie anticipée : il peut ne rester personne à convoquer.
  try {
    await retirerCopiesPerimees(maintenant);
  } catch (err) {
    bilan.erreurs++;
    console.error(
      "[convocation] copies entreprise périmées non retirées :",
      err instanceof Error ? err.name : "erreur",
    );
  }
  const lignes = await lireCandidates(maintenant);
  if (lignes.length === 0) return bilan;

  // La ligne de journal n'est écrite que par la convocation v2 : c'est elle qui ouvre la copie.
  const journal = await prisma.activityLog.findMany({
    where: {
      action: ACTION_JOURNAL_CONVOCATION_ENVOYEE,
      targetType: "Enrollment",
      targetId: { in: lignes.map((l) => l.id) },
    },
    orderBy: { createdAt: "desc" },
    select: { targetId: true, createdAt: true, changes: true },
  });
  const dernier = new Map<string, (typeof journal)[number]>();
  for (const j of journal) {
    if (j.targetId !== null && !dernier.has(j.targetId)) dernier.set(j.targetId, j);
  }

  const groupes = new Map<string, Groupe>();
  for (const l of lignes) {
    const trace = dernier.get(l.id);
    const convoquee = l.convocationEnvoyeeAt;
    if (!trace || !convoquee) continue;
    if (trace.createdAt.getTime() < convoquee.getTime() - MARGE_HORLOGE_MS) continue;
    const clientId = payeurDe(l);
    if (!clientId) continue;
    const documents = (trace.changes as { documents?: Array<{ id?: unknown }> } | null)?.documents;
    const essaiIsole = l.estTestInterne === true && l.session.estTestInterne !== true;
    const cle = `${l.session.id}:${clientId}:${essaiIsole}`;
    const groupe = groupes.get(cle) ?? { clientId, essaiIsole, inscriptions: [] };
    groupe.inscriptions.push({
      ...l,
      documentIds: (documents ?? []).flatMap((d) => (typeof d.id === "string" ? [d.id] : [])),
    });
    groupes.set(cle, groupe);
  }

  // Une erreur sur une entreprise n'arrête pas les autres.
  for (const groupe of groupes.values()) {
    try {
      bilan.prepares += await preparerPourEntreprise(groupe);
    } catch (err) {
      bilan.erreurs++;
      console.error(
        `[convocation] copie entreprise non préparée (session ${groupe.inscriptions[0]?.session.id}, ` +
          `client ${groupe.clientId}) :`,
        err instanceof Error ? err.name : "erreur",
      );
    }
  }
  return bilan;
}

/** Les inscriptions qu'aucune ligne de la corbeille ne couvre ; aucune si une charge est neutralisée. */
async function nonCouvertes(groupe: Groupe): Promise<Candidate[]> {
  const session = groupe.inscriptions[0]!.session;
  const prefixeGroupe = `${PREFIXE_GROUPE}${session.id}-${groupe.clientId}-`;
  const lignes = await prisma.emailOutbox.findMany({
    where: {
      template: "qualiopi-convocation",
      OR: [
        { jobId: { startsWith: prefixeGroupe } },
        ...groupe.inscriptions.map((i) => ({ jobId: { startsWith: `${PREFIXE_ANCIEN}${i.id}-` } })),
      ],
    },
    select: {
      jobId: true,
      payload: true,
      createdAt: true,
      effaceLe: true,
      statut: true,
      refuseMotif: true,
    },
  });

  const couvertesLe = new Map<string, number>();
  const couvrir = (id: string, le: Date) =>
    couvertesLe.set(id, Math.max(couvertesLe.get(id) ?? 0, le.getTime()));
  for (const ligne of lignes) {
    // Neutralisée par un effacement : on ne sait plus qui elle couvrait.
    if (ligne.effaceLe !== null) return [];
    // Retirée comme périmée : elle ne couvre personne. Un refus du fondateur, lui, couvre.
    if (ligne.statut === "refuse" && ligne.refuseMotif === MOTIF_COPIE_PERIMEE) continue;
    if (ligne.jobId?.startsWith(PREFIXE_GROUPE)) {
      const ids = (ligne.payload as { inscriptions?: unknown } | null)?.inscriptions;
      if (!Array.isArray(ids) || ids.length === 0) return [];
      for (const id of ids) if (typeof id === "string") couvrir(id, ligne.createdAt);
    } else {
      const id = groupe.inscriptions.find((i) =>
        ligne.jobId?.startsWith(`${PREFIXE_ANCIEN}${i.id}-`),
      )?.id;
      if (id) couvrir(id, ligne.createdAt);
    }
  }
  return groupe.inscriptions.filter(
    (i) => (couvertesLe.get(i.id) ?? 0) < i.convocationEnvoyeeAt!.getTime() - MARGE_HORLOGE_MS,
  );
}

async function preparerPourEntreprise(groupe: Groupe): Promise<number> {
  const restantes = await nonCouvertes(groupe);
  if (restantes.length === 0) return 0;

  const client = await prisma.client.findUnique({
    where: { id: groupe.clientId },
    select: { contactEmail: true },
  });
  const destinataire = client?.contactEmail?.trim();
  if (!destinataire) return 0;

  // Essai vers une adresse hors liste blanche : la file le bloquerait et le journaliserait
  // à chaque passage. On passe sans rien écrire.
  const essai = groupe.essaiIsole || restantes[0]!.session.estTestInterne === true;
  if (essai && !destinatairesAutorises([destinataire], await lireAdressesDEssai())) return 0;

  const documents = await prisma.documentGenere.findMany({
    where: {
      id: { in: restantes.flatMap((i) => [...i.documentIds]) },
      type: { in: ["convocation", "programme"] },
      annuleeAt: null,
      pdfUrl: { not: null },
    },
    orderBy: { createdAt: "desc" },
    select: { id: true, type: true, numero: true, createdAt: true },
  });
  const convocationDe = (i: Candidate) =>
    documents.find((d) => d.type === "convocation" && i.documentIds.includes(d.id));

  // Jamais un nom annoncé sans sa pièce.
  const joignables = restantes.filter((i) => {
    if (convocationDe(i)) return true;
    console.error(
      `[convocation] copie entreprise : convocation introuvable (inscription ${i.id}), non jointe`,
    );
    return false;
  });

  let prepares = 0;
  for (let debut = 0; debut < joignables.length; debut += STAGIAIRES_PAR_COPIE) {
    const lot = joignables.slice(debut, debut + STAGIAIRES_PAR_COPIE);
    const convocations = lot.map((i) => convocationDe(i)!);
    // Le programme une seule fois : le plus récent de ceux remis à ce lot.
    const programme = documents.find(
      (d) => d.type === "programme" && lot.some((i) => i.documentIds.includes(d.id)),
    );
    const session = lot[0]!.session;
    const empreinte = createHash("sha256")
      .update(lot.map((i) => `${i.id}:${i.convocationEnvoyeeAt!.toISOString()}`).join("|"))
      .digest("hex")
      .slice(0, 12);

    const copie = await enqueueEmail(
      "qualiopi-convocation",
      destinataire,
      "fr",
      {
        copieEntreprise: true,
        stagiairePrenomNom: enumererNoms(lot.map((i) => `${i.trainee.prenom} ${i.trainee.nom}`)),
        titreFormation: session.titreSession,
        dateDebut: fmtDate(session.dateDebut),
        dateFin: fmtDate(session.dateFin),
        ...lieuSiConnu(session),
        modalite: libelleModaliteMinuscule(session.modalite),
        numeroSession: session.numero,
        piecesJointes: [
          convocations.length > 1 ? "convocations" : libellePiece("convocation"),
          ...(programme ? [libellePiece("programme")] : []),
        ],
        /** Identifiants des inscriptions couvertes — relus ici, jamais affichés. */
        inscriptions: lot.map((i) => i.id),
      },
      {
        jobId: `${PREFIXE_GROUPE}${session.id}-${groupe.clientId}-${empreinte}`,
        ...(groupe.essaiIsole
          ? { entityType: "Enrollment", entityId: lot[0]!.id }
          : { entityType: "TrainingSession", entityId: session.id }),
        clientId: groupe.clientId,
        // Rien ne part à un client sans validation.
        exigerValidation: true,
        attachments: [...convocations, ...(programme ? [programme] : [])].map((d) => ({
          filename: `${d.numero} - ${d.type === "programme" ? "Programme de formation" : "Convocation"}.pdf`,
          r2Key: documentPdfKey({ type: d.type, numero: d.numero, createdAt: d.createdAt }),
          contentType: "application/pdf",
        })),
      },
    );
    if (copie.enqueued || copie.garePourValidation === true) {
      prepares++;
    } else {
      console.error(
        `[convocation] copie entreprise NON mise en attente (session ${session.id}, ` +
          `client ${groupe.clientId}) — reprise au passage suivant`,
      );
    }
  }
  return prepares;
}
