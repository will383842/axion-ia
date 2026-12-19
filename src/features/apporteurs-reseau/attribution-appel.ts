/**
 * Attribution depuis la console d'une demande `appel_v4` : les règles propres à ce régime.
 *
 * Appelé PAR `affecterDeForce`, dans sa transaction Serializable, sous ses verrous. Rien ici n'ouvre de
 * transaction, ne prend de verrou ni ne relance : toutes les lectures passent par le `tx` reçu.
 * Les demandes `garde_v3` (et sans régime) ne passent jamais par ce module.
 *
 * Deux temps, pour qu'un refus n'écrive rien :
 *   1. `controlerAppel` lit et décide (lecture seule) ;
 *   2. `ecrireAppel` écrit, une fois la présentation créée. Une écriture conditionnelle qui ne prend pas
 *      LÈVE `EcritureAppelPerdue` : la transaction entière est annulée (rien de demi-écrit).
 *
 * Règles :
 *   · option ou essai d'un AUTRE apporteur, encore à l'heure : refus `option_autre_en_cours` jusqu'à son heure
 *     limite, jamais confirmable ; après l'heure limite, l'attribution redevient possible ;
 *   · PROPOSITION faite à un AUTRE apporteur (offre pas encore prise, promesse client posée, heure limite à venir) :
 *     même refus `option_autre_en_cours`, jusqu'à son heure limite ; les priorités de 30 jours (repos) et de 15 jours
 *     (premier rang de file d'attente) d'un autre sont refusées par `affecterDeForce` avant ce contrôle ;
 *   · réservation d'un AUTRE (contact déjà noté) : refus `deja_suivie`, jamais confirmable ;
 *   · prise en charge par Axion-IA.com : terminée (`terminee_at`), sinon refus ;
 *   · option échue non balayée : fermée (`echue`, reprise `appel_echu`) avant d'attribuer ;
 *   · même apporteur que celui de la page : `attribuee` + présentation liée ; autre apporteur : `forcee`,
 *     reprise posée, motif `will`, présentation de la demande laissée vide.
 * Atteint côté serveur seulement ; aucune donnée de la personne ici.
 */

import type { prisma } from "@/lib/prisma";

import { memePerimetre, type Etablissement } from "./etablissement-presentation";
import { priseEnChargeOccupe } from "./occupation";
import { APPEL_ETATS_OCCUPANT, REGIME_APPEL_V4 } from "./option-appel";

export const ETAT_APPEL_ATTRIBUEE = "attribuee";
export const ETAT_APPEL_FORCEE = "forcee";
export const ETAT_APPEL_ECHUE = "echue";
export const ETAT_APPEL_CONTACT = "contact";
/** Colonne `reprise_motif` : l'attribution par la console. */
export const MOTIF_REPRISE_CONSOLE = "will";
export const MOTIF_REPRISE_ECHU = "appel_echu";

export const CODE_DEJA_SUIVIE = "deja_suivie";
export const CODE_OPTION_AUTRE_EN_COURS = "option_autre_en_cours";
export const CODE_CONFLIT = "conflit";

export const MESSAGE_DEJA_SUIVIE_APPEL =
  "Un autre collaborateur a déjà parlé à cette entreprise : l'attribution n'est pas possible.";
export const MESSAGE_PRISE_EN_CHARGE_NON_TERMINEE =
  "La prise en charge d'Axion-IA.com vient de changer : réessayez.";

export type CodeRefusAppel =
  typeof CODE_DEJA_SUIVIE | typeof CODE_OPTION_AUTRE_EN_COURS | typeof CODE_CONFLIT;

/** Le client d'une transaction : les délégués dont ce module a besoin. */
export type TxAppel = Pick<
  typeof prisma,
  "teamMemberDemande" | "apporteurReseau" | "priseEnChargeSociete"
>;

const SELECTION = {
  id: true,
  memberId: true,
  apporteurId: true,
  presentationId: true,
  regime: true,
  siren: true,
  siret: true,
  appelEtat: true,
  appelJusquAt: true,
  appelContactId: true,
  repriseAt: true,
  gardeJusquAt: true,
  promesseClientAt: true,
} as const;

