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
 * Une ligne `appel_v4` SANS promesse client (`promesse_client_at` vide : un doublon, jamais offert au client) n'est PAS
 * une offre échue : à son heure limite elle est rendue à l'équipe avec le motif dédié `appel_sans_offre`, SANS prise en
 * charge de la Société, sans trace de refus et sans changer `appel_etat` (aucune place d'index n'est tenue).
 *
 * Ni e-mail ni alerte : `appel_echu` et `appel_sans_offre` n'entrent pas dans les motifs d'alerte. Une seule trace, après
 * la transaction. Les lignes `garde_v3` et sans régime ne sont jamais lues. Atteint par le WORKER : aucun `server-only`,
 * aucun gros import.
 *
 * DÉCISIONS (écrites pour qu'on ne les relise pas comme des oublis) :
 *  - HORS INTERRUPTEUR, volontairement : l'échéance, la réparation et la prise en charge ne dépendent d'aucun interrupteur
 *    (contrairement à `equipe.garde_demandes`). Une demande déjà promise au client doit toujours revenir à l'équipe,
 *    même si les gestes sont éteints ensuite. Aujourd'hui sans effet : aucune ligne `appel_v4` n'existe tant que les gestes
 *    ne sont pas branchés. Verrouillé par le test « hors interrupteur » de la spec Postgres.
 *  - Une demande déjà rappelée par Axion-IA.com (`rappel_axion_at`) est quand même reprise à l'échéance et reçoit sa prise
 *    en charge : c'est la Société qui a le client. Voulu ; la condition n'exige donc pas `rappelAxionAt: null`.
 *  - Une ligne `appel_v4` sans état ni heure limite (orpheline) est reprise 10 minutes après sa création, datée de sa
 *    création, motif `appel_sans_offre`, sans prise en charge : elle n'a jamais reçu d'offre datée. Un seul passage la
 *    prend (écriture conditionnelle sur `repriseAt: null`), jamais deux.
 *  - Aucun code ne supprime une prise en charge de la Société (relevé : aucune suppression dans `src`) ; la réparation ne
 *    peut donc pas recréer ce qu'une main a retiré. Si une suppression est un jour ajoutée, elle devra laisser une trace
 *    `demande.prise_en_charge_refusee` pour la demande, sans quoi la réparation la recréera dans les 60 jours.
 *  - La trace `demande.reprise` écrite après la transaction peut manquer (échec avalé) ; la réparation ne la recrée pas :
 *    elle ne répare que la prise en charge. Acceptable, la reprise elle-même est en base.
 *  - Les erreurs ne sortent qu'en NOM (`nomErreurNeutre`) ; `echecs` les rend au worker, qui les signale à Sentry.
 */
import { nomErreurNeutre } from "@/features/apporteurs-reseau/nom-erreur-neutre";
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

import { apresReprise as apresRepriseAppel } from "./messages-gestes-appel";

export const MOTIF_APPEL_ECHU = "appel_echu";
/** Colonne `reprise_motif` : VARCHAR(20). */
export const MOTIF_APPEL_SANS_OFFRE = "appel_sans_offre";
export const ETAT_APPEL_ECHUE = "echue";
export const PRISE_EN_CHARGE_APPEL_PAR = "systeme";
export const PRISE_EN_CHARGE_APPEL_MOTIF = "appel échu";
export const ACTION_REPRISE = "demande.reprise";
export const ACTION_PRISE_EN_CHARGE_REFUSEE = "demande.prise_en_charge_refusee";

const LOT = 200;
/** Une ligne `appel_v4` sans état ni heure limite est une orpheline : reprise après ce délai (même durée que la garde). */
const DELAI_ORPHELINE_MS = 10 * 60_000;
const JOUR_MS = 86_400_000;
/** Au-delà de 60 jours, une prise en charge datée de la limite serait déjà terminée : plus rien à réparer. */
const FENETRE_REPARATION_MS = 60 * JOUR_MS;

type Tx = Pick<typeof prisma, "teamMemberDemande" | "teamMemberEvent"> & {
  $executeRaw: (q: TemplateStringsArray, ...v: unknown[]) => Promise<number>;
  priseEnChargeSociete: Pick<typeof prisma.priseEnChargeSociete, "findFirst">;
};
type Db = Pick<typeof prisma, "teamMemberDemande"> & {
  $queryRaw: <T = unknown>(q: TemplateStringsArray, ...v: unknown[]) => Promise<T>;
  $transaction: <T>(
    fn: (tx: Tx) => Promise<T>,
    options?: { isolationLevel?: "Serializable" },
  ) => Promise<T>;
};

export interface DependancesEcheance {
  /** L'heure RELUE dans la transaction (injectable : les tests la placent à la milliseconde). */
  heure: () => Date | Promise<Date>;
  priseEnCharge: typeof prendreEnChargeDansTx;
  /** Après la transaction d'une reprise « appel échu » : e-mail « délai fini » à l'apporteur. Absent : rien. */
  apresReprise?: (demandeId: string) => Promise<void>;
}

export const DEPENDANCES_ECHEANCE: DependancesEcheance = {
  heure: () => new Date(),
  priseEnCharge: prendreEnChargeDansTx,
  apresReprise: apresRepriseAppel,
};

export interface ResultatEcheanceAppel {
  /** Offres et options échues reprises (prise en charge comprise). */
  reprises: number;
  /** Lignes sans promesse client rendues à l'équipe (motif `appel_sans_offre`), sans prise en charge. */
  sansOffre: number;
  /** Prises en charge réellement recréées par la réparation (un refus tracé ne compte pas). */
  repares: number;
  /** Noms d'erreurs seulement (jamais de message ni de pile), à signaler par l'appelant. */
  echecs: Error[];
}

function codeAbsent(e: unknown): boolean {
  const code = (e as { code?: unknown } | null)?.code;
  return code === "P2021" || code === "P2022";
}

/** Une erreur neutre : le nom de l'originale, rien d'autre (ni message, ni pile, ni identifiant). */
function neutre(e: unknown, etape: string): Error {
  const nom = nomErreurNeutre(e);
  const n = new Error(`[demandes-appel] ${etape} ${nom}`);
  n.name = nom;
  n.stack = `${nom}: [demandes-appel] ${etape}`;
  return n;
}

type LigneEcheance = {
  id: string;
  memberId: string;
  siren: string | null;
  siret: string | null;
  appelEtat: string | null;
  appelJusquAt: Date | null;
  gardeJusquAt: Date | null;
  promesseClientAt: Date | null;
  creeAt: Date;
};

const SELECTION = {
  id: true,
  memberId: true,
  siren: true,
  siret: true,
  appelEtat: true,
  appelJusquAt: true,
  gardeJusquAt: true,
  promesseClientAt: true,
  creeAt: true,
} as const;

/** Sans état d'appel ni heure limite : la ligne n'a jamais reçu d'offre datée. */
function estOrpheline(l: Pick<LigneEcheance, "appelEtat" | "gardeJusquAt">): boolean {
  return l.appelEtat === null && l.gardeJusquAt === null;
}

/**
 * L'heure limite de la ligne : `appel_jusqu_at` (option, essai) ou `garde_jusqu_at` (offre sans option) ; pour une
 * orpheline, sa création + 10 minutes ; `null` pour tout autre état (`echue`, état inconnu : jamais repris ici).
 */
function limiteDe(
  l: Pick<LigneEcheance, "appelEtat" | "appelJusquAt" | "gardeJusquAt" | "creeAt">,
) {
  if (l.appelEtat === "option" || l.appelEtat === "essai") return l.appelJusquAt;
  if (l.appelEtat === null) {
    return l.gardeJusquAt ?? new Date(l.creeAt.getTime() + DELAI_ORPHELINE_MS);
  }
  return null;
}

/** La condition d'écriture qui reprend la branche lue : même état, même heure limite. */
function brancheDe(l: LigneEcheance, limite: Date) {
  return l.appelEtat === null
    ? { appelEtat: null, gardeJusquAt: estOrpheline(l) ? null : limite }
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
): Promise<boolean> {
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
  return pec.ok;
}

async function echoir(
  db: Db,
  pre: LigneEcheance,
  dep: DependancesEcheance,
): Promise<"ecrite" | "sans_offre" | "rien"> {
  const fait = await avecRelanceSerialisation(() =>
    db.$transaction(async (tx) => {
      // 1. Le verrou, en PREMIÈRE requête. L'instantané Serializable se prend dès cette requête, AVANT l'attente : une
      //    transaction qui attend le verrou voit l'état d'avant et peut perdre en 40001. C'est la relance, puis
      //    l'écriture conditionnelle ci-dessous, qui rendent le résultat juste (le verrou ordonne, il n'évite pas le conflit).
      await verrouillerDemande(tx, { siren: pre.siren, demandeId: pre.id, avecDemande: true });
      // 2. L'heure, relue dedans : c'est elle qui décide, pas celle du début du passage.
      const maintenant = await dep.heure();
      const l = await tx.teamMemberDemande.findUnique({ where: { id: pre.id }, select: SELECTION });
      if (!l || l.siren !== pre.siren) return null;
      const limite = limiteDe(l);
      if (!limite || limite.getTime() > maintenant.getTime()) return null;
      // Sans promesse client (doublon jamais offert) ou orpheline (aucune heure limite) : pas une offre échue, rendue à
      // l'équipe sans prise en charge. L'orpheline est datée de sa création, comme celles de la garde.
      const orpheline = estOrpheline(l);
      const sansOffre = l.appelEtat === null && (l.promesseClientAt === null || orpheline);
      if (sansOffre) {
        const r = await tx.teamMemberDemande.updateMany({
          where: {
            id: l.id,
            regime: REGIME_APPEL_V4,
            repriseAt: null,
            rappelPersonneAt: null,
            appelContactId: null,
            siren: l.siren,
            promesseClientAt: l.promesseClientAt,
            ...brancheDe(l, limite),
          },
          data: {
            repriseAt: orpheline ? l.creeAt : limite,
            repriseMotif: MOTIF_APPEL_SANS_OFFRE,
            reprisePar: "systeme",
          },
        });
        return r.count === 1 ? { memberId: l.memberId, motif: MOTIF_APPEL_SANS_OFFRE } : null;
      }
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
      return { memberId: l.memberId, motif: MOTIF_APPEL_ECHU };
    }, OPTIONS_SERIALIZABLE),
  );
  if (!fait) return "rien";
  // Après la transaction : la trace. Elle manque sans défaire la reprise.
  await tracer(db as unknown as Tx, fait.memberId, ACTION_REPRISE, {
    demandeId: pre.id,
    motif: fait.motif,
  }).catch(() => undefined);
  if (fait.motif === MOTIF_APPEL_ECHU && dep.apresReprise) {
    // Jamais bloquant : le message part après la reprise, une erreur d'envoi ne la défait pas.
    await dep.apresReprise(pre.id).catch(() => undefined);
  }
  return fait.motif === MOTIF_APPEL_SANS_OFFRE ? "sans_offre" : "ecrite";
}

export async function passerEcheancesAppel(
  maintenant: Date,
  db: Db = prisma as unknown as Db,
  dep: DependancesEcheance = DEPENDANCES_ECHEANCE,
): Promise<ResultatEcheanceAppel> {
  const resultat: ResultatEcheanceAppel = { reprises: 0, sansOffre: 0, repares: 0, echecs: [] };
  try {
    const lignes = await db.teamMemberDemande.findMany({
      where: {
        regime: REGIME_APPEL_V4,
        repriseAt: null,
        rappelPersonneAt: null,
        appelContactId: null,
        OR: [
          { appelEtat: null, gardeJusquAt: { lte: maintenant } },
          {
            appelEtat: null,
            gardeJusquAt: null,
            creeAt: { lte: new Date(maintenant.getTime() - DELAI_ORPHELINE_MS) },
          },
          { appelEtat: { in: ["option", "essai"] }, appelJusquAt: { lte: maintenant } },
        ],
      },
      select: SELECTION,
      orderBy: { id: "asc" },
      take: LOT,
    });
    for (const l of lignes) {
      try {
        const r = await echoir(db, l, dep);
        if (r === "ecrite") resultat.reprises += 1;
        else if (r === "sans_offre") resultat.sansOffre += 1;
      } catch (e) {
        if (codeAbsent(e)) throw e;
        // Jamais bloquant : rien n'a été écrit pour cette ligne, le passage suivant la reprend.
        resultat.echecs.push(neutre(e, "échéance non écrite"));
        console.error(`[demandes-appel] échéance non écrite (${nomErreurNeutre(e)})`);
      }
    }
    const r = await reparerPrisesEnChargeAppel(maintenant, db, dep);
    resultat.repares = r.repares;
    resultat.echecs.push(...r.echecs);
  } catch (e) {
    // Worker en avance sur la migration : table ou colonne absente. Sortie sans bruit.
    if (!codeAbsent(e)) {
      resultat.echecs.push(neutre(e, "passage non terminé"));
      console.error(`[demandes-appel] passage non terminé (${nomErreurNeutre(e)})`);
    }
  }
  return resultat;
}

/**
 * Réparation : une demande échue (`echue`, motif `appel_echu`) avec SIREN, sans prise en charge de la Société datée de sa
 * reprise ni trace de refus, voit sa prise en charge recréée, DATÉE DE LA LIMITE ; l'occupation est contrôlée à l'heure
 * relue. Idempotente : le second passage trouve la prise en charge (ou le refus tracé).
 *
 * Le lot est PRÉ-FILTRÉ par une lecture SQL paramétrée (`NOT EXISTS` de la prise en charge et du refus tracé) : il ne
 * contient que du travail réel, donc à l'état stable aucune transaction n'est ouverte et les plus anciennes lignes ne
 * sont jamais affamées par les 200 plus récentes déjà réparées. Les deux contrôles sont REFAITS sous verrou : le
 * pré-filtre est un tri, pas une garantie.
 */
export async function reparerPrisesEnChargeAppel(
  maintenant: Date,
  db: Db = prisma as unknown as Db,
  dep: DependancesEcheance = DEPENDANCES_ECHEANCE,
): Promise<{ repares: number; echecs: Error[] }> {
  let repares = 0;
  const echecs: Error[] = [];
  const depuis = new Date(maintenant.getTime() - FENETRE_REPARATION_MS);
  const lignes = await db.$queryRaw<{ id: string; siren: string }[]>`
    SELECT d.id::text AS id, d.siren AS siren
    FROM team_member_demandes d
    WHERE d.regime = ${REGIME_APPEL_V4}
      AND d.appel_etat = ${ETAT_APPEL_ECHUE}
      AND d.reprise_motif = ${MOTIF_APPEL_ECHU}
      AND d.siren IS NOT NULL
      AND d.reprise_at IS NOT NULL
      AND d.reprise_at >= ${depuis}
      AND NOT EXISTS (
        SELECT 1 FROM prises_en_charge_societe p
        WHERE p.siren = d.siren
          AND p.par_id = ${PRISE_EN_CHARGE_APPEL_PAR}
          AND p.enregistree_at = d.reprise_at
          AND p.siret IS NOT DISTINCT FROM d.siret
      )
      AND NOT EXISTS (
        SELECT 1 FROM team_member_events ev
        WHERE ev.action = ${ACTION_PRISE_EN_CHARGE_REFUSEE}
          AND ev.details ->> 'demandeId' = d.id::text
      )
    ORDER BY d.reprise_at DESC
    LIMIT ${LOT}`;
  for (const pre of lignes) {
    try {
      const fait = await avecRelanceSerialisation(() =>
        db.$transaction(async (tx) => {
          await verrouillerDemande(tx, { siren: pre.siren, demandeId: pre.id, avecDemande: true });
          const controleAt = await dep.heure();
          const l = await tx.teamMemberDemande.findUnique({
            where: { id: pre.id },
            select: { ...SELECTION, repriseAt: true, repriseMotif: true },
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
          // Seule une prise en charge CRÉÉE compte « réparée » : un refus tracé n'est pas une réparation.
          return prendreEnChargeEchue(tx, dep, { ...l, siren: l.siren }, limite, controleAt);
        }, OPTIONS_SERIALIZABLE),
      );
      if (fait) repares += 1;
    } catch (e) {
      if (codeAbsent(e)) throw e;
      echecs.push(neutre(e, "réparation non écrite"));
      console.error(`[demandes-appel] réparation non écrite (${nomErreurNeutre(e)})`);
    }
  }
  return { repares, echecs };
}
