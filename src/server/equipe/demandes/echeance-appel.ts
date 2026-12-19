/**
 * Échéance des offres et des options d'appel (régime « appel_v4 »).
 *
 * Appelé en tête du passage planifié `demandes-reprise` (aucun cron, aucune file, aucune migration). Deux passes :
 *  1. `passerEcheancesAppel` : une demande `appel_v4` sans reprise, sans rappel de la personne et sans contact joint
 *     dont l'heure limite est passée est reprise par l'équipe, DATÉE DE L'HEURE LIMITE (et non de l'heure du passage) :
 *       · sans option (`appel_etat` vide) : limite = `garde_jusqu_at` ;
 *       · option ou essai : limite = `appel_jusqu_at`.
 *     L'état passe à `echue` DANS la même écriture, ce qui libère la place de l'index unique partiel (une option échue
 *     la GARDE tant que son état est `option`/`essai`), puis l'entreprise est prise en charge par la Société (art. 3.5),
 *     datée de la limite aussi, sous le même verrou.
 *  2. `reparerPrisesEnChargeAppel` : une demande échue avec SIREN, sans prise en charge ni trace de refus (reprise
 *     écrite, prise en charge perdue), voit la prise en charge recréée, datée de la limite. Idempotente.
 *
 * UNE transaction Serializable par ligne (`avecRelanceSerialisation`) : verrou en première requête, heure RELUE dedans
 * (une option dont la limite tombe 1 ms plus tard n'est pas reprise), ligne relue, écriture conditionnelle (un contact
 * ou un autre passage gagnant : `count` ≠ 1, on sort sans rien écrire). Une panne au milieu n'écrit rien : la reprise et
 * la prise en charge sont liées. Un refus de la prise en charge (`occupee`, `fenetre_premier_rang`) laisse la reprise
 * en place et écrit la trace du refus DANS la transaction (c'est elle que la réparation lit).
 *
 * Ni e-mail ni alerte : `appel_echu` n'entre pas dans les motifs d'alerte. Une seule trace, après la transaction.
 * Les lignes `garde_v3` et sans régime ne sont jamais lues. Atteint par le WORKER : aucun `server-only`, aucun gros import.
 */
import { REGIME_APPEL_V4, verrouillerDemande } from "@/features/apporteurs-reseau/option-appel";
import {
  prendreEnChargeDansTx,
  type TxPriseEnCharge,
} from "@/features/apporteurs-reseau/prise-en-charge-societe";
import {
  avecRelanceSerialisation,
  OPTIONS_SERIALIZABLE,
} from "@/features/apporteurs-reseau/serialisation";
import { prisma } from "@/lib/prisma";

export const MOTIF_APPEL_ECHU = "appel_echu";
export const ETAT_APPEL_ECHUE = "echue";
export const PRISE_EN_CHARGE_APPEL_PAR = "systeme";
export const PRISE_EN_CHARGE_APPEL_MOTIF = "appel échu";
export const ACTION_REPRISE = "demande.reprise";
export const ACTION_PRISE_EN_CHARGE_REFUSEE = "demande.prise_en_charge_refusee";

const LOT = 200;
const JOUR_MS = 86_400_000;
/** Au-delà de 60 jours, une prise en charge datée de la limite serait déjà terminée : plus rien à réparer. */
const FENETRE_REPARATION_MS = 60 * JOUR_MS;

type Tx = Pick<typeof prisma, "teamMemberDemande" | "teamMemberEvent"> & {
  $executeRaw: (q: TemplateStringsArray, ...v: unknown[]) => Promise<number>;
  priseEnChargeSociete: Pick<typeof prisma.priseEnChargeSociete, "findFirst">;
};
type Db = Pick<typeof prisma, "teamMemberDemande"> & {
  $transaction: <T>(
    fn: (tx: Tx) => Promise<T>,
    options?: { isolationLevel?: "Serializable" },
  ) => Promise<T>;
};

export interface DependancesEcheance {
  /** L'heure RELUE dans la transaction (injectable : les tests la placent à la milliseconde). */
  heure: () => Date | Promise<Date>;
  priseEnCharge: typeof prendreEnChargeDansTx;
}

export const DEPENDANCES_ECHEANCE: DependancesEcheance = {
  heure: () => new Date(),
  priseEnCharge: prendreEnChargeDansTx,
};

export interface ResultatEcheanceAppel {
  reprises: number;
  repares: number;
}

function codeAbsent(e: unknown): boolean {
  const code = (e as { code?: unknown } | null)?.code;
  return code === "P2021" || code === "P2022";
}