export interface LigneAppel {
  id: string;
  memberId: string;
  apporteurId: string | null;
  presentationId: string | null;
  regime: string | null;
  siren: string | null;
  siret: string | null;
  appelEtat: string | null;
  appelJusquAt: Date | null;
  appelContactId: string | null;
  repriseAt: Date | null;
  /** Heure limite de la proposition (offre pas encore prise). Absente des fixtures d'avant : aucune proposition. */
  gardeJusquAt?: Date | null;
  /** Promesse faite au client : sans elle, la ligne n'a jamais été proposée (doublon). */
  promesseClientAt?: Date | null;
}

/** Une écriture conditionnelle n'a rien pris : la transaction doit être annulée. */
export class EcritureAppelPerdue extends Error {
  constructor() {
    super("attribution-appel : écriture conditionnelle perdue");
    this.name = "EcritureAppelPerdue";
  }
}

export type ControleAppel =
  | { ok: false; message: string; code: CodeRefusAppel }
  | {
      ok: true;
      /** La demande d'où part le geste ; sinon l'option ouverte du périmètre. `null` : régime non concerné. */
      reference: LigneAppel | null;
      /** Sans demande liée : l'option ouverte a été cherchée et trouvée. */
      optionTrouvee: boolean;
      options: LigneAppel[];
      prises: { id: string }[];
    };

const net = (v: string | null | undefined): string | null => {
  const t = typeof v === "string" ? v.trim() : "";
  return t === "" ? null : t;
};

/** « 18 h » ou « 18 h 30 » (heure de Paris). */
export function heureEnClair(d: Date): string {
  const o: Record<string, string> = {};
  for (const p of new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    hour: "numeric",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(d))
    o[p.type] = p.value;
  return `${Number(o["hour"])} h${o["minute"] === "00" ? "" : ` ${o["minute"]}`}`;
}

/** L'année de Paris, « 2026 ». */
function anneeDeParis(d: Date): string {
  return new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", year: "numeric" }).format(d);
}

/** « samedi 20 décembre à 8 h » (heure de Paris) ; l'année est dite si elle diffère de celle de `maintenant`. */
export function dateEtHeureEnClair(d: Date, maintenant: Date): string {
  const memeAnnee = anneeDeParis(d) === anneeDeParis(maintenant);
  const jour = new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    weekday: "long",
    day: "numeric",
    month: "long",
    ...(memeAnnee ? {} : { year: "numeric" as const }),
  }).format(d);
  return `${jour} à ${heureEnClair(d)}`;
}

/** Le refus pendant l'option d'un autre apporteur : sans le nommer, avec l'heure limite de cette option. */
export function messageOptionAutreEnCours(jusqua: Date, maintenant: Date): string {
  return `Un autre apporteur suit cette demande jusqu'au ${dateEtHeureEnClair(jusqua, maintenant)}.`;
}

/** Lecture d'orientation (hors transaction) : cette demande est-elle du régime `appel_v4` ? */
export function estAppelV4(regime: string | null | undefined): boolean {
  return regime === REGIME_APPEL_V4;
}

/** La demande, relue dans la transaction. */
export async function lireDemandeAppel(
  tx: Pick<TxAppel, "teamMemberDemande">,
  id: string,
): Promise<LigneAppel | null> {
  return tx.teamMemberDemande.findUnique({ where: { id }, select: SELECTION });
}

/** Les options ouvertes (`option`, `essai`, sans reprise) du périmètre, jugées par établissement. */
export async function lireOptionsOuvertes(
  tx: Pick<TxAppel, "teamMemberDemande">,
  siren: string,
  perimetres: Etablissement[],
): Promise<LigneAppel[]> {
  const lignes = await tx.teamMemberDemande.findMany({
    where: {
      regime: REGIME_APPEL_V4,
      appelEtat: { in: [...APPEL_ETATS_OCCUPANT] },
      repriseAt: null,
      siren,
    },
    select: SELECTION,
    orderBy: { id: "asc" },
    take: 100,
  });
  return lignes.filter((l) => dansUnPerimetre(perimetres, l));
}

/**
 * Les PROPOSITIONS ouvertes du périmètre : offre `appel_v4` pas encore prise (état vide), promesse client posée, heure
 * limite à venir, ni reprise ni contact. Jugées par établissement.
 */
