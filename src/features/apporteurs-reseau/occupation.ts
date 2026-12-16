/**
 * Réseau d'apporteurs — qui OCCUPE un périmètre d'entreprise ? (contrat 2.6 / 2.8, art. 3.2 et 3.5)
 *
 * Extrait de `refusBienRecu` (PR F), sans changer son comportement : les présentations du SIREN,
 * les établissements, `memePerimetre`, `presentationOccupe`, les réservations. La file d'attente
 * (`file-attente.ts`) s'en sert pour savoir si une entreprise est libre. G y ajoutera la prise en
 * charge Société.
 *
 * Atteint par le WORKER : aucun `server-only`.
 */

import { prisma } from "@/lib/prisma";
import type { Prisma } from "../../../prisma/generated/client";
import type { StatutPresentation } from "../../../prisma/generated/client";

import {
  lireEtablissements,
  memePerimetre,
  type Etablissement,
} from "./etablissement-presentation";
import {
  NOTE_ORIGINE_DEMANDE_PAGE,
  finPriorite,
  premierGesteGardeAt,
} from "./affectation-demande-regles";
import {
  presentationOccupe,
  reservationOccupe,
  versReservationProvisoire,
} from "./regle-attribution";
import { lireReservations, tableAbsente, type Reservation } from "./reservation-presentation";

type Db = Pick<typeof prisma, "presentationEntreprise">;

export interface PresentationAutre {
  id: string;
  apporteurId: string;
  statut: StatutPresentation;
  contactEnvoyeAt: Date | null;
  recueAt: Date;
  protegeeJusquAt: Date | null;
  /** Demande de page dont la priorité est dépassée sans geste : n'occupe plus (voir `presentationOccupe`). */
  prioriteDepasseeSansGeste?: boolean;
}

const CHAMPS = {
  id: true,
  apporteurId: true,
  statut: true,
  contactEnvoyeAt: true,
  recueAt: true,
  protegeeJusquAt: true,
  note: true,
} as const;

/**
 * Parmi les réservations nées d'une demande de page, celles dont la priorité de 4 heures ouvrées est dépassée sans
 * premier geste. Lecture seule, jamais d'exception : en cas de doute, aucune n'est écartée (l'entreprise reste occupée).
 */
async function prioritesDepasseesSansGeste(
  db: Db,
  lignes: ReadonlyArray<{ id: string; statut: string; note: string | null }>,
  maintenant: Date,
): Promise<Set<string>> {
  const sortie = new Set<string>();
  const ids = lignes
    .filter((l) => l.statut === "reservee" && l.note === NOTE_ORIGINE_DEMANDE_PAGE)
    .map((l) => l.id);
  if (ids.length === 0) return sortie;
  try {
    const client = db as unknown as typeof prisma;
    const demandes = await client.teamMemberDemande.findMany({
      where: { presentationId: { in: ids } },
      select: { id: true, presentationId: true, creeAt: true },
    });
    if (demandes.length === 0) return sortie;
    const gestes = await client.teamMemberSuivi.findMany({
      where: { demandeId: { in: demandes.map((d) => d.id) } },
      select: { demandeId: true, geste: true, gesteAt: true },
    });
    for (const d of demandes) {
      if (!d.presentationId || maintenant.getTime() <= finPriorite(d.creeAt).getTime()) continue;
      const g = premierGesteGardeAt(
        gestes.flatMap((x) =>
          x.demandeId === d.id && (x.geste === "joint" || x.geste === "pas_joint")
            ? [{ geste: x.geste, gesteAt: x.gesteAt }]
            : [],
        ),
        d.creeAt,
      );
      if (!g || g.getTime() > finPriorite(d.creeAt).getTime()) sortie.add(d.presentationId);
    }
  } catch {
    return new Set();
  }
  return sortie;
}

