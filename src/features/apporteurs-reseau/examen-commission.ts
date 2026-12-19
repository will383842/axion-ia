// Réseau d'apporteurs — versement différé pendant l'examen de l'appel d'origine.
//
// Une commission dont l'appel d'origine est EN EXAMEN n'est pas versée tant que l'examen est ouvert :
// l'autofacture part, seul le virement attend. Un appel NON RETENU n'est ni facturé ni versé.
//
// Rien n'est écrit sur la commission : la retenue est DÉDUITE de `controle` sur la ligne d'appel
// (`TeamMemberDemandeAppel`) : `doute` = en examen, `non_retenue` = non retenu. Aucune migration,
// aucun interrupteur : éteindre un interrupteur ne fait jamais payer une ligne en examen.
//
// Une présentation n'est concernée que si TOUT ce qui suit tient :
//   · une demande de régime `appel_v4` la porte (`presentationId`) ;
//   · la ligne regardée est celle de `appelContactId` de cette demande, jamais une autre ligne ;
//   · la présentation est née de CET appel (`recueAt` de la présentation = `declareAt` de la ligne) ;
//   · elle n'a pas de ligne d'affectation forcée.
//
// ⚠️ Atteint par le WORKER (job horaire de facturation), qui peut tourner avant que les colonnes ne
// soient posées : une table ou une colonne absente (P2021, P2022) rend des ensembles VIDES (rien n'est
// retenu, comme avant). Toute autre panne est RELANCÉE : une lecture impossible ne paie jamais.
// Dans une transaction Postgres, une erreur SQL l'annule : elle n'y est jamais avalée
// (`etatExamenDansTransaction`) ; la présence des colonnes se sonde AVANT (`examenDisponible`).
// Aucun `server-only`.

import { prisma } from "@/lib/prisma";

/** Valeurs de `controle` sur la ligne d'appel. */
export const CONTROLE_EN_EXAMEN = "doute";
export const CONTROLE_NON_RETENU = "non_retenue";

/** Message à l'équipe quand un virement attend l'examen d'un appel. */
export const MESSAGE_VERSEMENT_EN_ATTENTE =
  "Versement en attente : un appel est en cours d'examen. Décidez d'abord sur la demande.";

export interface EtatExamen {
  /** Présentations dont l'appel d'origine est en examen : facturées, pas versées. */
  readonly enExamen: ReadonlySet<string>;
  /** Présentations dont l'appel d'origine est non retenu : ni facturées ni versées. */
  readonly nonRetenues: ReadonlySet<string>;
}

const VIDE: EtatExamen = { enExamen: new Set(), nonRetenues: new Set() };

/** Le sous-ensemble du client Prisma lu ici (le client lui-même ou celui d'une transaction). */
export type DbExamen = Pick<
  typeof prisma,
  | "teamMemberDemande"
  | "teamMemberDemandeAppel"
  | "presentationEntreprise"
  | "apporteurAffectationForcee"
>;

/** Table ou colonne absente (migration pas encore passée). */
function estAbsence(err: unknown): boolean {
  const code = (err as { code?: unknown } | null)?.code;
  return code === "P2021" || code === "P2022";
}

async function lire(db: DbExamen, ids: readonly string[] | undefined): Promise<EtatExamen> {
  if (ids && ids.length === 0) return VIDE;
  const demandes = await db.teamMemberDemande.findMany({
    where: {
      regime: "appel_v4",
      presentationId: ids ? { in: [...ids] } : { not: null },
      appelContactId: { not: null },
    },
    select: { id: true, presentationId: true, appelContactId: true },
  });
  if (demandes.length === 0) return VIDE;
  const lignes = await db.teamMemberDemandeAppel.findMany({
    where: {
      id: { in: demandes.map((d) => d.appelContactId!) },
      controle: { in: [CONTROLE_EN_EXAMEN, CONTROLE_NON_RETENU] },
    },
    select: { id: true, demandeId: true, declareAt: true, controle: true },
  });
  if (lignes.length === 0) return VIDE;
  const presentationIds = [...new Set(demandes.map((d) => d.presentationId!))];
  const [presentations, forcees] = await Promise.all([
    db.presentationEntreprise.findMany({
      where: { id: { in: presentationIds } },
      select: { id: true, recueAt: true },
    }),
    db.apporteurAffectationForcee.findMany({
      where: { presentationId: { in: presentationIds } },
      select: { presentationId: true },
    }),
  ]);
  const recueAt = new Map(presentations.map((p) => [p.id, p.recueAt.getTime()]));
  const forcee = new Set(forcees.map((f) => f.presentationId));
  const ligne = new Map(lignes.map((l) => [l.id, l]));
  const enExamen = new Set<string>();
  const nonRetenues = new Set<string>();
  for (const d of demandes) {
    const l = ligne.get(d.appelContactId!);
    const pid = d.presentationId!;
    // La ligne doit appartenir à CETTE demande, et la présentation être née de cet appel.
    if (!l || l.demandeId !== d.id) continue;
    if (forcee.has(pid)) continue;
    if (recueAt.get(pid) !== l.declareAt.getTime()) continue;
    if (l.controle === CONTROLE_NON_RETENU) nonRetenues.add(pid);
    else enExamen.add(pid);
  }
  // Un appel non retenu l'emporte sur un examen ouvert ailleurs : jamais dans les deux ensembles.
  return { enExamen: new Set([...enExamen].filter((pid) => !nonRetenues.has(pid))), nonRetenues };
}

