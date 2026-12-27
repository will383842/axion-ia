/**
 * Une pièce déjà émise ne change pas d'entreprise par un geste de console.
 *
 * Les factures de place et les pièces nominatives ne portent pas de `clientId` : elles suivent
 * l'inscription. Changer l'employeur d'une inscription, ou repasser une session d'inter à intra,
 * les ferait donc passer d'une entreprise à une autre. Ces deux refus vivent ICI, et tout chemin
 * qui écrit `Enrollment.clientId` ou `TrainingSession.interEntreprises` sur une ligne existante
 * passe par eux (garde : `__tests__/reaffectation-un-seul-chemin.spec.ts`).
 *
 * Chaque fonction s'appelle DANS la transaction de l'écriture : elle pose d'abord le verrou de
 * ligne, puis lit. Un refus est une phrase affichée telle quelle à l'écran ; `null` = permis.
 *
 * Module sans `"use server"` : ce n'est pas un point d'entrée HTTP.
 */

import { normalizeSiret } from "@/lib/siret";
import { factureVivante } from "@/server/qualiopi/financements/facture-vivante";
import { STATUTS_SORTIS } from "@/server/qualiopi/inscriptions/inscriptions-actives";
import type { DocumentType, Prisma } from "../../../../prisma/generated/client";

type Tx = Prisma.TransactionClient;

/** Les pièces au nom du stagiaire qui disent ce qu'il a suivi. */
const TYPES_NOMINATIFS = [
  "attestation",
  "attestation_partielle",
  "certificat_realisation",
] as const satisfies readonly DocumentType[];

const REFUS_FACTURE =
  "Une facture est déjà émise pour cette place. Annulez-la par un avoir avant de changer d'entreprise.";
const REFUS_PIECE =
  "Une attestation ou un certificat est déjà émis pour cette place. Annulez cette pièce avant de changer d'entreprise.";
const REFUS_SANS_CLIENT =
  "Cette session n'a pas d'entreprise cliente : elle doit rester en inter-entreprises.";

/** Le SIREN d'un SIREN ou d'un SIRET ; `null` si la valeur n'en est pas un. */
function sirenDe(numero: string | null | undefined): string | null {
  const n = normalizeSiret(numero ?? "");
  return /^\d{9}(\d{5})?$/.test(n) ? n.slice(0, 9) : null;
}

/** Une pièce compte si elle n'est ni annulée (filtre SQL) ni un spécimen. */
function pieceValable(d: { metadata: unknown }): boolean {
  // Filtré ici et pas en SQL : `NOT (metadata->'specimen' = true)` écarterait aussi les pièces
  // sans la clé (NULL), c'est-à-dire presque toutes.
  return (d.metadata as { specimen?: unknown } | null)?.specimen !== true;
}

/**
 * Verrouille l'inscription et rend son employeur ACTUEL ; `null` si elle n'existe pas. L'ajout
 * d'une facture sur cette place (clé étrangère) attend la fin de la transaction, et inversement.
 */
export async function verrouillerInscription(
  tx: Tx,
  enrollmentId: string,
): Promise<{ sessionId: string; traineeId: string; clientId: string | null } | null> {
  await tx.$queryRaw`SELECT id FROM "enrollments" WHERE id = ${enrollmentId}::uuid FOR UPDATE`;
  return tx.enrollment.findUnique({
    where: { id: enrollmentId },
    select: { sessionId: true, traineeId: true, clientId: true },
  });
}

/**
 * Peut-on donner l'employeur `nouveau` à cette inscription, déjà verrouillée ?
 *
 * Une attestation peut encore naître pendant la transaction (elle n'a pas de clé vers
 * l'inscription) : sans conséquence, elle n'imprime pas l'employeur de la place et rien n'en est
 * lu pour la produire. Le résultat est celui d'une attestation émise juste après le changement.
 */
