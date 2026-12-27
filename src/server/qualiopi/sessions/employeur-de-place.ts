/**
 * Quel employeur une place peut-elle recevoir ? À appeler DANS la transaction de l'écriture.
 *
 *   · Session INTRA : l'entreprise de la session, ou aucun. Un autre employeur cacherait à cette entreprise
 *     ses propres conventions dans l'espace client, ou lui montrerait le salarié d'une autre (ADR 0086).
 *   · Une convention émise nomme tous les inscrits : elle fige l'employeur de chacun.
 *
 * Rend une phrase affichée telle quelle ; `null` = permis. Reprendre la même valeur est toujours permis :
 * une donnée ancienne incohérente ne bloque pas les autres champs.
 *
 * Verrous : la session d'abord, la place ensuite.
 */
import type { DocumentType, Prisma } from "../../../../prisma/generated/client";

type Tx = Prisma.TransactionClient;

const CONVENTIONS = [
  "convention",
  "convention_tripartite",
] as const satisfies readonly DocumentType[];

const REFUS_INTRA =
  "Cette session est en intra-entreprise : un participant ne peut pas y avoir un autre employeur que l'entreprise de la session. Choisissez l'entreprise de la session, laissez le payeur vide, ou passez la session en inter-entreprises.";
const REFUS_CONVENTION =
  "Une convention est déjà émise pour cette session, et elle nomme ce participant. Annulez cette convention avant de changer d'entreprise.";
const REFUS_SESSION_CHANGEE =
  "Cette place vient de changer de session. Rechargez la page, puis recommencez.";

const FUSIONS_MAX = 10;

/** La fiche qui reste, au bout des fusions vivantes. */
async function ficheRestante(tx: Tx, clientId: string): Promise<string> {
  let id = clientId;
  for (let tour = 0; tour < FUSIONS_MAX; tour++) {
    const fusion = await tx.clientFusion.findFirst({
      where: { absorbeId: id, defaiteLe: null },
      select: { absorbantId: true },
    });
    if (fusion === null) break;
    id = fusion.absorbantId;
  }
  return id;
}

async function memeEntreprise(tx: Tx, a: string, b: string): Promise<boolean> {
  return a === b || (await ficheRestante(tx, a)) === (await ficheRestante(tx, b));
}

/** Filtré ici et pas en SQL : une négation y écarterait aussi les pièces sans ces clés. */
function estSpecimen(metadata: unknown): boolean {
  const m = metadata as {
    specimen?: unknown;
    renderData?: { data?: { estSpecimen?: unknown } | null } | null;
  } | null;
  return m?.specimen === true || m?.renderData?.data?.estSpecimen === true;
}

async function conventionEmise(tx: Tx, sessionId: string): Promise<boolean> {
  const conventions = await tx.documentGenere.findMany({
    where: {
      sessionId,
      type: { in: [...CONVENTIONS] },
      annuleeAt: null,
      remplaceeParNumero: null,
    },
    select: { metadata: true },
  });
  return conventions.some((c) => !estSpecimen(c.metadata));
}

export async function refusEmployeurDePlace(
  tx: Tx,
  enrollmentId: string,
  nouveau: string | null,
): Promise<string | null> {
  const lirePlace = () =>
    tx.enrollment.findUnique({
      where: { id: enrollmentId },
      select: { sessionId: true, clientId: true },
    });
  const sessionId = (await lirePlace())?.sessionId;
  if (sessionId === undefined) return null;
  await tx.$queryRaw`SELECT id FROM "training_sessions" WHERE id = ${sessionId}::uuid FOR SHARE`;
  await tx.$queryRaw`SELECT id FROM "enrollments" WHERE id = ${enrollmentId}::uuid FOR UPDATE`;
  const session = await tx.trainingSession.findUnique({
    where: { id: sessionId },
    select: { interEntreprises: true, clientId: true },
  });
  const place = await lirePlace();
  if (session === null || place === null || place.clientId === nouveau) return null;
  if (place.sessionId !== sessionId) return REFUS_SESSION_CHANGEE;

  const deLaSession =
    nouveau !== null &&
    (session.clientId === null || (await memeEntreprise(tx, nouveau, session.clientId)));
  if (!session.interEntreprises && nouveau !== null && !deLaSession) return REFUS_INTRA;
  // Sans employeur, la place était déjà à l'entreprise de la session : le dire ne change rien.
  if (place.clientId === null && deLaSession) return null;
  return (await conventionEmise(tx, sessionId)) ? REFUS_CONVENTION : null;
}