async function lirePropositionsOuvertes(
  tx: Pick<TxAppel, "teamMemberDemande">,
  siren: string,
  perimetres: Etablissement[],
  maintenant: Date,
): Promise<LigneAppel[]> {
  const lignes = await tx.teamMemberDemande.findMany({
    where: {
      regime: REGIME_APPEL_V4,
      appelEtat: null,
      repriseAt: null,
      appelContactId: null,
      promesseClientAt: { not: null },
      gardeJusquAt: { gt: maintenant },
      siren,
    },
    select: SELECTION,
    orderBy: { id: "asc" },
    take: 100,
  });
  return lignes.filter((l) => dansUnPerimetre(perimetres, l));
}

/** Une proposition encore ouverte à `maintenant` (même définition que `lirePropositionsOuvertes`). */
function propositionOuverte(l: LigneAppel, maintenant: Date): boolean {
  return (
    l.regime === REGIME_APPEL_V4 &&
    l.appelEtat === null &&
    l.repriseAt === null &&
    l.appelContactId === null &&
    !!l.promesseClientAt &&
    !!l.gardeJusquAt &&
    l.gardeJusquAt.getTime() > maintenant.getTime()
  );
}

/** La ligne touche-t-elle l'un des périmètres ? */
function dansUnPerimetre(perimetres: Etablissement[], l: LigneAppel): boolean {
  return perimetres.some((p) =>
    memePerimetre(p, { siret: net(l.siret), entreprise: false, exclus: [] }),
  );
}

/** Les réservations (contact déjà noté, état `contact`) d'AUTRES apporteurs sur le périmètre. */
async function lireReservationsDAutres(
  tx: Pick<TxAppel, "teamMemberDemande">,
  siren: string,
  perimetres: Etablissement[],
  apporteurId: string,
): Promise<LigneAppel[]> {
  const lignes = await tx.teamMemberDemande.findMany({
    where: {
      regime: REGIME_APPEL_V4,
      repriseAt: null,
      siren,
      OR: [{ appelEtat: ETAT_APPEL_CONTACT }, { appelContactId: { not: null } }],
      // Un apporteur vide n'est jamais « le même » que l'attributaire.
      AND: [{ OR: [{ apporteurId: null }, { apporteurId: { not: apporteurId } }] }],
    },
    select: SELECTION,
    take: 100,
  });
  return lignes.filter((l) => dansUnPerimetre(perimetres, l));
}

