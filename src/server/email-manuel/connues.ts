/**
 * Sur quelles fiches une adresse est-elle déjà connue ? Lu par la saisie (F8) et par l'éligibilité.
 */

import { prisma } from "@/lib/prisma";

/** Une fiche déjà connue : `chemin` est relatif à la console. */
export interface Proposition {
  readonly libelle: string;
  readonly chemin: string;
}

export const ficheClient = (id: string, libelle = "Ouvrir la fiche client"): Proposition => ({
  libelle,
  chemin: `qualiopi/clients/${id}`,
});

export interface Connue {
  readonly propositions: ReadonlyArray<Proposition>;
  /** Adresse effacée ou fiche effacée quelque part : on n'écrit pas. */
  readonly effacee: boolean;
  /** Fiches clients trouvées, pour la reprise d'une création restée sans brouillon. */
  readonly clients: ReadonlyArray<string>;
}

/** Une fiche absorbée par une fusion est remplacée par celle qui reste. */
async function fichesRestantes(ids: ReadonlyArray<string>): Promise<string[]> {
  const vues = new Set<string>();
  const restantes = new Set<string>();
  for (let id of ids) {
    while (!vues.has(id)) {
      vues.add(id);
      const f = await prisma.clientFusion.findFirst({
        where: { absorbeId: id, defaiteLe: null },
        orderBy: { le: "desc" },
        select: { absorbantId: true },
      });
      if (f === null) restantes.add(id);
      else id = f.absorbantId;
    }
  }
  return [...restantes];
}

/** Cette adresse est-elle déjà sur une fiche ? Une lecture impossible LÈVE. */
export async function chercher(adresse: string, empreinte: string): Promise<Connue> {
  const meme = { equals: adresse };
  const [contacts, clients, apporteurs, formateurs, stagiaires, rdvs, demandes, candidatures] =
    await Promise.all([
      prisma.clientContactAdresse.findMany({
        where: { emailHash: empreinte },
        select: { effaceLe: true, contact: { select: { clientId: true } } },
      }),
      prisma.client.findMany({ where: { contactEmail: meme }, select: { id: true }, take: 5 }),
      prisma.apporteurReseau.findMany({
        where: { emailHash: empreinte },
        select: { id: true, effaceLe: true },
      }),
      prisma.trainer.findMany({
        where: { OR: [{ email: meme }, { emailHash: empreinte }, { emailRemplace: meme }] },
        select: { id: true },
        take: 5,
      }),
      prisma.trainee.findMany({
        where: { email: meme },
        select: { id: true, deletedAt: true },
        take: 5,
      }),
      prisma.calendlyEvent.findMany({
        where: { inviteeEmail: meme },
        orderBy: { capturedAt: "desc" },
        select: { id: true },
        take: 3,
      }),
      prisma.submission.findMany({
        where: { contactEmailHash: empreinte, deletedAt: null },
        orderBy: { submittedAt: "desc" },
        select: { id: true },
        take: 3,
      }),
      prisma.jobApplication.findMany({
        where: { emailHash: empreinte },
        orderBy: { submittedAt: "desc" },
        select: { id: true },
        take: 3,
      }),
    ]);
  const idsClients = await fichesRestantes([
    ...contacts.filter((c) => c.effaceLe === null).map((c) => c.contact.clientId),
    ...clients.map((c) => c.id),
  ]);
  return {
    effacee:
      contacts.some((c) => c.effaceLe !== null) ||
      apporteurs.some((a) => a.effaceLe !== null) ||
      stagiaires.some((s) => s.deletedAt !== null),
    clients: idsClients,
    propositions: [
      ...idsClients.map((id) => ficheClient(id)),
      ...apporteurs.map((a) => ({
        libelle: "Ouvrir la fiche apporteur",
        chemin: `apporteurs/${a.id}`,
      })),
      ...formateurs.map((f) => ({
        libelle: "Ouvrir la fiche formateur",
        chemin: `qualiopi/formateurs/${f.id}`,
      })),
      ...stagiaires.map((s) => ({
        libelle: "Ouvrir la fiche stagiaire",
        chemin: `qualiopi/stagiaires/${s.id}`,
      })),
      ...rdvs.map((r) => ({ libelle: "Ouvrir le rendez-vous", chemin: `contacts/appels/${r.id}` })),
      ...demandes.map((d) => ({
        libelle: "Répondre depuis la demande",
        chemin: `contacts/messages/${d.id}`,
      })),
      ...candidatures.map((c) => ({
        libelle: "Répondre depuis la candidature",
        chemin: `contacts/candidatures/${c.id}`,
      })),
    ],
  };
}

/** Présente sur plusieurs fiches : la saisie ne peut reprendre aucune d'elles. */
export const surPlusieursFiches = (connue: Connue): boolean =>
  connue.propositions.filter((p) => !p.chemin.startsWith("contacts/")).length > 1;