/**
 * Les présentations en examen et non retenues (toutes, ou parmi `ids`). Hors transaction : une table
 * ou colonne absente rend des ensembles vides, toute autre panne est relancée.
 */
export async function etatExamenPresentations(
  db: DbExamen,
  ids?: readonly string[],
): Promise<EtatExamen> {
  try {
    return await lire(db, ids);
  } catch (err) {
    if (estAbsence(err)) return VIDE;
    throw err;
  }
}

/**
 * Même lecture DANS une transaction : aucune erreur n'y est avalée (une erreur SQL l'annule, la
 * suite ne pourrait plus rien lire). À n'appeler que si `examenDisponible()` a répondu vrai.
 */
export async function etatExamenDansTransaction(
  tx: DbExamen,
  ids?: readonly string[],
): Promise<EtatExamen> {
  return lire(tx, ids);
}

/**
 * Les tables et colonnes lues sont-elles en base ? Sondé HORS transaction. Toute autre panne que
 * l'absence est relancée (rien n'est payé).
 */
export async function examenDisponible(): Promise<boolean> {
  try {
    await Promise.all([
      prisma.teamMemberDemande.findFirst({
        select: { id: true, regime: true, presentationId: true, appelContactId: true },
      }),
      prisma.teamMemberDemandeAppel.findFirst({
        select: { id: true, demandeId: true, declareAt: true, controle: true },
      }),
      prisma.presentationEntreprise.findFirst({ select: { id: true, recueAt: true } }),
      prisma.apporteurAffectationForcee.findFirst({ select: { presentationId: true } }),
    ]);
    return true;
  } catch (err) {
    if (estAbsence(err)) return false;
    throw err;
  }
}

/**
 * Le filtre « hors examen » à poser dans un `AND` : `notIn` seul exclurait aussi les NULL (une
 * prime sans présentation doit rester payée).
 */
export function horsExamen(ids: readonly string[]): {
  OR: Array<{ presentationId: null } | { presentationId: { notIn: string[] } }>;
} {
  return { OR: [{ presentationId: null }, { presentationId: { notIn: [...ids] } }] };
}

/** `horsExamen` prêt à étaler dans un `where` ; rien à exclure = aucun filtre (requête d'avant). */
export function filtreHorsExamen(ids: Iterable<string>): {
  AND?: Array<ReturnType<typeof horsExamen>>;
} {
  const liste = [...ids];
  return liste.length === 0 ? {} : { AND: [horsExamen(liste)] };
}

/**
 * Verrou partagé sur les demandes qui portent ces présentations, pris DANS la transaction, après le
 * verrou de série et avant la relecture : une décision d'examen qui prend le verrou exclusif de la
 * demande attend la fin de la transaction, ou est déjà visible à la relecture. Ordre constant (id)
 * pour ne jamais croiser deux transactions.
 */
export async function verrouillerDemandes(
  tx: Pick<typeof prisma, "$queryRaw">,
  presentationIds: readonly string[],
): Promise<void> {
  const ids = [...new Set(presentationIds)];
  if (ids.length === 0) return;
  await tx.$queryRaw`SELECT id FROM team_member_demandes WHERE presentation_id = ANY(${ids}::uuid[]) ORDER BY id FOR SHARE`;
}
