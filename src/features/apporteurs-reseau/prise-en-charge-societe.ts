/**
 * Prise en charge d'une entreprise par la Société ou ses préposés (contrat 2.8, art. 3.5).
 *
 * Mêmes bornes qu'un apporteur : 60 jours à compter de l'enregistrement (`finReservation`), puis
 * 6 mois si un rendez-vous PRIS pendant ces 60 jours a EU LIEU (à compter de ce rendez-vous).
 * La validation par une COMMANDE signée pendant les 60 jours n'est PAS encore codée (la colonne
 * `commandeAt` n'est écrite par rien) : à trancher avec Will avant de l'ajouter. La prolongation
 * de l'art. 3.4 ne s'applique qu'une fois, dans les mêmes conditions ; aucune reconduction. La Société et l'ensemble de ses préposés
 * comptent pour un seul occupant. La Société ne prend pas en charge une entreprise pendant le délai
 * de quinze jours ouvert à l'apporteur en attente au premier rang.
 *
 * Table `prises_en_charge_societe`, sans clé étrangère, tolérante à son absence EN LECTURE
 * (fenêtre app/worker). L'ÉCRITURE ne rattrape rien : une prise en charge non enregistrée ne passe
 * pas en silence. Tous les lecteurs de la table tolèrent son absence (P2021, `tableAbsente`).
 *
 * ⚠️ Atteint par le WORKER : aucun `server-only`.
 */

import { prisma } from "@/lib/prisma";

import { avecRelanceSerialisation, OPTIONS_SERIALIZABLE } from "./serialisation";
import { perimetreOccupe, perimetreOccupeParPresentation } from "./occupation";
import {
  finDeProtectionRendezVous,
  JOURS_SANS_DECLARATION_APRES_FIN,
  finReservation,
  rendezVousRecevable,
  type MotifRendezVousRefuse,
} from "./regle-attribution";
import { ajouterMois, finDuNiemeJourParis, motifDeProlongation, PROLONGATION_MOIS } from "./regles";
import { tableAbsente } from "./reservation-presentation";
import { signalerErreurReseau } from "./signaler";

/** La ligne `prises_en_charge_societe`, telle que ce module la lit (le délégué n'est pas dans la copie). */
export interface LignePriseEnCharge {
  id: string;
  siren: string;
  siret: string | null;
  enregistreeAt: Date;
  reserveeJusquAt: Date;
  /** Rendez-vous PRIS pendant la réservation (il peut encore valider), avant d'être tenu. */
  rendezVousPrisAt: Date | null;
  rendezVousAt: Date | null;
  commandeAt: Date | null;
  protegeeJusquAt: Date | null;
  prolongeeAt: Date | null;
  echueAt: Date | null;
  /** Protection arrivée à son terme sans prolongation : marquée terminée, jamais réévaluée. */
  termineeAt: Date | null;
  parId: string;
  motif: string | null;
  creeAt: Date;
}

/** Les champs posés à l'enregistrement ; `id` et `creeAt` sont laissés à la base. */
type DonneesPriseEnCharge = {
  siren: string;
  siret: string | null;
  enregistreeAt: Date;
  reserveeJusquAt: Date;
  parId: string;
  motif: string | null;
};

/** Le délégué `priseEnChargeSociete` (absent de la copie ; la CI le connaît). */
type DbPriseEnCharge = {
  priseEnChargeSociete: {
    create: (a: { data: DonneesPriseEnCharge }) => Promise<{ id: string }>;
    findUnique: (a: { where: { id: string } }) => Promise<LignePriseEnCharge | null>;
    findMany: (a: {
      where: Record<string, unknown>;
      select?: Record<string, unknown>;
      take?: number;
    }) => Promise<Array<Record<string, unknown>>>;
    updateMany: (a: {
      where: Record<string, unknown>;
      data: Record<string, unknown>;
    }) => Promise<{ count: number }>;
  };
};

/** Le client d'une transaction : les délégués utiles, et `$executeRaw` pour le verrou. */
export type TxPriseEnCharge = Pick<
  typeof prisma,
  "presentationEntreprise" | "declarationEnAttente" | "teamMemberDemande"
> &
  DbPriseEnCharge & {
    $executeRaw: (chaines: TemplateStringsArray, ...valeurs: unknown[]) => Promise<number>;
  };

/** Le `db` de `prendreEnCharge` : une base qui ouvre des transactions interactives. */
type DbComplet = {
  $transaction: <T>(
    fn: (tx: TxPriseEnCharge) => Promise<T>,
    options?: { isolationLevel?: "Serializable" },
  ) => Promise<T>;
};