const nomErreur = (e: unknown): string => (e instanceof Error ? e.name : "erreur");

type LigneEcheance = {
  id: string;
  memberId: string;
  siren: string | null;
  siret: string | null;
  appelEtat: string | null;
  appelJusquAt: Date | null;
  gardeJusquAt: Date | null;
};

const SELECTION = {
  id: true,
  memberId: true,
  siren: true,
  siret: true,
  appelEtat: true,
  appelJusquAt: true,
  gardeJusquAt: true,
} as const;

/** L'heure limite de la ligne : `appel_jusqu_at` (option, essai) ou `garde_jusqu_at` (offre sans option) ; `null` sinon. */
function limiteDe(l: Pick<LigneEcheance, "appelEtat" | "appelJusquAt" | "gardeJusquAt">) {
  if (l.appelEtat === "option" || l.appelEtat === "essai") return l.appelJusquAt;
  if (l.appelEtat === null) return l.gardeJusquAt;
  return null;
}

/** La condition d'écriture qui reprend la branche lue : même état, même heure limite. */
function brancheDe(l: LigneEcheance, limite: Date) {
  return l.appelEtat === null
    ? { appelEtat: null, gardeJusquAt: limite }
    : { appelEtat: l.appelEtat, appelJusquAt: limite };
}

async function tracer(
  db: Pick<typeof prisma, "teamMemberEvent">,
  memberId: string,
  action: string,
  details: { [k: string]: string },
): Promise<void> {
  await db.teamMemberEvent.create({ data: { memberId, action, actor: "systeme", details } });
}

/** La prise en charge de l'article 3.5, dans la transaction : refus tracé, jamais bloquant pour la reprise. */
async function prendreEnChargeEchue(
  tx: Tx,
  dep: DependancesEcheance,
  l: LigneEcheance & { siren: string },
  limite: Date,
  controleAt: Date,
): Promise<void> {
  const pec = await dep.priseEnCharge(
    tx as unknown as TxPriseEnCharge,
    l.siren,
    l.siret ?? null,
    PRISE_EN_CHARGE_APPEL_PAR,
    PRISE_EN_CHARGE_APPEL_MOTIF,
    controleAt,
    { enregistreeAt: limite },
  );
  if (!pec.ok) {
    // La reprise reste ; le refus est écrit avec elle (lu par la réparation pour ne rien recréer).
    await tracer(tx, l.memberId, ACTION_PRISE_EN_CHARGE_REFUSEE, {
      demandeId: l.id,
      motif: pec.motif,
    });
  }
}

async function echoir(
  db: Db,
  pre: LigneEcheance,
  dep: DependancesEcheance,
): Promise<"ecrite" | "rien"> {
  const fait = await avecRelanceSerialisation(() =>
    db.$transaction(async (tx) => {
      // 1. Le verrou, en PREMIÈRE requête (un instantané Serializable se fige à la première lecture).
      await verrouillerDemande(tx, { siren: pre.siren, demandeId: pre.id, avecDemande: true });
      // 2. L'heure, relue dedans : c'est elle qui décide, pas celle du début du passage.
      const maintenant = await dep.heure();
      const l = await tx.teamMemberDemande.findUnique({ where: { id: pre.id }, select: SELECTION });
      if (!l || l.siren !== pre.siren) return null;
      const limite = limiteDe(l);
      if (!limite || limite.getTime() > maintenant.getTime()) return null;
      const n = await tx.teamMemberDemande.updateMany({
        where: {
          id: l.id,
          regime: REGIME_APPEL_V4,
          repriseAt: null,
          rappelPersonneAt: null,
          appelContactId: null,
          siren: l.siren,
          ...brancheDe(l, limite),
        },
        data: {
          repriseAt: limite,
          repriseMotif: MOTIF_APPEL_ECHU,
          reprisePar: "systeme",
          appelEtat: ETAT_APPEL_ECHUE,
        },
      });
      if (n.count !== 1) return null; // un contact ou un autre passage a gagné : rien d'écrit.
      if (l.siren)
        await prendreEnChargeEchue(tx, dep, { ...l, siren: l.siren }, limite, maintenant);
      return { memberId: l.memberId };
    }, OPTIONS_SERIALIZABLE),
  );
  if (!fait) return "rien";
  // Après la transaction : la trace. Elle manque sans défaire la reprise.
  await tracer(db as unknown as Tx, fait.memberId, ACTION_REPRISE, {
    demandeId: pre.id,
    motif: MOTIF_APPEL_ECHU,
  }).catch(() => undefined);
  return "ecrite";
}

