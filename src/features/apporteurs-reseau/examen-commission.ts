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
/** Valeur d'une ligne contrôlée et maintenue : n'a de sens après examen que si `controleAt` est posé. */
export const CONTROLE_MAINTENU = "coherent";

/**
 * Trace (table des événements, aucune migration) posée quand un examen sans décision a atteint sa borne : le virement
 * redevient « à faire ». Une trace par présentation (`details.presentationId`). Jamais d'écriture sur la commission.
 */
export const ACTION_EXAMEN_VIREMENT_LIBERE = "demande.examen_virement_libere";

/** Message à l'équipe quand un virement attend l'examen d'un appel. */
export const MESSAGE_VERSEMENT_EN_ATTENTE =
  "Versement en attente : un appel est en cours d'examen. Décidez d'abord sur la demande.";

export interface EtatExamen {
  /** Présentations dont l'appel d'origine est en examen : facturées, pas versées. */
  readonly enExamen: ReadonlySet<string>;
  /** Présentations dont l'appel d'origine est non retenu : ni facturées ni versées. */
  readonly nonRetenues: ReadonlySet<string>;
}

/**
 * L'état plus la lecture pour l'AFFICHAGE (jamais pour l'argent) : les présentations dont l'examen est clos et
 * maintenu, et la demande qui porte chaque présentation (lien de l'équipe).
 */
export interface EtatExamenDetail extends EtatExamen {
  /** Examen clos, appel maintenu (rempli seulement quand la lecture étendue est demandée). */
  readonly maintenues: ReadonlySet<string>;
  /** Présentation → demande qui la porte (lien de l'équipe, jamais montré à l'apporteur). */
  readonly demandeDe: ReadonlyMap<string, string>;
  /** Présentation → jour d'ouverture de l'examen (`controleAt` de la ligne en examen) ; sert à la date de réponse. */
  readonly ouvertLe: ReadonlyMap<string, Date>;
}

const VIDE: EtatExamenDetail = {
  enExamen: new Set(),
  nonRetenues: new Set(),
  maintenues: new Set(),
  demandeDe: new Map(),
  ouvertLe: new Map(),
};

/** Le sous-ensemble du client Prisma lu ici (le client lui-même ou celui d'une transaction). */
export type DbExamen = Pick<
  typeof prisma,
  | "teamMemberDemande"
  | "teamMemberDemandeAppel"
  | "presentationEntreprise"
  | "apporteurAffectationForcee"
> & {
  /** Facultatif : la trace de libération n'est lue que par les appelants qui portent la table des événements. */
  teamMemberEvent?: Pick<typeof prisma.teamMemberEvent, "findMany">;
};

/** Table ou colonne absente (migration pas encore passée). */
function estAbsence(err: unknown): boolean {
  const code = (err as { code?: unknown } | null)?.code;
  return code === "P2021" || code === "P2022";
}

async function lire(
  db: DbExamen,
  ids: readonly string[] | undefined,
  etendu = false,
): Promise<EtatExamenDetail> {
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
      // Lecture étendue (affichage seul) : en plus, les examens clos et maintenus. Sans elle, la requête d'avant.
      ...(etendu
        ? {
            OR: [
              { controle: { in: [CONTROLE_EN_EXAMEN, CONTROLE_NON_RETENU] } },
              { controle: CONTROLE_MAINTENU, controleAt: { not: null } },
            ],
          }
        : { controle: { in: [CONTROLE_EN_EXAMEN, CONTROLE_NON_RETENU] } }),
    },
    select: { id: true, demandeId: true, declareAt: true, controle: true, controleAt: true },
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
  const maintenues = new Set<string>();
  const demandeDe = new Map<string, string>();
  const ouvertLe = new Map<string, Date>();
  for (const d of demandes) {
    const l = ligne.get(d.appelContactId!);
    const pid = d.presentationId!;
    // La ligne doit appartenir à CETTE demande, et la présentation être née de cet appel.
    if (!l || l.demandeId !== d.id) continue;
    if (forcee.has(pid)) continue;
    if (recueAt.get(pid) !== l.declareAt.getTime()) continue;
    if (l.controle === CONTROLE_NON_RETENU) nonRetenues.add(pid);
    else if (l.controle === CONTROLE_MAINTENU) maintenues.add(pid);
    else enExamen.add(pid);
    if (l.controle !== CONTROLE_MAINTENU) demandeDe.set(pid, d.id);
    if (l.controle === CONTROLE_EN_EXAMEN && l.controleAt) ouvertLe.set(pid, l.controleAt);
  }
  // Un appel non retenu l'emporte sur un examen ouvert ailleurs : jamais dans les deux ensembles.
  const sansNonRetenues = [...enExamen].filter((pid) => !nonRetenues.has(pid));
  // Un examen sans décision à sa borne (15e jour ou échéance du virement) ne retient plus le virement : la trace posée par
  // le passage des bornes le dit. Lecture seule ; rien n'est lu quand aucun examen n'est ouvert.
  const liberees = new Set<string>();
  if (sansNonRetenues.length > 0 && db.teamMemberEvent) {
    const traces = await db.teamMemberEvent.findMany({
      where: { action: ACTION_EXAMEN_VIREMENT_LIBERE },
      select: { details: true },
    });
    for (const t of traces) {
      const pid = (t.details as { presentationId?: unknown } | null)?.presentationId;
      if (typeof pid === "string") liberees.add(pid);
    }
  }
  const ouverts = new Set(sansNonRetenues.filter((pid) => !liberees.has(pid)));
  return {
    enExamen: ouverts,
    nonRetenues,
    // Un examen ouvert ou un appel non retenu l'emporte sur un examen clos ailleurs.
    maintenues: new Set(
      [...maintenues].filter((pid) => !ouverts.has(pid) && !nonRetenues.has(pid)),
    ),
    demandeDe,
    ouvertLe,
  };
}

/** L'état d'avant, sans les champs d'affichage : les appelants d'argent reçoivent exactement ce qu'ils recevaient. */
const reduit = (d: EtatExamenDetail): EtatExamen => ({
  enExamen: d.enExamen,
  nonRetenues: d.nonRetenues,
});

/**
 * Les présentations en examen et non retenues (toutes, ou parmi `ids`). Hors transaction : une table
 * ou colonne absente rend des ensembles vides, toute autre panne est relancée.
 */
export async function etatExamenPresentations(
  db: DbExamen,
  ids?: readonly string[],
): Promise<EtatExamen> {
  try {
    return reduit(await lire(db, ids));
  } catch (err) {
    if (estAbsence(err)) return reduit(VIDE);
    throw err;
  }
}

/**
 * LA MÊME règle de lien, lue pour l'AFFICHAGE : en plus, les examens clos et maintenus et la demande de chaque
 * présentation. Aucune règle d'argent n'en dépend. Mêmes pannes qu'au-dessus (absence = vide, le reste relancé).
 */
export async function detailExamenPresentations(
  db: DbExamen,
  ids?: readonly string[],
): Promise<EtatExamenDetail> {
  try {
    return await lire(db, ids, true);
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
  return reduit(await lire(tx, ids));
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