/**
 * Les AUTRES présentations du SIREN qui visent le même périmètre que `moi`, et les réservations des
 * terminées (repos de 30 jours). Deux lectures : les ACTIVES (réservée, confirmée) ne sortent jamais de
 * la fenêtre à cause d'un SIREN qui accumule des présentations terminées ; les terminées,
 * bornées, ne servent qu'au repos : les plus récemment protégées d'abord.
 *
 * `moi.perimetre` absent : lu à partir de `moi.presentationId`.
 */
export async function lireAutresOccupants(
  db: Db,
  moi: {
    siren: string;
    presentationId?: string;
    saufApporteurId?: string;
    perimetre?: Etablissement;
    /** Seules comptent les déclarations REÇUES strictement avant cette date (art. 3.5, l. 213). */
    recuesAvant?: Date;
    /** Date de lecture (priorité des demandes de page) ; défaut : maintenant. */
    maintenant?: Date;
  },
): Promise<{ autres: PresentationAutre[]; reservations: Map<string, Reservation> }> {
  const commun = {
    siren: moi.siren,
    ...(moi.presentationId ? { id: { not: moi.presentationId } } : {}),
    ...(moi.saufApporteurId ? { apporteurId: { not: moi.saufApporteurId } } : {}),
    ...(moi.recuesAvant ? { recueAt: { lt: moi.recuesAvant } } : {}),
  };
  const [actives, terminees20] = await Promise.all([
    db.presentationEntreprise.findMany({
      where: { ...commun, statut: { in: ["reservee", "confirmee"] } },
      select: CHAMPS,
      orderBy: { recueAt: "asc" },
      take: 100,
    }),
    db.presentationEntreprise.findMany({
      where: { ...commun, statut: "terminee" },
      select: CHAMPS,
      orderBy: { protegeeJusquAt: { sort: "desc", nulls: "first" } },
      take: 20,
    }),
  ]);
  const tous = [...actives, ...terminees20];
  // Contrat 2.6 : seuls comptent ceux qui visent le même périmètre (même établissement, ou
  // toute l'entreprise) ; un autre établissement de la même entreprise ne bloque rien.
  const etabs = await lireEtablissements([
    ...(moi.presentationId ? [moi.presentationId] : []),
    ...tous.map((a) => a.id),
  ]);
  const perimetre = moi.perimetre ?? etabs.get(moi.presentationId ?? "")!;
  const memes = tous.filter((a) => memePerimetre(perimetre, etabs.get(a.id)!));
  const echues = await prioritesDepasseesSansGeste(db, memes, moi.maintenant ?? new Date());
  const autres: PresentationAutre[] = memes.map(({ note: _note, ...a }) =>
    echues.has(a.id) ? { ...a, prioriteDepasseeSansGeste: true } : a,
  );
  const terminees = autres.filter((a) => a.statut === "terminee");
  const reservations =
    terminees.length > 0
      ? await lireReservations(terminees.map((a) => a.id))
      : new Map<string, Reservation>();
  return { autres, reservations };
}

/**
 * Le périmètre est-il OCCUPÉ à cette date ? Oui si une présentation d'un autre apporteur (hors
 * `saufApporteurId`) le retient : réservée ou confirmée qui court, ou terminée dans ses 30 jours de
 * repos (`echueAt`). Une attribution échue (`protegeeJusquAt` passée) ou un repos fini libèrent.
 * Date illisible : occupé (jamais deux occupants).
 */
export async function perimetreOccupe(
  db: Db,
  perimetre: { siren: string; siret: string | null; entreprise: boolean },
  maintenant: Date,
  opts: { saufApporteurId?: string } = {},
): Promise<boolean> {
  if (await perimetreOccupeParPresentation(db, perimetre, maintenant, opts)) return true;
  // G (art. 3.5) : une prise en charge VIVANTE de la Société occupe aussi le périmètre, dans les
  // mêmes bornes qu'un apporteur (60 jours, rendez-vous pris ou tenu → 6 mois, 30 jours de repos).
  // Lue par le MÊME client que le reste (dans une transaction : `tx`, pas une seconde connexion).
  return priseEnChargeSocieteOccupe(perimetre, maintenant, db as unknown as DbSociete);
}