export async function passerEcheancesAppel(
  maintenant: Date,
  db: Db = prisma as unknown as Db,
  dep: DependancesEcheance = DEPENDANCES_ECHEANCE,
): Promise<ResultatEcheanceAppel> {
  const resultat: ResultatEcheanceAppel = { reprises: 0, repares: 0 };
  try {
    const lignes = await db.teamMemberDemande.findMany({
      where: {
        regime: REGIME_APPEL_V4,
        repriseAt: null,
        rappelPersonneAt: null,
        appelContactId: null,
        OR: [
          { appelEtat: null, gardeJusquAt: { lte: maintenant } },
          { appelEtat: { in: ["option", "essai"] }, appelJusquAt: { lte: maintenant } },
        ],
      },
      select: SELECTION,
      orderBy: { id: "asc" },
      take: LOT,
    });
    for (const l of lignes) {
      try {
        if ((await echoir(db, l, dep)) === "ecrite") resultat.reprises += 1;
      } catch (e) {
        if (codeAbsent(e)) throw e;
        // Jamais bloquant : rien n'a été écrit pour cette ligne, le passage suivant la reprend.
        console.error(`[demandes-appel] échéance non écrite (${nomErreur(e)})`);
      }
    }
    const r = await reparerPrisesEnChargeAppel(maintenant, db, dep);
    resultat.repares = r.repares;
  } catch (e) {
    // Worker en avance sur la migration : table ou colonne absente. Sortie sans bruit.
    if (!codeAbsent(e)) console.error(`[demandes-appel] passage non terminé (${nomErreur(e)})`);
  }
  return resultat;
}

/**
 * Réparation : une demande échue (`echue`, motif `appel_echu`) avec SIREN, sans prise en charge de la Société datée de sa
 * reprise ni trace de refus, voit sa prise en charge recréée, DATÉE DE LA LIMITE ; l'occupation est contrôlée à l'heure
 * relue. Idempotente : le second passage trouve la prise en charge (ou le refus tracé).
 */
export async function reparerPrisesEnChargeAppel(
  maintenant: Date,
  db: Db = prisma as unknown as Db,
  dep: DependancesEcheance = DEPENDANCES_ECHEANCE,
): Promise<{ repares: number }> {
  let repares = 0;
  const lignes = await db.teamMemberDemande.findMany({
    where: {
      regime: REGIME_APPEL_V4,
      appelEtat: ETAT_APPEL_ECHUE,
      repriseMotif: MOTIF_APPEL_ECHU,
      siren: { not: null },
      repriseAt: { gte: new Date(maintenant.getTime() - FENETRE_REPARATION_MS), not: null },
    },
    select: { ...SELECTION, repriseAt: true },
    orderBy: { repriseAt: "desc" },
    take: LOT,
  });
  for (const pre of lignes) {
    try {
      const fait = await avecRelanceSerialisation(() =>
        db.$transaction(async (tx) => {
          await verrouillerDemande(tx, { siren: pre.siren, demandeId: pre.id, avecDemande: true });
          const controleAt = await dep.heure();
          const l = await tx.teamMemberDemande.findUnique({
            where: { id: pre.id },
            select: { ...SELECTION, repriseAt: true, appelEtat: true, repriseMotif: true },
          });
          if (!l || !l.siren || l.siren !== pre.siren || !l.repriseAt) return false;
          if (l.appelEtat !== ETAT_APPEL_ECHUE || l.repriseMotif !== MOTIF_APPEL_ECHU) return false;
          const limite = l.repriseAt;
          const prise = await tx.priseEnChargeSociete.findFirst({
            where: {
              siren: l.siren,
              parId: PRISE_EN_CHARGE_APPEL_PAR,
              enregistreeAt: limite,
              ...(l.siret ? { siret: l.siret } : { siret: null }),
            },
            select: { id: true },
          });
          if (prise) return false;
          const refus = await tx.teamMemberEvent.findFirst({
            where: {
              action: ACTION_PRISE_EN_CHARGE_REFUSEE,
              details: { path: ["demandeId"], equals: l.id },
            },
            select: { id: true },
          });
          if (refus) return false;
          await prendreEnChargeEchue(tx, dep, { ...l, siren: l.siren }, limite, controleAt);
          return true;
        }, OPTIONS_SERIALIZABLE),
      );
      if (fait) repares += 1;
    } catch (e) {
      if (codeAbsent(e)) throw e;
      console.error(`[demandes-appel] réparation non écrite (${nomErreur(e)})`);
    }
  }
  return { repares };
}