export async function refusChangementEmployeur(
  tx: Tx,
  enrollmentId: string,
  inscription: { sessionId: string; traineeId: string; clientId: string | null },
  nouveau: string | null,
): Promise<string | null> {
  if (nouveau === inscription.clientId) return null;

  const factures = await tx.factureFormation.findMany({
    where: { enrollmentId, avoirDeId: null },
    select: {
      statut: true,
      montantHtCents: true,
      destinataireSiret: true,
      avoirs: { select: { statut: true, montantHtCents: true } },
    },
  });
  // Ni annulée, ni entièrement rectifiée par un avoir : la définition partagée du dépôt.
  const bloquantes = factures.filter(factureVivante);

  if (inscription.clientId === null && nouveau !== null) {
    // Renseigner l'employeur d'une place qui n'en avait pas ne retire rien à personne, si les
    // factures déjà émises sont bien à son nom…
    if (bloquantes.length > 0) {
      const client = await tx.client.findUnique({
        where: { id: nouveau },
        select: { siren: true, siret: true },
      });
      const siren = sirenDe(client?.siren) ?? sirenDe(client?.siret);
      const toutesASonNom =
        siren !== null && bloquantes.every((f) => sirenDe(f.destinataireSiret) === siren);
      if (!toutesASonNom) return REFUS_FACTURE;
    }
    // … et si les pièces du stagiaire n'étaient pas celles du client de la session : sans
    // employeur sur la place, c'est à lui qu'elles se rattachent.
    const session = await tx.trainingSession.findUnique({
      where: { id: inscription.sessionId },
      select: { clientId: true },
    });
    const clientSession = session?.clientId ?? null;
    if (clientSession === null || clientSession === nouveau) return null;
  } else if (bloquantes.length > 0) return REFUS_FACTURE;

  const pieces = await tx.documentGenere.findMany({
    where: {
      sessionId: inscription.sessionId,
      traineeId: inscription.traineeId,
      type: { in: [...TYPES_NOMINATIFS] },
      annuleeAt: null,
    },
    select: { metadata: true },
  });
  return pieces.some(pieceValable) ? REFUS_PIECE : null;
}

/** Verrouille la session et rend son état ACTUEL ; `null` si elle n'existe pas. */
export async function verrouillerSession(
  tx: Tx,
  sessionId: string,
): Promise<{ interEntreprises: boolean; clientId: string | null } | null> {
  await tx.$queryRaw`SELECT id FROM "training_sessions" WHERE id = ${sessionId}::uuid FOR UPDATE`;
  return tx.trainingSession.findUnique({
    where: { id: sessionId },
    select: { interEntreprises: true, clientId: true },
  });
}

/**
 * Une session INTER, déjà verrouillée, peut-elle repasser en intra ? En intra, tout le dossier est
 * celui du client de la session : chaque place doit donc déjà être la sienne. Une place abandonnée
 * ou exclue ne compte que si elle porte une pièce ou une facture.
 */
export async function refusRetourIntra(
  tx: Tx,
  sessionId: string,
  clientId: string | null,
): Promise<string | null> {
  if (clientId === null) return REFUS_SANS_CLIENT;
  // Un changement d'employeur en cours sur une place se termine avant la lecture.
  await tx.$queryRaw`SELECT id FROM "enrollments" WHERE session_id = ${sessionId}::uuid ORDER BY id FOR UPDATE`;
  const ailleurs = await tx.enrollment.findMany({
    where: { sessionId, OR: [{ clientId: null }, { clientId: { not: clientId } }] },
    select: {
      statut: true,
      traineeId: true,
      facturesFormation: { where: { statut: { not: "annulee" } }, select: { id: true }, take: 1 },
    },
  });
  const sortie = (e: { statut: string }) =>
    (STATUTS_SORTIS as readonly string[]).includes(e.statut);
  const sortiesSansFacture = ailleurs.filter((e) => sortie(e) && e.facturesFormation.length === 0);
  const avecPiece = new Set<string | null>();
  if (sortiesSansFacture.length > 0) {
    const pieces = await tx.documentGenere.findMany({
      where: {
        sessionId,
        traineeId: { in: sortiesSansFacture.map((e) => e.traineeId) },
        annuleeAt: null,
      },
      select: { traineeId: true, metadata: true },
    });
    for (const p of pieces.filter(pieceValable)) avecPiece.add(p.traineeId);
  }
  const n = ailleurs.filter(
    (e) => !sortiesSansFacture.includes(e) || avecPiece.has(e.traineeId),
  ).length;
  if (n === 0) return null;
  return (
    `${n} place${n > 1 ? "s" : ""} de cette session ${n > 1 ? "n'ont" : "n'a"} pas de payeur, ou ` +
    `${n > 1 ? "ont" : "a"} une autre entreprise que celle de la session. Choisissez l'entreprise ` +
    "de la session comme « Payeur » de chaque place, puis recommencez."
  );
}