/** Le périmètre est-il retenu par une présentation d'un apporteur (sans la Société) ? */
export async function perimetreOccupeParPresentation(
  db: Db,
  perimetre: { siren: string; siret: string | null; entreprise: boolean },
  maintenant: Date,
  opts: { saufApporteurId?: string; recuesAvant?: Date } = {},
): Promise<boolean> {
  const etab: Etablissement = {
    siret: perimetre.entreprise ? null : perimetre.siret,
    entreprise: perimetre.entreprise,
    exclus: [],
  };
  const { autres, reservations } = await lireAutresOccupants(db, {
    siren: perimetre.siren,
    ...(opts.saufApporteurId ? { saufApporteurId: opts.saufApporteurId } : {}),
    ...(opts.recuesAvant ? { recuesAvant: opts.recuesAvant } : {}),
    maintenant,
    perimetre: etab,
  });
  const manquantes = autres.filter((a) => a.statut === "reservee" && !reservations.has(a.id));
  if (manquantes.length > 0) {
    for (const [k, v] of await lireReservations(manquantes.map((a) => a.id)))
      reservations.set(k, v);
  }
  return autres.some((a) =>
    presentationOccupe(a, maintenant, versReservationProvisoire(a.recueAt, reservations.get(a.id))),
  );
}

/** Un client (global ou transaction) qui peut porter la table des prises en charge Société. */
export type DbSociete = {
  priseEnChargeSociete?: {
    findMany: (a: {
      where: Prisma.PriseEnChargeSocieteWhereInput;
      orderBy?: Prisma.PriseEnChargeSocieteOrderByWithRelationInput[];
      select: Record<string, unknown>;
      take?: number;
    }) => Promise<PriseEnChargeVue[]>;
  };
};

/** Une prise en charge Société, telle que la lira `perimetreOccupe`. */
interface PriseEnChargeVue {
  siret: string | null;
  enregistreeAt: Date;
  reserveeJusquAt: Date;
  protegeeJusquAt: Date | null;
  echueAt: Date | null;
  /** Rendez-vous PRIS pendant la réservation, pas encore validé : il garde le droit vivant (art. 3.5). */
  rendezVousPrisAt: Date | null;
  /** Fin de la protection sans prolongation (art. 3.4) : la ligne n'occupe plus RIEN à partir de là. */
  termineeAt?: Date | null;
}

/**
 * Option de la fenêtre d'une demande venue d'une page (E9b) : une ligne enregistrée APRÈS cette date
 * est ignorée (ce que la Société fait après la transmission n'est pas opposable). Sans l'option :
 * comportement identique.
 */
export interface OptionsPrisesEnCharge {
  ignorerEnregistreesApres?: Date;
}

/**
 * Les prises en charge du SIREN. Table absente (P2021) ou délégué absent de la copie : aucune.
 * Toute autre erreur remonte.
 */