export type MotifPriseEnChargeRefusee = "occupee" | "fenetre_premier_rang";

export type ResultatPriseEnCharge =
  { ok: true; id: string } | { ok: false; motif: MotifPriseEnChargeRefusee };

/**
 * La Société prend en charge une entreprise (art. 3.5) : 60 jours à compter de `maintenant`
 * (le jour de l'enregistrement étant le jour 1, comme à l'art. 3.2). Refus si le périmètre est déjà
 * occupé (`perimetreOccupe` : réservation, attribution ou prise en charge d'un autre, repos compris),
 * ou si une déclaration en attente au premier rang dispose encore de ses quinze jours.
 */
export async function prendreEnCharge(
  siren: string,
  siret: string | null,
  parId: string,
  motif: string | null,
  maintenant: Date,
  db: DbComplet = prisma as unknown as DbComplet,
): Promise<ResultatPriseEnCharge> {
  // Verrou advisory par SIREN : il SÉRIALISE les écrivains (deux prises en charge du même SIREN, ou une
  // prise en charge et une saisie d'apporteur, passent l'une après l'autre). Il ne suffit pas : une
  // transaction Serializable fige son instantané à sa première requête, donc avant l'attente du
  // verrou. La détection du conflit lecture/écriture vient de Serializable, des DEUX côtés (ici et
  // à la saisie) ; le perdant reçoit P2034 et est rejoué (relance bornée).
  return avecRelanceSerialisation(() =>
    db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`apporteurs-siren:${siren}`}))`;
      return prendreEnChargeDansTx(tx, siren, siret, parId, motif, maintenant);
    }, OPTIONS_SERIALIZABLE),
  );
}

/**
 * Le corps de `prendreEnCharge`, dans la transaction de l'APPELANT : même refus, même écriture, mais ni
 * transaction, ni verrou, ni relance (l'appelant les tient, et peut ainsi lier cette écriture aux siennes :
 * une panne au milieu n'écrit rien). Le verrou du SIREN doit être pris AVANT, en première requête.
 *
 * La réserve de 30 jours des vérifications (art. 3.5, `verifications-enregistrees.ts`) n'est PAS lue ici :
 * les prises en charge nées d'une demande d'appel (échéance, garde, reprise par l'équipe) passent par ce
 * code, et l'entreprise a alors appelé elle-même : la Société ne démarche pas, elle répond. Le geste
 * spontané de la console, lui, lit la réserve avant d'appeler `prendreEnCharge`.
 *
 * `options.saufDemandeId` : la demande en train d'être close ne compte pas comme occupant (son option
 * d'appel ne bloque pas sa propre prise en charge).
 *
 * Deux heures, jamais confondues : `maintenant` sert à TOUS les contrôles (occupation, délai du premier rang) ;
 * `options.enregistreeAt` (par défaut `maintenant`) est l'heure DÉCLARÉE, écrite telle quelle et seule à fixer la
 * fin de réservation (`finReservation`).
 */
export async function prendreEnChargeDansTx(
  tx: TxPriseEnCharge,
  siren: string,
  siret: string | null,
  parId: string,
  motif: string | null,
  maintenant: Date,
  options: { saufDemandeId?: string; enregistreeAt?: Date } = {},
): Promise<ResultatPriseEnCharge> {
  const enregistreeAt = options.enregistreeAt ?? maintenant;
  const perimetre = { siren, siret, entreprise: siret === null };
  if (
    await perimetreOccupe(tx, perimetre, maintenant, {
      ...(options.saufDemandeId ? { saufDemandeId: options.saufDemandeId } : {}),
    })
  )
    return { ok: false, motif: "occupee" };
  if (await premierRangInformeSurLePerimetre(tx, siren, siret, maintenant))
    return { ok: false, motif: "fenetre_premier_rang" };
  const l = await tx.priseEnChargeSociete.create({
    data: {
      siren,
      siret,
      enregistreeAt,
      reserveeJusquAt: finReservation(enregistreeAt),
      parId,
      motif,
    },
  });
  return { ok: true, id: l.id };
}

/**
 * Une ligne `informee` court-elle encore sur le périmètre ? C'est le délai de quinze jours du
 * premier rang (art. 3.5) : tant qu'il court, la Société ne prend pas l'entreprise en charge.
 * Même lecture du périmètre que `fenetreOuverteParUnAutre`, mais SANS exclure d'apporteur.
 */
async function premierRangInformeSurLePerimetre(
  db: Pick<typeof prisma, "declarationEnAttente">,
  siren: string,
  siret: string | null,
  maintenant: Date,
): Promise<boolean> {
  try {
    const ls = await db.declarationEnAttente.findMany({
      where: { siren, statut: "informee", fenetreFinAt: { gte: maintenant } },
      select: { siret: true },
      take: 20,
    });
    return ls.some((x) => siret === null || x.siret === null || x.siret === siret);
  } catch (err) {
    if (tableAbsente(err)) return false;
    throw err;
  }
}

export type MotifRendezVousPriseEnChargeRefuse =
  "introuvable" | "deja_protegee" | "echue" | "modifiee_entre_temps" | MotifRendezVousRefuse;

/**
 * Note qu'un rendez-vous a EU LIEU (`tenuAt`) après avoir été PRIS le `prisAt`. Il valide la prise
 * en charge dans les conditions de l'art. 3.2 (`rendezVousRecevable`) : pris pendant les 60 jours,
 * tenu après sa prise et au plus tard maintenant. La protection court alors six mois à compter de
 * la tenue (`finDeProtectionRendezVous`). Refus : ligne absente, déjà protégée, déjà échue, ou
 * rendez-vous irrecevable (pris avant l'enregistrement, après la réservation, pas encore tenu ou
 * tenu avant sa prise).
 */
export async function noterRendezVousPriseEnCharge(
  id: string,
  tenuAt: Date,
  prisAt: Date,
  maintenant: Date,
  db: DbPriseEnCharge = prisma as unknown as DbPriseEnCharge,
  /** Écriture conditionnée au rendez-vous pris lu (course tenu / annulé). */
  verrouPrisAt = false,
): Promise<{ ok: true } | { ok: false; motif: MotifRendezVousPriseEnChargeRefuse }> {
  const l = await db.priseEnChargeSociete.findUnique({ where: { id } });
  if (!l) return { ok: false, motif: "introuvable" };
  if (l.protegeeJusquAt) return { ok: false, motif: "deja_protegee" };
  if (l.echueAt) return { ok: false, motif: "echue" };
  const recevable = rendezVousRecevable({
    recueAt: l.enregistreeAt,
    reserveeJusquAt: l.reserveeJusquAt,
    prisAt,
    tenuAt,
    maintenant,
  });
  if (!recevable.ok) return recevable;
  const r = await db.priseEnChargeSociete.updateMany({
    where: {
      id,
      protegeeJusquAt: null,
      echueAt: null,
      ...(verrouPrisAt ? { rendezVousPrisAt: prisAt } : {}),
    },
    data: { rendezVousAt: tenuAt, protegeeJusquAt: finDeProtectionRendezVous(tenuAt) },
  });
  // Ligne modifiée entre la lecture et l'écriture (protégée ou échue ailleurs) : rien n'a été écrit.
  if (r.count !== 1) return { ok: false, motif: "modifiee_entre_temps" };
  return { ok: true };
}

export type MotifRendezVousPrisRefuse =
  | "introuvable"
  | "deja_protegee"
  | "echue"
  | "deja_tenu"
  | "pris_dans_le_futur"
  | "reservation_terminee"
  | "modifiee_entre_temps"
  | "pas_de_rendez_vous_pris"
  | MotifRendezVousRefuse;

/**
 * Note qu'un rendez-vous vient d'être PRIS (`prisAt`) : il doit l'être pendant les 60 jours
 * (bornes incluses). Il suspend l'échéance de la ligne jusqu'à sa tenue (`rendezVousPrisAt`).
 * Refus : ligne absente, déjà protégée, déjà échue, rendez-vous déjà tenu, ou pris hors des 60 jours.
 */
export async function noterRendezVousPrisPriseEnCharge(
  id: string,
  prisAt: Date,
  maintenant: Date,
  db: DbPriseEnCharge = prisma as unknown as DbPriseEnCharge,
): Promise<{ ok: true } | { ok: false; motif: MotifRendezVousPrisRefuse }> {
  const l = await db.priseEnChargeSociete.findUnique({ where: { id } });
  if (!l) return { ok: false, motif: "introuvable" };
  if (l.protegeeJusquAt) return { ok: false, motif: "deja_protegee" };
  if (l.echueAt) return { ok: false, motif: "echue" };
  if (l.rendezVousAt) return { ok: false, motif: "deja_tenu" };
  // Hors des 60 jours : plus de relance (annulation puis nouvelle prise) pour garder l'entreprise.
  if (l.reserveeJusquAt.getTime() < maintenant.getTime())
    return { ok: false, motif: "reservation_terminee" };
  if (!(prisAt.getTime() <= maintenant.getTime()))
    return { ok: false, motif: "pris_dans_le_futur" };
  // La saisie se compare à la MINUTE : le champ de la console n'a pas de secondes.
  if (!(prisAt.getTime() >= Math.floor(l.enregistreeAt.getTime() / 60_000) * 60_000))
    return { ok: false, motif: "pris_avant_saisie" };
  if (!(prisAt.getTime() <= l.reserveeJusquAt.getTime()))
    return { ok: false, motif: "pris_apres_reservation" };
  // Pris dans la minute de saisie mais avant la seconde exacte : on stocke la saisie, jamais avant
  // elle, sinon `rendezVousRecevable` refuserait ensuite « pris_avant_saisie » à chaque tenue.
  const priseRetenue = new Date(Math.max(prisAt.getTime(), l.enregistreeAt.getTime()));
  const r = await db.priseEnChargeSociete.updateMany({
    where: { id, protegeeJusquAt: null, echueAt: null, rendezVousAt: null },
    data: { rendezVousPrisAt: priseRetenue },
  });
  if (r.count !== 1) return { ok: false, motif: "modifiee_entre_temps" };
  return { ok: true };
}

/**
 * Le rendez-vous pris a été ANNULÉ ou n'a pas eu lieu : la ligne redevient une réservation ordinaire
 * (`rendezVousPrisAt` remis à null). Sans cela, un rendez-vous pris puis annulé par l'entreprise
 * garderait la Société sur le SIREN sans fin. Au passage quotidien suivant, la ligne dont les
 * 60 jours sont écoulés devient échue (30 jours de repos). Refus : ligne absente, déjà protégée,
 * échue, ou sans rendez-vous pris.
 */
export async function noterRendezVousAnnulePriseEnCharge(
  id: string,
  db: DbPriseEnCharge = prisma as unknown as DbPriseEnCharge,
): Promise<{ ok: true } | { ok: false; motif: MotifRendezVousPrisRefuse }> {
  const l = await db.priseEnChargeSociete.findUnique({ where: { id } });
  if (!l) return { ok: false, motif: "introuvable" };
  if (l.protegeeJusquAt) return { ok: false, motif: "deja_protegee" };
  if (l.echueAt) return { ok: false, motif: "echue" };
  if (!l.rendezVousPrisAt) return { ok: false, motif: "pas_de_rendez_vous_pris" };
  const r = await db.priseEnChargeSociete.updateMany({
    where: { id, protegeeJusquAt: null, echueAt: null, rendezVousPrisAt: { not: null } },
    data: { rendezVousPrisAt: null },
  });
  if (r.count !== 1) return { ok: false, motif: "modifiee_entre_temps" };
  return { ok: true };
}

/**
 * Note qu'un rendez-vous PRIS plus tôt (`rendezVousPrisAt`) a EU LIEU (`tenuAt`) : valide la prise
 * en charge via `noterRendezVousPriseEnCharge`. Sans rendez-vous pris : refus `pas_de_rendez_vous_pris`.
 */
export async function noterRendezVousTenuPriseEnCharge(
  id: string,
  tenuAt: Date,
  maintenant: Date,
  db: DbPriseEnCharge = prisma as unknown as DbPriseEnCharge,
): Promise<
  | { ok: true }
  | { ok: false; motif: MotifRendezVousPriseEnChargeRefuse | "pas_de_rendez_vous_pris" }
> {
  const l = await db.priseEnChargeSociete.findUnique({ where: { id } });
  if (!l) return { ok: false, motif: "introuvable" };
  if (!l.rendezVousPrisAt) return { ok: false, motif: "pas_de_rendez_vous_pris" };
  // « Même minute que la saisie » : le champ de la console n'a pas de secondes, donc un tenu saisi
  // dans la minute du rendez-vous pris peut tomber quelques secondes AVANT le `prisAt` stocké. On le
  // ramène alors au plus tard de (tenuAt, prisAt stocké). Une date d'une minute antérieure reste refusée.
  const minute = (d: Date) => Math.floor(d.getTime() / 60_000);
  const tenuRetenu =
    tenuAt.getTime() < l.rendezVousPrisAt.getTime() && minute(tenuAt) === minute(l.rendezVousPrisAt)
      ? l.rendezVousPrisAt
      : tenuAt;
  return noterRendezVousPriseEnCharge(id, tenuRetenu, l.rendezVousPrisAt, maintenant, db, true);
}

/** Les faits de la Société qui justifient une prolongation (art. 3.4), injectés par l'appelant. */
export type FaitsProlongation = {
  devisEnCours: boolean;
  dernierEchangeAt: Date | null;
  financementEnCours: boolean;
};

export interface BilanPrisesEnCharge {
  prisesEnChargeEchues?: number;
  prisesEnChargeProlongees?: number;
  prisesEnChargeTerminees?: number;
  erreurs: number;
}

/**
 * L'étape quotidienne « prises-en-charge », AVANT « file-attente » :
 *   1. une prise en charge non validée dont le terme (`reserveeJusquAt`) est passé devient `echueAt`
 *      (le jour du passage) : `perimetreOccupe` en tire les 30 jours de repos, comme pour un apporteur ;
 *   2. une prise en charge protégée arrivée à son terme est prolongée UNE SEULE FOIS de trois mois si
 *      un fait de la Société le justifie (`motifDeProlongation`, art. 3.4) ; sinon elle est marquée
 *      `termineeAt` (le jour du passage), et n'est JAMAIS réévaluée ensuite.
 *
 * `lireFaits` est injecté par `passage-quotidien.ts` (qui possède `faitsDeLaSociete`) : sans lui,
 * aucune prolongation n'est lue. Une ligne en échec ne bloque pas les suivantes. Table absente :
 * ne fait rien.
 */
export async function passerPrisesEnCharge(
  maintenant: Date,
  bilan: BilanPrisesEnCharge,
  db: DbPriseEnCharge = prisma as unknown as DbPriseEnCharge,
  lireFaits?: (siren: string, terme: Date) => Promise<FaitsProlongation>,
): Promise<void> {
  // Délégué absent de la copie (la migration n'y est pas) : l'étape ne fait rien.
  const delegate = (db as { priseEnChargeSociete?: DbPriseEnCharge["priseEnChargeSociete"] })
    .priseEnChargeSociete;
  if (!delegate) return;

  let lignes: Array<Record<string, unknown>>;
  try {
    lignes = await delegate.findMany({
      where: { echueAt: null, reserveeJusquAt: { lt: maintenant }, protegeeJusquAt: null },
      select: {
        id: true,
        enregistreeAt: true,
        reserveeJusquAt: true,
        rendezVousPrisAt: true,
        rendezVousAt: true,
      },
      take: 2000,
    });
  } catch (err) {
    if (tableAbsente(err)) return;
    throw err;
  }
  for (const l of lignes) {
    // Comme `reservationOccupe` : un rendez-vous PRIS pendant les 60 jours (bornes incluses) et pas
    // encore tenu peut encore valider la prise en charge : la ligne n'est pas déclarée échue.
    const pris = l.rendezVousPrisAt as Date | null | undefined;
    if (pris && !l.rendezVousAt) {
      const enreg = (l.enregistreeAt as Date).getTime();
      const fin = (l.reserveeJusquAt as Date).getTime();
      if (!(pris.getTime() < enreg) && !(pris.getTime() > fin)) continue;
    }
    try {
      const r = await delegate.updateMany({
        where: { id: l.id as string, echueAt: null, protegeeJusquAt: null },
        data: { echueAt: maintenant },
      });
      if (r.count === 1) bilan.prisesEnChargeEchues = (bilan.prisesEnChargeEchues ?? 0) + 1;
    } catch (err) {
      bilan.erreurs += 1;
      signalerErreurReseau("prise en charge : échéance", err);
    }
  }

  if (!lireFaits) return;
  let aTerme: Array<Record<string, unknown>>;
  try {
    aTerme = await delegate.findMany({
      where: { protegeeJusquAt: { lt: maintenant }, termineeAt: null },
      select: {
        id: true,
        siren: true,
        siret: true,
        enregistreeAt: true,
        protegeeJusquAt: true,
        prolongeeAt: true,
      },
      take: 2000,
    });
  } catch (err) {
    if (tableAbsente(err)) return;
    throw err;
  }
  for (const l of aTerme) {
    try {
      const terme = l.protegeeJusquAt as Date;
      const deja = l.prolongeeAt !== null;
      const faits = deja
        ? { devisEnCours: false, dernierEchangeAt: null, financementEnCours: false }
        : await lireFaits(l.siren as string, terme);
      const siret = (l.siret as string | null | undefined) ?? null;
      const siren = l.siren as string;
      // Jamais de double occupation : si un apporteur retient désormais le périmètre, la protection
      // de la Société n'est pas prolongée (elle se termine). La lecture de l'occupation et l'écriture
      // se font sous le MÊME verrou advisory par SIREN que `prendreEnCharge` et la saisie, en
      // Serializable : une saisie concurrente ne peut plus s'intercaler entre les deux.
      const issue = await avecRelanceSerialisation(() =>
        (db as unknown as DbComplet).$transaction(async (tx) => {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`apporteurs-siren:${siren}`}))`;
          const prise = await perimetreOccupeParPresentation(
            tx as unknown as Parameters<typeof perimetreOccupeParPresentation>[0],
            { siren, siret, entreprise: siret === null },
            maintenant,
            // Art. 3.5 : une déclaration postérieure à la prise en charge ne peut pas la déloger.
            { recuesAvant: l.enregistreeAt as Date },
          );
          const motif = prise ? null : motifDeProlongation({ deja, ...faits, terme });
          if (motif) {
            const r = await tx.priseEnChargeSociete.updateMany({
              where: { id: l.id as string, protegeeJusquAt: terme, prolongeeAt: null },
              data: {
                protegeeJusquAt: ajouterMois(terme, PROLONGATION_MOIS),
                prolongeeAt: maintenant,
              },
            });
            return r.count === 1 ? ("prolongee" as const) : ("rien" as const);
          }
          // Aucune prolongation (fait absent, ou déjà prolongée une fois) : la protection est
          // terminée. On la marque pour ne JAMAIS la réévaluer — un fait qui survient plus tard ne
          // doit pas la prolonger en retard (art. 3.4 : la prolongation se décide au terme, une fois).
          const r = await tx.priseEnChargeSociete.updateMany({
            where: { id: l.id as string, protegeeJusquAt: terme, termineeAt: null },
            data: { termineeAt: maintenant },
          });
          return r.count === 1 ? ("terminee" as const) : ("rien" as const);
        }, OPTIONS_SERIALIZABLE),
      );
      if (issue === "prolongee")
        bilan.prisesEnChargeProlongees = (bilan.prisesEnChargeProlongees ?? 0) + 1;
      else if (issue === "terminee")
        bilan.prisesEnChargeTerminees = (bilan.prisesEnChargeTerminees ?? 0) + 1;
    } catch (err) {
      bilan.erreurs += 1;
      signalerErreurReseau("prise en charge : prolongation", err);
    }
  }
}

