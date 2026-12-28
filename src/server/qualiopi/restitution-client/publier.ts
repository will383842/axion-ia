/**
 * Espace client (ADR 0086, lot L8) : publie présence et satisfaction moyennes, UNE fois par session, pour
 * toutes ses entreprises ensemble. SEUL écrivain de `espace_client_restitutions`, appelé par la seule tâche
 * quotidienne : une page qui publierait ferait dépendre la date de la visite.
 *
 * Rien n'est jamais recalculé ni corrigé : la différence entre deux valeurs dirait celle d'une personne. Dans
 * le doute, on attend donc le lendemain.
 */
import { estClientTestInterne } from "@/features/dossier-client/client-test";
import { prisma } from "@/lib/prisma";
import {
  lireEtatEspaceClient,
  ouvertPour,
  type EtatEspaceClient,
} from "@/server/espace-client/interrupteur";
import { lirePerimetreSansAlerte } from "@/server/espace-client/lecture/perimetre";
import { HORS_ESSAI } from "@/server/qualiopi/essai/perimetre";
import { chargerEtatVerrou } from "@/server/qualiopi/sessions/verrou-dossier";

import { Prisma } from "../../../../prisma/generated/client";
import {
  calculerRestitution,
  collecteClose,
  DELAI_JOURS,
  inscriptionsRetenues,
  joursDepuisLaFin,
  SELECT_INSCRIPTION_MESUREE,
  type Entreprise,
} from "./calcul";

/**
 * Les stagiaires des sessions commencées depuis cette date ont été informés avant de répondre. `null` : ils ne
 * le sont pas encore, rien ne se publie. À renseigner en L11, jamais avant la date inscrite dans l'ADR 0086
 * (garde), et seulement une fois la note publique des formations rafraîchie par paliers.
 */
export const RESTITUTION_DEPUIS: Date | null = null;

/** Au-delà, la chaîne de fusions est illisible : la session attend. */
const CHAINE_MAX = 10;
const TRANSACTION = {
  // Pas « Repeatable Read » : l'instantané précéderait l'attente du verrou, et la ligne de l'autre tâche
  // resterait invisible.
  isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
  maxWait: 10_000,
  timeout: 20_000,
} as const;

export interface BilanRestitutions {
  readonly etat: "eteint" | "table_absente" | "fait";
  /** Sessions publiées pendant ce passage. */
  readonly publiees: number;
  readonly enAttente: number;
  /** Sessions en attente parce que le périmètre d'une de leurs entreprises ne se lit pas. */
  readonly perimetresRefuses: number;
  readonly erreurs: number;
}

const RIEN = { publiees: 0, enAttente: 0, perimetresRefuses: 0, erreurs: 0 };

const SELECT_SESSION = {
  id: true,
  statut: true,
  clientId: true,
  interEntreprises: true,
  estTestInterne: true,
  dateDebut: true,
  dateFin: true,
  enrollments: { select: SELECT_INSCRIPTION_MESUREE, orderBy: { id: "asc" } },
} satisfies Prisma.TrainingSessionSelect;

type Lecteur = Pick<Prisma.TransactionClient, "trainingSession">;
const lireSession = (db: Lecteur, id: string) =>
  db.trainingSession.findUnique({ where: { id }, select: SELECT_SESSION });
type SessionLue = NonNullable<Awaited<ReturnType<typeof lireSession>>>;

/** Les sessions déjà publiées, ou `null` tant que la migration n'est pas passée (le worker peut la précéder). */
async function lireSessionsFigees(): Promise<ReadonlySet<string> | null> {
  try {
    const lignes = await prisma.espaceClientRestitution.findMany({
      distinct: ["sessionId"],
      select: { sessionId: true },
    });
    return new Set(lignes.map((l) => l.sessionId));
  } catch (err) {
    if ((err as { code?: unknown } | null)?.code === "P2021") return null;
    throw err;
  }
}

async function fichePrincipale(clientId: string): Promise<string | null> {
  let id = clientId;
  for (let tour = 0; tour < CHAINE_MAX; tour++) {
    const fusion = await prisma.clientFusion.findFirst({
      where: { absorbeId: id, defaiteLe: null },
      select: { absorbantId: true },
    });
    if (fusion === null) return id;
    id = fusion.absorbantId;
  }
  return null;
}

/**
 * Les entreprises de la session, ou `null` si le périmètre de l'une ne se lit pas : en publier une partie
 * figerait des dates différentes. Une fiche qui n'est pas une entreprise n'a pas d'espace : ignorée.
 */
async function lireEntreprises(s: SessionLue): Promise<Entreprise[] | null> {
  const rattachees = [
    ...(s.interEntreprises ? [] : [s.clientId]),
    ...s.enrollments.map((i) => i.clientId),
  ].filter((id) => id !== null);
  const principales = new Set<string>();
  for (const id of new Set(rattachees)) {
    const principale = await fichePrincipale(id);
    if (principale === null) return null;
    principales.add(principale);
  }
  const entreprises: Entreprise[] = [];
  for (const clientId of principales) {
    const fiche = await prisma.client.findUnique({
      where: { id: clientId },
      select: { type: true },
    });
    if (fiche?.type !== "entreprise") continue;
    const perimetre = await lirePerimetreSansAlerte(clientId);
    if (perimetre === null) return null;
    const ficheDeTest = await estClientTestInterne(prisma, clientId);
    entreprises.push({ clientId, perimetre, ficheDeTest });
  }
  return entreprises;
}

