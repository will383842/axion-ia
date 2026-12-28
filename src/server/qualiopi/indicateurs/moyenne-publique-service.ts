/**
 * Ce que `./moyenne-publique` doit savoir des sessions restituables (ADR 0086, « Moyenne publique »). La
 * règle est là-bas ; rien ici ne décide de ce qui est publié.
 *
 * Restitution éteinte : aucune requête. Sinon, un nombre fixe de requêtes, quel que soit le nombre de
 * sessions (plus une par étage de fusion de fiches).
 */
import { prisma } from "@/lib/prisma";
import { lirePublications } from "@/server/espace-client/lecture/restitutions";
import { lireSessionsJadisInter } from "@/server/espace-client/lecture/sessions-jadis-inter";
import { RESTITUTION_DEPUIS } from "@/server/qualiopi/restitution-client/depuis";
import { fichesPrincipales, fichesRattachees } from "@/server/qualiopi/restitution-client/fiches";

import type { ContexteRestitutions, SessionRestituable } from "./moyenne-publique";

const nonNuls = (ids: ReadonlyArray<string | null>): string[] => [
  ...new Set(ids.filter((id) => id !== null)),
];

/**
 * Le contexte de ces réponses, déjà filtrées par l'appelant (essais exclus). `null` : aucune ne vient d'une
 * session restituable, la moyenne reste celle de l'ADR 0087. Une panne lève : jamais de moyenne sans la règle.
 */
export async function lireContexteRestitutions(
  reponses: ReadonlyArray<{ readonly id: string }>,
): Promise<ContexteRestitutions | null> {
  const depuis = RESTITUTION_DEPUIS as Date | null;
  if (depuis === null || reponses.length === 0) return null;

  const lues = await prisma.questionnaire.findMany({
    where: { id: { in: reponses.map((r) => r.id) } },
    select: {
      id: true,
      enrollment: {
        select: {
          clientId: true,
          session: {
            select: { id: true, clientId: true, interEntreprises: true, dateDebut: true },
          },
        },
      },
    },
  });
  const recentes = nonNuls(
    lues.map(({ enrollment: { session: s } }) => (s.dateDebut >= depuis ? s.id : null)),
  );
  if (recentes.length === 0) return null;

  // Toutes les sessions intra : un inscrit sans employeur peut ne pas avoir répondu.
  const clientsIntra = nonNuls(
    lues.map(({ enrollment: { session: s } }) => (s.interEntreprises ? null : s.clientId)),
  );
  const [sessions, publications, jadisInter] = await Promise.all([
    prisma.trainingSession.findMany({
      where: { id: { in: recentes } },
      select: {
        id: true,
        clientId: true,
        interEntreprises: true,
        enrollments: { select: { clientId: true } },
      },
    }),
    lirePublications(recentes),
    lireSessionsJadisInter(clientsIntra),
  ]);

  // L'employeur ; à défaut l'entreprise de la session intra, sauf si celle-ci a été inter (périmètre L7).
  const inconnues = new Set(jadisInter);
  const employeurs = new Map(
    lues.map(({ id, enrollment: { clientId, session: s } }) => [
      id,
      clientId ?? (s.interEntreprises || inconnues.has(s.id) ? null : s.clientId),
    ]),
  );

  const principales = await fichesPrincipales(
    nonNuls([
      ...employeurs.values(),
      ...sessions.flatMap(fichesRattachees),
      ...[...publications.values()].flat().map((l) => l.clientId),
    ]),
  );
  const fiches = await prisma.client.findMany({
    where: { id: { in: nonNuls([...principales.values()]) }, type: "entreprise" },
    select: { id: true },
  });
  const entreprises = new Set(fiches.map((f) => f.id));
  const entrepriseDe = (id: string | null): string | null => {
    const principale = id === null ? null : (principales.get(id) ?? null);
    return principale !== null && entreprises.has(principale) ? principale : null;
  };

  const restituables = new Map<string, SessionRestituable>();
  for (const s of sessions) {
    const lignes = publications.get(s.id) ?? [];
    // Sans aucune entreprise, la session n'est restituée à personne. Chaîne illisible : dans le doute, si.
    const aUneEntreprise = fichesRattachees(s).some(
      (id) => principales.get(id) === null || entrepriseDe(id) !== null,
    );
    // Employeur pas encore saisi : la session peut devenir restituable. Comptée entre-temps parmi les
    // ordinaires, elle sortirait de la moyenne puis y reviendrait, et l'écart dirait la note d'une personne.
    const employeurManquant = s.enrollments.some(
      (i) =>
        i.clientId === null && (s.interEntreprises || s.clientId === null || inconnues.has(s.id)),
    );
    if (lignes.length === 0 && !aUneEntreprise && !employeurManquant) continue;
    restituables.set(s.id, {
      // Une même transaction publie toutes les lignes d'une session : même instant.
      publieLe: lignes[0]?.publieLe ?? null,
      lignes: lignes.map((l) => ({
        // Sans regarder le type : supprimée ou passée en particulier, la fiche a pu lire. Elle reste une
        // lectrice à part entière, et ses propres réponses ne comptent plus comme « autres » pour personne.
        entreprise: principales.get(l.clientId) ?? null,
        effectif: l.satisfactionEffectif,
      })),
    });
  }
  if (restituables.size === 0) return null;

  return {
    origines: new Map(
      lues.map(({ id, enrollment }) => [
        id,
        {
          sessionId: enrollment.session.id,
          entreprise: entrepriseDe(employeurs.get(id) ?? null),
        },
      ]),
    ),
    restituables,
  };
}