/** Une prise en charge listée en console ; `reposJusquAt` : fin du repos si elle est échue. */
export type LignePriseEnChargeConsole = LignePriseEnCharge & { reposJusquAt: Date | null };

/**
 * Les prises en charge EN COURS, pour la console : ni échues, ni protection passée ; plus les
 * échues encore dans leurs 30 jours de repos (`reposJusquAt`), qui occupent encore l'entreprise.
 */
export async function lirePrisesEnChargeEnCours(
  maintenant: Date,
  db: DbPriseEnCharge = prisma as unknown as DbPriseEnCharge,
): Promise<LignePriseEnChargeConsole[]> {
  const delegate = (db as { priseEnChargeSociete?: DbPriseEnCharge["priseEnChargeSociete"] })
    .priseEnChargeSociete;
  if (!delegate) return [];
  // Une échue de plus de 32 jours est hors repos quelle que soit la saison : on ne la lit pas.
  const plancherEchue = new Date(
    maintenant.getTime() - (JOURS_SANS_DECLARATION_APRES_FIN + 2) * 86_400_000,
  );
  try {
    const ls = (await delegate.findMany({
      where: {
        OR: [
          {
            echueAt: null,
            OR: [{ protegeeJusquAt: null }, { protegeeJusquAt: { gte: maintenant } }],
          },
          { echueAt: { gte: plancherEchue } },
        ],
      },
      take: 500,
    })) as unknown as LignePriseEnCharge[];
    const rendu: LignePriseEnChargeConsole[] = [];
    for (const l of ls) {
      if (!l.echueAt) {
        rendu.push({ ...l, reposJusquAt: null });
        continue;
      }
      const fin = finDuNiemeJourParis(l.echueAt, JOURS_SANS_DECLARATION_APRES_FIN);
      if (fin.getTime() > maintenant.getTime()) rendu.push({ ...l, reposJusquAt: fin });
    }
    return rendu;
  } catch (err) {
    if (tableAbsente(err)) return [];
    throw err;
  }
}