export async function lirePrisesEnChargeVivantes(
  siren: string,
  maintenant: Date,
  db?: DbSociete,
  options?: OptionsPrisesEnCharge,
): Promise<PriseEnChargeVue[]> {
  // Le client de l'appelant (transaction) s'il porte la table, sinon le client global.
  const delegate =
    db?.priseEnChargeSociete ?? (prisma as unknown as DbSociete).priseEnChargeSociete;
  if (!delegate) return [];
  try {
    const lignes = await delegate.findMany({
      // Filtre en base : une ligne terminée, ou échue depuis plus de 32 jours (30 jours de repos
      // + marge), n'occupe plus rien ; sans ce filtre, `take` pouvait écarter une ligne vivante.
      // « À la date » : la ligne terminée APRÈS `maintenant` était vivante à cette date (une déclaration
      // reçue pendant la prise en charge reste postérieure à elle, même si le passage du soir l'a
      // terminée depuis). `priseEnChargeOccupe` écarte celles terminées à `maintenant` ou avant.
      where: {
        siren,
        AND: [
          { OR: [{ termineeAt: null }, { termineeAt: { gt: maintenant } }] },
          {
            OR: [
              { echueAt: null },
              { echueAt: { gt: new Date(maintenant.getTime() - 32 * 86_400_000) } },
            ],
          },
        ],
      },
      orderBy: [{ enregistreeAt: "asc" }, { id: "asc" }],
      select: {
        siret: true,
        enregistreeAt: true,
        reserveeJusquAt: true,
        protegeeJusquAt: true,
        echueAt: true,
        rendezVousPrisAt: true,
        termineeAt: true,
      },
      take: 100,
    });
    const borne = options?.ignorerEnregistreesApres;
    if (!borne) return lignes;
    return lignes.filter((l) => !(l.enregistreeAt.getTime() > borne.getTime()));
  } catch (err) {
    if (tableAbsente(err)) return [];
    throw err;
  }
}

/**
 * La prise en charge retient-elle le périmètre à cette date ? Même périmètre que `memePerimetre`
 * (toute l'entreprise, ou le même SIRET). Protégée : jusqu'à `protegeeJusquAt`. Sinon : la règle
 * `reservationOccupe` (60 jours, puis 30 jours de repos à compter de `echueAt`).
 */
function priseEnChargeOccupe(
  perimetre: { siren: string; siret: string | null; entreprise: boolean },
  l: PriseEnChargeVue,
  maintenant: Date,
): boolean {
  // Une prise en charge enregistrée APRÈS la date évaluée n'existait pas : elle ne retient rien
  // (la déclaration reçue avant elle est antérieure, art. 3.5).
  if (l.enregistreeAt.getTime() > maintenant.getTime()) return false;
  // Terminée à la date évaluée ou avant : elle ne retient plus rien (même borne que `enregistreeAt`,
  // lue à la même date — un seul état « à la date », jamais l'état du jour).
  if (l.termineeAt && l.termineeAt.getTime() <= maintenant.getTime()) return false;
  const meme =
    perimetre.entreprise ||
    perimetre.siret === null ||
    l.siret === null ||
    l.siret === perimetre.siret;
  if (!meme) return false;
  if (l.protegeeJusquAt) return l.protegeeJusquAt.getTime() >= maintenant.getTime();
  return reservationOccupe(
    {
      recueAt: l.enregistreeAt,
      reserveeJusquAt: l.reserveeJusquAt,
      // Un rendez-vous PRIS pendant les 60 jours mais tenu après compte : il peut encore valider
      // la prise en charge, donc un apporteur ne doit pas pouvoir saisir l'entreprise entre-temps.
      rendezVousEnAttentePrisAt: l.rendezVousPrisAt,
      echueAt: l.echueAt,
    },
    maintenant,
  );
}

/**
 * Le périmètre est-il occupé par une PRISE EN CHARGE VIVANTE de la Société ? Même lecture que la
 * fin de `perimetreOccupe`, SANS les présentations d'apporteurs : la saisie d'un apporteur et la
 * réponse « Bien reçu » s'en servent pour ne jamais laisser la Société et un apporteur occuper le
 * même périmètre en même temps.
 */
export async function priseEnChargeSocieteOccupe(
  perimetre: { siren: string; siret: string | null; entreprise: boolean },
  maintenant: Date,
  db?: DbSociete,
  options?: OptionsPrisesEnCharge,
): Promise<boolean> {
  for (const l of await lirePrisesEnChargeVivantes(perimetre.siren, maintenant, db, options))
    if (priseEnChargeOccupe(perimetre, l, maintenant)) return true;
  return false;
}