/** Jours écoulés si le dossier est clos et la session réalisée ; `null` sinon. */
async function joursSiClos(
  s: SessionLue,
  maintenant: Date,
  tx?: Prisma.TransactionClient,
): Promise<number | null> {
  // Une séance d'essai n'est montrée à aucune entreprise : même filtre que la lecture.
  if (s.statut !== "realisee" || s.estTestInterne) return null;
  const verrou = await chargerEtatVerrou(s.id, tx, maintenant);
  if (verrou?.etat.etat !== "clos") return null;
  return joursDepuisLaFin(s.dateFin, verrou.entree.realiseeLe, maintenant);
}

type Issue = "publiee" | "en_attente" | "perimetre_refuse";

async function traiter(id: string, etat: EtatEspaceClient, maintenant: Date): Promise<Issue> {
  const session = await lireSession(prisma, id);
  if (session === null) return "en_attente";
  const jours = await joursSiClos(session, maintenant);
  if (jours === null || jours < DELAI_JOURS) return "en_attente";

  const entreprises = await lireEntreprises(session);
  if (entreprises === null) return "perimetre_refuse";
  // En « essai », une seule vraie entreprise suffit à tout retenir.
  if (!entreprises.every((e) => ouvertPour(etat, e.ficheDeTest))) return "en_attente";

  const retenues = entreprises.flatMap((e) => inscriptionsRetenues(e, session.enrollments));
  if (!collecteClose(jours, retenues, maintenant)) return "en_attente";
  const lignes = entreprises.flatMap((e) => calculerRestitution(e, session.enrollments) ?? []);
  if (lignes.length === 0) return "en_attente";

  return prisma.$transaction(async (tx): Promise<Issue> => {
    // Deux tâches se suivent ; les inscriptions, elles, ne sont pas bloquées.
    await tx.$queryRaw`SELECT "id" FROM "training_sessions" WHERE "id" = ${id}::uuid FOR NO KEY UPDATE`;
    const deja = await tx.espaceClientRestitution.findFirst({
      where: { sessionId: id },
      select: { id: true },
    });
    if (deja !== null) return "en_attente";
    // Le calcul est fait : il ne vaut que si ce qu'il a lu n'a pas bougé depuis.
    const relue = await lireSession(tx, id);
    if (relue === null || JSON.stringify(relue) !== JSON.stringify(session)) return "en_attente";
    // En dernier : un dossier rouvert entre-temps annonce une correction.
    if ((await joursSiClos(relue, maintenant, tx)) === null) return "en_attente";
    await tx.espaceClientRestitution.createMany({
      data: lignes.map((l) => ({ ...l, sessionId: id })),
      skipDuplicates: true,
    });
    return "publiee";
  }, TRANSACTION);
}

/** `depuis` ne se passe que dans les tests : la tâche s'en tient à `RESTITUTION_DEPUIS` (garde). */
export async function publierRestitutions({
  maintenant,
  depuis = RESTITUTION_DEPUIS,
}: {
  readonly maintenant: Date;
  readonly depuis?: Date | null;
}): Promise<BilanRestitutions> {
  if (depuis === null || process.env["DATABASE_URL"]?.includes("stub.invalid")) {
    return { etat: "eteint", ...RIEN };
  }
  const etat = await lireEtatEspaceClient();
  if (etat === "eteint") return { etat: "eteint", ...RIEN };
  const figees = await lireSessionsFigees();
  if (figees === null) return { etat: "table_absente", ...RIEN };

  // Aucun `take` : une session jamais publiable bloquerait les suivantes.
  const candidates = await prisma.trainingSession.findMany({
    where: {
      statut: "realisee",
      ...HORS_ESSAI,
      dateDebut: { gte: depuis },
      dateFin: { lte: new Date(maintenant.getTime() - DELAI_JOURS * 86_400_000) },
    },
    orderBy: [{ dateFin: "asc" }, { id: "asc" }],
    select: { id: true },
  });

  const bilan = { ...RIEN };
  for (const { id } of candidates) {
    if (figees.has(id)) continue;
    try {
      const issue = await traiter(id, etat, maintenant);
      if (issue === "publiee") bilan.publiees++;
      else bilan.enAttente++;
      if (issue === "perimetre_refuse") bilan.perimetresRefuses++;
    } catch (err) {
      // Une session en échec n'arrête pas les autres. Le nom de l'erreur seul : son message peut citer des valeurs.
      bilan.erreurs++;
      console.error(
        `[restitutions-client] session ${id} : ${err instanceof Error ? err.name : "erreur"}`,
      );
    }
  }
  return { etat: "fait", ...bilan };
}
