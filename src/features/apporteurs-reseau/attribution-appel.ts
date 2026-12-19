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
 *   · option ou essai d'un AUTRE apporteur, encore à l'heure : permis, avec confirmation à l'écran ;
 *   · réservation d'un AUTRE (contact déjà noté) : refus `deja_suivie`, jamais confirmable ;
 *   · prise en charge par Axion-IA.com : terminée (`terminee_at`), sinon refus ;
 *   · option échue non balayée : fermée (`echue`, reprise `appel_echu`) avant d'attribuer ;
 *   · même apporteur que celui de la page : `attribuee` + présentation liée ; autre apporteur : `forcee`,
 *     reprise posée, motif `will`, présentation de la demande laissée vide.
 * Atteint côté serveur seulement ; aucune donnée de la personne ici.
 */

import { decryptPii } from "@/lib/pii-crypto";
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
export const CODE_CONFIRMATION_AUTRE_OPTION = "confirmation_autre_option";
export const CODE_CONFLIT = "conflit";

export const MESSAGE_DEJA_SUIVIE_APPEL =
  "Un autre collaborateur a déjà parlé à cette entreprise : l'attribution n'est pas possible.";
export const MESSAGE_PRISE_EN_CHARGE_NON_TERMINEE =
  "La prise en charge d'Axion-IA.com vient de changer : réessayez.";

export type CodeRefusAppel =
  typeof CODE_DEJA_SUIVIE | typeof CODE_CONFIRMATION_AUTRE_OPTION | typeof CODE_CONFLIT;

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
      /** Avertissement affiché à l'administrateur (option d'un autre encore à l'heure, confirmée). */
      avertissement?: string;
      /** L'option d'un autre qui prendra fin (apporteur et heure), pour la trace. */
      autreOption: boolean;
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

export function messageAutreOption(prenom: string, jusqua: Date): string {
  const qui = prenom.trim() || "Un autre collaborateur";
  return `${qui} a pris cette demande jusqu'à ${heureEnClair(jusqua)}. Attribuer met fin à sa priorité.`;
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
  perimetre: Etablissement,
): Promise<LigneAppel[]> {
  // Délégué absent (copie partielle d'un client de test) : aucune option lisible, jamais une erreur.
  if (typeof tx.teamMemberDemande?.findMany !== "function") return [];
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
  return lignes.filter((l) =>
    memePerimetre(perimetre, { siret: net(l.siret), entreprise: false, exclus: [] }),
  );
}

/** Les réservations (contact déjà noté, état `contact`) d'AUTRES apporteurs sur le périmètre. */
async function lireReservationsDAutres(
  tx: Pick<TxAppel, "teamMemberDemande">,
  siren: string,
  perimetre: Etablissement,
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
  return lignes.filter((l) =>
    memePerimetre(perimetre, { siret: net(l.siret), entreprise: false, exclus: [] }),
  );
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

async function prenomDe(tx: Pick<TxAppel, "apporteurReseau">, id: string | null): Promise<string> {
  if (!id) return "";
  const a = await tx.apporteurReseau.findUnique({ where: { id }, select: { prenom: true } });
  return a?.prenom ? decryptPii(a.prenom).trim() : "";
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
    confirmeAutreOption: boolean;
    maintenant: Date;
  },
): Promise<ControleAppel> {
  const perimetre: Etablissement = { siret: e.siret, entreprise: false, exclus: [] };
  const options = await lireOptionsOuvertes(tx, e.siren, perimetre);
  const reference = e.demande ?? options[0] ?? null;
  if (!e.demande && options.length === 0) {
    return {
      ok: true,
      reference: null,
      autreOption: false,
      optionTrouvee: false,
      options: [],
      prises: [],
    };
  }

  // Réservation d'un AUTRE : refus qui ne se confirme jamais.
  const reservations = await lireReservationsDAutres(tx, e.siren, perimetre, e.apporteurId);
  if (reservations.length > 0)
    return { ok: false, message: MESSAGE_DEJA_SUIVIE_APPEL, code: CODE_DEJA_SUIVIE };

  // Option ou essai d'un AUTRE apporteur, encore à l'heure : permis avec confirmation.
  const enCours = options.filter(
    (o) =>
      o.apporteurId !== e.apporteurId &&
      o.appelJusquAt !== null &&
      o.appelJusquAt.getTime() > e.maintenant.getTime(),
  );
  let avertissement: string | undefined;
  if (enCours.length > 0) {
    const premiere = enCours.sort(
      (a, b) => (a.appelJusquAt?.getTime() ?? 0) - (b.appelJusquAt?.getTime() ?? 0),
    )[0]!;
    avertissement = messageAutreOption(
      await prenomDe(tx, premiere.apporteurId),
      premiere.appelJusquAt!,
    );
    if (!e.confirmeAutreOption)
      return { ok: false, message: avertissement, code: CODE_CONFIRMATION_AUTRE_OPTION };
  }

  const prises = await lirePrisesVivantes(tx, e.siren, e.siret, e.maintenant);
  return {
    ok: true,
    reference,
    ...(avertissement ? { avertissement } : {}),
    autreOption: enCours.length > 0,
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
      await conditionnelle(tx, o, {
        appelEtat: ETAT_APPEL_FORCEE,
        repriseAt: e.maintenant,
        repriseMotif: MOTIF_REPRISE_CONSOLE,
        reprisePar: e.parId.slice(0, 64),
      });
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
  if (estOption && reference.repriseAt === null && echue) {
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
    await conditionnelle(tx, courante, {
      appelEtat: ETAT_APPEL_ATTRIBUEE,
      ...(reference.presentationId ? {} : { presentationId: e.presentationId }),
    });
    return { demandeId: reference.id, etat: ETAT_APPEL_ATTRIBUEE };
  }
  await conditionnelle(tx, courante, {
    appelEtat: ETAT_APPEL_FORCEE,
    repriseAt: e.maintenant,
    repriseMotif: MOTIF_REPRISE_CONSOLE,
    reprisePar: e.parId.slice(0, 64),
  });
  return { demandeId: reference.id, etat: ETAT_APPEL_FORCEE };
}