/** Les prises en charge VIVANTES d'Axion-IA.com sur le périmètre (id pour les terminer). */
async function lirePrisesVivantes(
  tx: Pick<TxAppel, "priseEnChargeSociete">,
  siren: string,
  siret: string,
  maintenant: Date,
): Promise<{ id: string }[]> {
  const lignes = await tx.priseEnChargeSociete.findMany({
    where: {
      siren,
      termineeAt: null,
      OR: [
        { echueAt: null },
        { echueAt: { gt: new Date(maintenant.getTime() - 32 * 86_400_000) } },
      ],
    },
    select: {
      id: true,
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
  return lignes
    .filter((l) => priseEnChargeOccupe({ siren, siret, entreprise: false }, l, maintenant))
    .map((l) => ({ id: l.id }));
}

/**
 * Lecture seule. `demande` : la ligne d'où part le geste (déjà relue dans la transaction, régime `appel_v4`),
 * ou `null` : l'option ouverte du périmètre est alors cherchée. Rend `ok: true` avec `reference: null` quand
 * rien ne relève du régime `appel_v4` (le chemin historique continue, sans rien changer).
 */
export async function controlerAppel(
  tx: TxAppel,
  e: {
    demande: LigneAppel | null;
    siren: string;
    siret: string;
    apporteurId: string;
    maintenant: Date;
  },
): Promise<ControleAppel> {
  // Le périmètre est celui du SIRET saisi ET, s'il diffère, celui de la demande : la saisie d'un autre
  // établissement du même SIREN ne sort jamais la demande de référence du contrôle.
  const perimetres: Etablissement[] = [{ siret: e.siret, entreprise: false, exclus: [] }];
  const siretDemande = net(e.demande?.siret);
  if (siretDemande && siretDemande !== e.siret)
    perimetres.push({ siret: siretDemande, entreprise: false, exclus: [] });
  const options = await lireOptionsOuvertes(tx, e.siren, perimetres);
  // La demande de référence elle-même, quel que soit son SIRET (même SIREN, ou sans SIREN lisible).
  const sirenReference = e.demande
    ? net(e.demande.siren) || net(e.demande.siret)?.slice(0, 9)
    : null;
  const referenceDuMemeSiren = !!e.demande && (!sirenReference || sirenReference === e.siren);
  if (
    e.demande &&
    referenceDuMemeSiren &&
    e.demande.regime === REGIME_APPEL_V4 &&
    e.demande.repriseAt === null &&
    (APPEL_ETATS_OCCUPANT as readonly string[]).includes(e.demande.appelEtat ?? "") &&
    !options.some((o) => o.id === e.demande!.id)
  )
    options.push(e.demande);
  const reference = e.demande ?? options[0] ?? null;

  // Réservation d'un AUTRE : refus qui ne se confirme jamais.
  const reservations = await lireReservationsDAutres(tx, e.siren, perimetres, e.apporteurId);
  const ref = e.demande;
  if (
    ref &&
    referenceDuMemeSiren &&
    ref.regime === REGIME_APPEL_V4 &&
    ref.repriseAt === null &&
    (ref.appelEtat === ETAT_APPEL_CONTACT || ref.appelContactId !== null) &&
    ref.apporteurId !== e.apporteurId &&
    !reservations.some((r) => r.id === ref.id)
  )
    reservations.push(ref);
  // Proposition faite à un AUTRE apporteur (offre pas encore prise), encore à l'heure : REFUS jusqu'à son heure limite,
  // jamais confirmable, même texte que l'option. La demande de référence elle-même compte (même SIREN).
  const propositions = await lirePropositionsOuvertes(tx, e.siren, perimetres, e.maintenant);
  if (
    e.demande &&
    referenceDuMemeSiren &&
    propositionOuverte(e.demande, e.maintenant) &&
    !propositions.some((x) => x.id === e.demande!.id)
  )
    propositions.push(e.demande);
  const finPropositions = propositions
    .filter((x) => x.apporteurId !== e.apporteurId && x.gardeJusquAt)
    .map((x) => x.gardeJusquAt!.getTime());

  // Sans demande `appel_v4` liée, rien ne relève du régime : le chemin historique continue.
  if (
    !e.demande &&
    options.length === 0 &&
    reservations.length === 0 &&
    finPropositions.length === 0
  ) {
    return {
      ok: true,
      reference: null,
      optionTrouvee: false,
      options: [],
      prises: [],
    };
  }
  if (reservations.length > 0)
    return { ok: false, message: MESSAGE_DEJA_SUIVIE_APPEL, code: CODE_DEJA_SUIVIE };

  // Option ou essai d'un AUTRE apporteur, encore à l'heure : REFUS jusqu'à l'heure limite, jamais confirmable. Le
  // message donne la plus tardive des heures limites : avant elle, un nouvel essai serait encore refusé.
  const finEnCours = [
    ...options
      .filter((o) => o.apporteurId !== e.apporteurId && o.appelJusquAt !== null)
      .map((o) => o.appelJusquAt!.getTime()),
    ...finPropositions,
  ].filter((t) => t > e.maintenant.getTime());
  if (finEnCours.length > 0)
    return {
      ok: false,
      message: messageOptionAutreEnCours(new Date(Math.max(...finEnCours)), e.maintenant),
      code: CODE_OPTION_AUTRE_EN_COURS,
    };

  const prises = await lirePrisesVivantes(tx, e.siren, e.siret, e.maintenant);
  return {
    ok: true,
    reference,
    optionTrouvee: !e.demande,
    options,
    prises,
  };
}

async function conditionnelle(
  tx: Pick<TxAppel, "teamMemberDemande">,
  l: LigneAppel,
  data: Record<string, unknown>,
): Promise<void> {
  const r = await tx.teamMemberDemande.updateMany({
    where: {
      id: l.id,
      regime: REGIME_APPEL_V4,
      apporteurId: l.apporteurId,
      appelEtat: l.appelEtat,
      appelContactId: l.appelContactId,
      repriseAt: l.repriseAt,
    },
    data,
  });
  if (r.count !== 1) throw new EcritureAppelPerdue();
}

/**
 * Écrit l'attribution. Appelé APRÈS la création de la présentation `presentationId`, dans la même transaction.
 * Rend l'état final de la demande de référence.
 */
export async function ecrireAppel(
  tx: TxAppel,
  e: {
    controle: Extract<ControleAppel, { ok: true }>;
    apporteurId: string;
    presentationId: string;
    parId: string;
    maintenant: Date;
  },
): Promise<{
  demandeId: string;
  etat: typeof ETAT_APPEL_ATTRIBUEE | typeof ETAT_APPEL_FORCEE;
  /** L'état d'appel qu'avait la demande avant le geste (code seul, pour la trace). */
  etatAvant: string | null;
  /** Une reprise de l'échéance a été remise à vide (demande redevenue vivante, pour la trace). */
  repriseEffacee: boolean;
} | null> {
  const { reference, options, prises } = e.controle;
  if (!reference) return null;

  // 1. Axion-IA.com : ses prises en charge vivantes sont terminées (sinon, tout est annulé).
  for (const p of prises) {
    const r = await tx.priseEnChargeSociete.updateMany({
      where: { id: p.id, termineeAt: null },
      data: { termineeAt: e.maintenant },
    });
    if (r.count !== 1) throw new EcritureAppelPerdue();
  }

  // 2. Les options ouvertes du périmètre, hors la demande de référence.
  for (const o of options) {
    if (o.id === reference.id) continue;
    if (o.apporteurId === e.apporteurId) {
      await conditionnelle(tx, o, {
        appelEtat: ETAT_APPEL_ATTRIBUEE,
        ...(o.presentationId ? {} : { presentationId: e.presentationId }),
      });
    } else if (o.appelJusquAt && o.appelJusquAt.getTime() > e.maintenant.getTime()) {
      // Jamais atteint : `controlerAppel` refuse pendant l'option d'un autre. Par sûreté, tout est annulé.
      throw new EcritureAppelPerdue();
    } else {
      // Échue, jamais balayée : fermée comme le fait l'échéance, datée de son heure limite.
      await conditionnelle(tx, o, {
        appelEtat: ETAT_APPEL_ECHUE,
        repriseAt: o.appelJusquAt ?? e.maintenant,
        repriseMotif: MOTIF_REPRISE_ECHU,
        reprisePar: "systeme",
      });
    }
  }

  // 3. La demande de référence.
  const memeApporteur = reference.apporteurId === e.apporteurId;
  const estOption = (APPEL_ETATS_OCCUPANT as readonly string[]).includes(reference.appelEtat ?? "");
  let courante = reference;
  const echue =
    reference.appelJusquAt !== null && reference.appelJusquAt.getTime() <= e.maintenant.getTime();
  // Même apporteur : la demande redevient vivante, la fermeture n'a pas à être écrite pour être effacée aussitôt.
  if (!memeApporteur && estOption && reference.repriseAt === null && echue) {
    // Option échue non balayée : fermée d'abord (comme le fait l'échéance), puis attribuée.
    await conditionnelle(tx, reference, {
      appelEtat: ETAT_APPEL_ECHUE,
      repriseAt: reference.appelJusquAt,
      repriseMotif: MOTIF_REPRISE_ECHU,
      reprisePar: "systeme",
    });
    courante = { ...reference, appelEtat: ETAT_APPEL_ECHUE, repriseAt: reference.appelJusquAt };
  }

  if (memeApporteur) {
    // `attribuee` est une demande vivante : aucune reprise ne reste posée (les lecteurs, dont les réponses du
    // client, ignorent toute ligne reprise). L'historique est dans la trace de l'attribution.
    // Une reprise est effacée si elle était posée, ou si l'échéance allait la poser.
    const repriseEffacee = reference.repriseAt !== null || (estOption && echue);
    await conditionnelle(tx, courante, {
      appelEtat: ETAT_APPEL_ATTRIBUEE,
      repriseAt: null,
      repriseMotif: null,
      reprisePar: null,
      ...(reference.presentationId ? {} : { presentationId: e.presentationId }),
    });
    return {
      demandeId: reference.id,
      etat: ETAT_APPEL_ATTRIBUEE,
      etatAvant: reference.appelEtat,
      repriseEffacee,
    };
  }
  await conditionnelle(tx, courante, {
    appelEtat: ETAT_APPEL_FORCEE,
    repriseAt: e.maintenant,
    repriseMotif: MOTIF_REPRISE_CONSOLE,
    reprisePar: e.parId.slice(0, 64),
  });
  return {
    demandeId: reference.id,
    etat: ETAT_APPEL_FORCEE,
    etatAvant: reference.appelEtat,
    repriseEffacee: false,
  };
}
