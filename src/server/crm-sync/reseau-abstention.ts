/**
 * Envoi au CRM de la liste « ne pas démarcher » (contrat apporteurs, art. 3.5). ÉTEINT par défaut.
 *
 * Trois cas, et rien d'autre : la vérification « disponible » de moins de 30 jours
 * (`verifications-enregistrees.ts`), la réservation provisoire finie sans validation (à son terme, ou
 * coupée par la résiliation de l'apporteur), et la déclaration refusée « hors champ ». Pendant la
 * réservation et l'attribution la Société PEUT démarcher : rien ne part alors.
 *
 * Levée : une réservation échue puis validée après coup repart avec la même clé et une date passée
 * (veille de la réception). Elle ne lève pas un STOP propre au CRM.
 *
 * Le corps ne porte qu'un SIREN ou un SIRET et une date de fin (incluse) : jamais de motif ni
 * d'apporteur. Même origine, même secret et même signature que `site-sync`. Pas d'outbox : la liste
 * entière des fins à venir est recalculée à chaque passage ; elle part si son empreinte a changé,
 * sinon au plus une fois par 24 h. L'empreinte est dans Redis : la perdre ne coûte qu'un renvoi.
 * Un lot refusé (422) est retenté au plus une fois par 24 h. Une redirection n'est jamais suivie.
 * Une série d'échecs passagers de plus de 24 h alerte. Elle est close par un passage allé au bout,
 * ou sans rien à envoyer, et repart de zéro après 24 h sans échec.
 *
 * Ne lève JAMAIS. Une lecture en échec : rien ne part (jamais de liste partielle). Journal et
 * alertes : compteurs et codes seulement.
 *
 * ⚠️ Destiné au WORKER : aucun `server-only`, même indirect.
 */

import { createHash } from "node:crypto";

import {
  idsApporteursHorsEssai,
  idsDossiersEssai,
} from "@/features/apporteurs-reseau/dossiers-essai-lecture";
import {
  AVANT_2_6,
  memePerimetre,
  type Etablissement,
} from "@/features/apporteurs-reseau/etablissement-presentation";
import { priseEnChargeSocieteOccupe } from "@/features/apporteurs-reseau/occupation";
import {
  JOURS_SANS_DECLARATION_APRES_FIN,
  jourParis,
} from "@/features/apporteurs-reseau/regle-attribution";
import { finDuNiemeJourParis } from "@/features/apporteurs-reseau/regles";
import { abstentionsDesVerifications } from "@/features/apporteurs-reseau/verifications-enregistrees";
import { prisma } from "@/lib/prisma";
import { redis } from "@/lib/redis";

import { alertCrmSync } from "./alerts";
import {
  crmSyncSecret,
  crmSyncUrl,
  isCrmSyncReseauAbstentionEnabled,
  isCrmSyncReseauApporteursExclusEnabled,
} from "./config";
import { signBody } from "./emit";
import { lireBorne } from "./reseau-apporteur";
import { balayerTransmissionsReseau } from "./reseau-transmission";

export const CHEMIN_NE_PAS_DEMARCHER = "/api/internal/ne-pas-demarcher";
export const TAILLE_LOT = 1000;
export const DELAI_ABSTENTION_MS = 10_000;
export const BUDGET_ABSTENTION_MS = 30_000;
export const RENVOI_ABSTENTION_MS = 24 * 60 * 60 * 1000;
export const REESSAI_REFUS_MS = 24 * 60 * 60 * 1000;
export const SILENCE_MAX_MS = 24 * 60 * 60 * 1000;
export const CLE_ETAT_ABSTENTION = "crm-sync:reseau-abstention:etat";
const REFUS_GARDES = 50;
/** Au-delà de ces âges, aucune fin ne peut plus être à venir (marge d'un jour et demi). */
const AGE_MAX_MS = (JOURS_SANS_DECLARATION_APRES_FIN + 2) * 24 * 60 * 60 * 1000;
/** Statuts d'une autre présentation qui peut occuper l'entreprise. */
const OCCUPANTS = ["reservee", "confirmee", "terminee"] as const;

export interface EntreeAbstention {
  statut: string;
  recueAt: Date;
  confirmeeAt: Date | null;
  reservation: {
    reserveeJusquAt: Date;
    echueAt: Date | null;
    valideeAt: Date | null;
    /** Un rendez-vous pris pendant la réservation l'a maintenue au-delà de son terme. */
    retenue: boolean;
    /** Terme passé sans échéance constatée : la résiliation de l'apporteur l'a ramené. */
    coupee?: boolean;
    /** Date d'effet de la résiliation de l'apporteur, si récente. */
    resilieAt?: Date | null;
  } | null;
}

/** Dernier jour (« AAAA-MM-JJ », Paris, inclus) pendant lequel la Société s'abstient, ou `null`. */
export function finDeLAbstention(e: EntreeAbstention): string | null {
  // « Le jour donné + 30 jours » : ce jour compte pour le premier, on en prend donc 31.
  const apres = (d: Date) =>
    jourParis(finDuNiemeJourParis(d, JOURS_SANS_DECLARATION_APRES_FIN + 1));
  if (e.statut === "hors_champ") return apres(e.recueAt);
  const r = e.reservation;
  if (e.statut !== "terminee" || e.confirmeeAt || !r || r.valideeAt) return null;
  if (!r.echueAt && !r.coupee) return null;
  // Terme ramené avant la réception : la réservation n'a jamais couru.
  if (r.reserveeJusquAt.getTime() < e.recueAt.getTime()) return null;
  // Coupée : retenue au-delà de son terme, elle n'a fini qu'à la résiliation.
  const resilie = r.coupee ? r.resilieAt : null;
  const terme = apres(resilie && resilie > r.reserveeJusquAt ? resilie : r.reserveeJusquAt);
  if (!r.retenue || !r.echueAt) return terme;
  // Retenue : la fin réelle est celle constatée, comptée comme le repos des 30 jours.
  const reelle = jourParis(finDuNiemeJourParis(r.echueAt, JOURS_SANS_DECLARATION_APRES_FIN));
  return reelle > terme ? reelle : terme;
}

/**
 * Fin de la levée d'une réservation échue puis validée : la veille de la réception (jour de Paris),
 * donc passée et la même à chaque passage. `null` sinon.
 */
export function finDeLaLevee(e: EntreeAbstention): string | null {
  const r = e.reservation;
  if ((e.statut !== "terminee" && e.statut !== "confirmee") || !r || !r.echueAt) return null;
  if (!r.valideeAt && !e.confirmeeAt) return null;
  // Terme ramené avant la réception : rien n'a été envoyé, rien à lever.
  if (r.reserveeJusquAt.getTime() < e.recueAt.getTime()) return null;
  const veille = new Date(`${jourParis(e.recueAt)}T00:00:00Z`);
  veille.setUTCDate(veille.getUTCDate() - 1);
  return veille.toISOString().slice(0, 10);
}

/** `fin_le` absente = sans fin (apporteur d'affaires : jamais démarché). */
export type LigneAbstention = ({ siren: string } | { siret: string }) & { fin_le?: string };

const estUnJour = (v: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
};

/**
 * Une ligne par clé (la fin la plus tardive), triée. Les lignes fausses sont écartées et comptées.
 * `sirensExclus` : ces SIREN partent SANS fin, quelle que soit la fin (ou la levée) d'une autre origine.
 */
export function corpsAbstention(
  fins: readonly { cle: string; finLe: string }[],
  sirensExclus: readonly string[] = [],
): {
  entreprises: LigneAbstention[];
  ecartees: number;
} {
  const parCle = new Map<string, string | null>();
  for (const siren of sirensExclus) parCle.set(siren, null);
  let ecartees = 0;
  for (const { cle, finLe } of fins) {
    if (!/^(\d{9}|\d{14})$/.test(cle) || !estUnJour(finLe)) {
      ecartees += 1;
      continue;
    }
    const lue = parCle.get(cle);
    // `null` : sans fin, l'emporte toujours.
    if (lue === null) continue;
    if (!lue || finLe > lue) parCle.set(cle, finLe);
  }
  const entreprises = [...parCle.keys()].sort().map((cle): LigneAbstention => {
    const fin_le = parCle.get(cle);
    const sujet = cle.length === 9 ? { siren: cle } : { siret: cle };
    return fin_le ? { ...sujet, fin_le } : sujet;
  });
  return { entreprises, ecartees };
}

export interface BilanAbstentions {
  /** Lots envoyés. */
  envoyes: number;
  acquittes: number;
  refus: number;
  /** Lignes fausses écartées avant l'envoi. */
  ecartees: number;
  /** Code de l'arrêt du passage, ou `null`. */
  arret: string | null;
  /** Comptage des apporteurs, seulement si leur envoi est allumé. */
  apporteurs?: ComptageApporteurs;
}

/**
 * Nombres seulement. `lus` = `envoyees` (doublons compris) + `sansSiren` + `sirenMalForme` + `essais`
 * + `effaces`. `recues` : somme des « recues » rendues par le CRM, pour tout le corps (lignes
 * d'abstention comprises si les deux réglages sont allumés).
 */
export interface ComptageApporteurs {
  lus: number;
  envoyees: number;
  sansSiren: number;
  sirenMalForme: number;
  essais: number;
  effaces: number;
  recues: number;
}

const PAGE_APPORTEURS = 500;

export interface Presentation {
  id: string;
  apporteurId: string;
  siren: string;
  statut: string;
  recueAt: Date;
  confirmeeAt: Date | null;
  protegeeJusquAt: Date | null;
}

export interface Reservation {
  presentationId: string;
  reserveeJusquAt: Date;
  echueAt: Date | null;
  valideeAt: Date | null;
  rendezVousPrisAt: Date | null;
}

const SELECT_PRESENTATION = {
  id: true,
  apporteurId: true,
  siren: true,
  statut: true,
  recueAt: true,
  confirmeeAt: true,
  protegeeJusquAt: true,
} as const;

const SELECT_RESERVATION = {
  presentationId: true,
  reserveeJusquAt: true,
  echueAt: true,
  valideeAt: true,
  rendezVousPrisAt: true,
} as const;

async function lireEtablissementsBruts(
  ids: string[],
): Promise<Map<string, Etablissement & { siret: string }>> {
  const lignes = await prisma.presentationEtablissement.findMany({
    where: { presentationId: { in: ids } },
    select: { presentationId: true, siret: true, entreprise: true },
  });
  return new Map(
    lignes.map((l) => [
      l.presentationId,
      { siret: l.siret, entreprise: l.entreprise, exclus: [] as string[] },
    ]),
  );
}

/** Parmi les présentations échues, celles qu'un rendez-vous pris pendant la réservation a retenues. */
export async function lireRetenues(
  presentations: Presentation[],
  reservations: Map<string, Reservation>,
): Promise<Set<string>> {
  const propositions = await prisma.propositionRendezVousPresentation.findMany({
    where: { presentationId: { in: [...reservations.keys()] } },
    select: { presentationId: true, prisAt: true, ecarteeAt: true },
  });
  const retenues = new Set<string>();
  for (const p of presentations) {
    const r = reservations.get(p.id);
    if (!r) continue;
    const dedans = (d: Date | null) => !!d && d >= p.recueAt && d <= r.reserveeJusquAt;
    if (
      dedans(r.rendezVousPrisAt) ||
      propositions.some(
        (x) =>
          x.presentationId === p.id &&
          dedans(x.prisAt) &&
          (!x.ecarteeAt || x.ecarteeAt > r.reserveeJusquAt),
      )
    )
      retenues.add(p.id);
  }
  return retenues;
}

/**
 * Parmi les refus « hors champ », ceux dont l'entreprise était occupée par un autre à la réception
 * (autre apporteur, ou prise en charge de la Société) : la réserve de l'art. 3.5 ne s'applique pas.
 */
export async function lireOccupees(
  refus: Presentation[],
  etablissements: Map<string, Etablissement>,
): Promise<Set<string>> {
  const occupees = new Set<string>();
  if (refus.length === 0) return occupees;
  const autres: Presentation[] = await prisma.presentationEntreprise.findMany({
    where: {
      siren: { in: [...new Set(refus.map((p) => p.siren))] },
      statut: { in: [...OCCUPANTS] },
    },
    select: SELECT_PRESENTATION,
  });
  const ids = autres.map((a) => a.id);
  const siens = await lireEtablissementsBruts(ids);
  const reservations = new Map(
    (
      await prisma.presentationReservation.findMany({
        where: { presentationId: { in: ids } },
        select: SELECT_RESERVATION,
      })
    ).map((r) => [r.presentationId, r]),
  );
  for (const p of refus) {
    const perimetre = etablissements.get(p.id) ?? AVANT_2_6;
    const prise = autres.some((a) => {
      if (a.siren !== p.siren || a.apporteurId === p.apporteurId) return false;
      if (a.recueAt > p.recueAt || !memePerimetre(perimetre, siens.get(a.id) ?? AVANT_2_6))
        return false;
      if (a.statut !== "terminee") return true;
      const fin = a.confirmeeAt ? a.protegeeJusquAt : reservations.get(a.id)?.reserveeJusquAt;
      return !!fin && fin >= p.recueAt;
    });
    if (
      prise ||
      (await priseEnChargeSocieteOccupe(
        { siren: p.siren, siret: perimetre.siret, entreprise: perimetre.entreprise },
        p.recueAt,
      ))
    )
      occupees.add(p.id);
  }
  return occupees;
}

/** Les fins à venir (>= aujourd'hui à Paris) et les levées. Une lecture en échec lève. */
async function lireFins(maintenant: Date): Promise<{ cle: string; finLe: string }[]> {
  const depuis = new Date(maintenant.getTime() - AGE_MAX_MS);
  const fins = await abstentionsDesVerifications(maintenant);
  const echues: Reservation[] = await prisma.presentationReservation.findMany({
    where: { echueAt: { gte: depuis } },
    select: SELECT_RESERVATION,
  });
  // Terme passé sans échéance constatée : la résiliation (ou le passage quotidien pas encore
  // venu, auquel cas la présentation est encore `reservee` et ne compte pas). Sans borne d'âge :
  // une réservation retenue a pu finir à la résiliation, bien après son terme.
  const coupees: Reservation[] = await prisma.presentationReservation.findMany({
    where: { echueAt: null, valideeAt: null, reserveeJusquAt: { lte: maintenant } },
    select: SELECT_RESERVATION,
  });
  const reservations = new Map([...echues, ...coupees].map((r) => [r.presentationId, r]));
  const terminees: Presentation[] = await prisma.presentationEntreprise.findMany({
    where: { id: { in: [...reservations.keys()] }, statut: { in: ["terminee", "confirmee"] } },
    select: SELECT_PRESENTATION,
  });
  const refus: Presentation[] = await prisma.presentationEntreprise.findMany({
    where: { statut: "hors_champ", recueAt: { gte: depuis } },
    select: SELECT_PRESENTATION,
  });
  const toutes = [...terminees, ...refus];
  if (toutes.length === 0) return fins;
  const ids = toutes.map((p) => p.id);
  const enAttente = new Set(
    (
      await prisma.declarationEnAttente.findMany({
        where: { presentationId: { in: ids }, statut: { in: ["en_attente", "informee"] } },
        select: { presentationId: true },
      })
    ).map((l) => l.presentationId),
  );
  const horsEssai = await idsApporteursHorsEssai([...new Set(toutes.map((p) => p.apporteurId))]);
  const etablissements = await lireEtablissementsBruts(ids);
  const retenues = await lireRetenues(terminees, reservations);
  const resilies = new Map(
    (
      await prisma.apporteurReseau.findMany({
        where: {
          id: { in: [...new Set(terminees.map((p) => p.apporteurId))] },
          resilieAt: { gte: depuis },
        },
        select: { id: true, resilieAt: true },
      })
    ).map((a) => [a.id, a.resilieAt]),
  );
  const occupees = await lireOccupees(refus, etablissements);
  const aujourdhui = jourParis(maintenant);

  for (const p of toutes) {
    if (enAttente.has(p.id) || occupees.has(p.id) || !horsEssai.has(p.apporteurId)) continue;
    const r = reservations.get(p.id);
    const entree: EntreeAbstention = {
      statut: p.statut,
      recueAt: p.recueAt,
      confirmeeAt: p.confirmeeAt,
      reservation: r
        ? {
            ...r,
            retenue: retenues.has(p.id),
            coupee: !r.echueAt,
            resilieAt: resilies.get(p.apporteurId) ?? null,
          }
        : null,
    };
    // Seule une levée passe avec une date passée.
    const fin = finDeLAbstention(entree);
    const levee = !fin || fin < aujourdhui;
    const finLe = levee ? finDeLaLevee(entree) : fin;
    if (!finLe) continue;
    const e = etablissements.get(p.id);
    // SIRET si l'attribution vise un établissement, SIREN si toute l'entreprise. Un SIRET qui
    // n'est pas de cette entreprise donne une clé vide : ligne fausse, écartée et comptée.
    const cle = !e || e.entreprise ? p.siren : e.siret.startsWith(p.siren) ? e.siret : "";
    fins.push({ cle, finLe });
    // La fin a pu partir sur le SIRET avant l'élargissement à toute l'entreprise : lever aussi.
    if (levee && e?.entreprise && /^\d{14}$/.test(e.siret) && e.siret.startsWith(p.siren))
      fins.push({ cle: e.siret, finLe });
  }
  return fins;
}

/**
 * Les SIREN de TOUS les apporteurs, quel que soit leur statut, sauf dossiers d'essai et fiches
 * effacées. Lecture par pages, colonnes minimales. Une lecture en échec lève : jamais de liste partielle.
 */
async function lireSirensApporteurs(): Promise<{ sirens: string[]; comptage: ComptageApporteurs }> {
  const comptage: ComptageApporteurs = {
    lus: 0,
    envoyees: 0,
    sansSiren: 0,
    sirenMalForme: 0,
    essais: 0,
    effaces: 0,
    recues: 0,
  };
  const sirens: string[] = [];
  let curseur: string | undefined;
  for (;;) {
    const page: { id: string; siren: string | null; effaceLe: Date | null }[] =
      await prisma.apporteurReseau.findMany({
        select: { id: true, siren: true, effaceLe: true },
        orderBy: { id: "asc" },
        take: PAGE_APPORTEURS,
        ...(curseur ? { cursor: { id: curseur }, skip: 1 } : {}),
      });
    const vivants = page.filter((a) => !a.effaceLe);
    const essais = await idsDossiersEssai(vivants.map((a) => a.id));
    for (const a of page) {
      comptage.lus += 1;
      if (a.effaceLe) comptage.effaces += 1;
      else if (essais.has(a.id)) comptage.essais += 1;
      else if (a.siren === null || a.siren === "") comptage.sansSiren += 1;
      else if (!/^\d{9}$/.test(a.siren)) comptage.sirenMalForme += 1;
      else {
        comptage.envoyees += 1;
        sirens.push(a.siren);
      }
    }
    if (page.length < PAGE_APPORTEURS) break;
    curseur = page[page.length - 1]!.id;
  }
  return { sirens, comptage };
}

interface Etat {
  empreinte: string | null;
  envoyeLe: number;
  /** Lots refusés en 422 : empreinte et heure du dernier refus. */
  refuses: { marque: string; le: number }[];
  /** Début de la série d'échecs passagers, ou `null`. */
  echecDepuis: number | null;
  /** Dernier échec passager, ou `null` (absent d'un état ancien). */
  dernierEchecLe: number | null;
}

async function lireEtat(): Promise<Etat> {
  try {
    const lu = JSON.parse((await redis.get(CLE_ETAT_ABSTENTION)) ?? "") as Partial<Etat>;
    return {
      empreinte: lu.empreinte ?? null,
      envoyeLe: lu.envoyeLe ?? 0,
      refuses: (lu.refuses ?? []).filter((x) => typeof x?.marque === "string"),
      echecDepuis: lu.echecDepuis ?? null,
      dernierEchecLe: lu.dernierEchecLe ?? null,
    };
  } catch {
    return { empreinte: null, envoyeLe: 0, refuses: [], echecDepuis: null, dernierEchecLe: null };
  }
}

async function ecrireEtat(etat: Etat): Promise<void> {
  try {
    await redis.set(CLE_ETAT_ABSTENTION, JSON.stringify(etat));
  } catch {
    // Perdu : la liste repartira au passage suivant.
  }
}

const empreinte = (texte: string) => createHash("sha256").update(texte, "utf8").digest("hex");

/** `issue` : `"ok"`, `"422"`, ou le code qui arrête le passage. `recues` : nombre rendu par le CRM. */
async function envoyer(
  url: string,
  secret: string,
  corps: string,
  lignes: number,
): Promise<{ issue: string; recues: number }> {
  let recues = 0;
  const issue = await envoyerBrut(url, secret, corps, lignes, (n) => (recues = n));
  return { issue, recues };
}

async function envoyerBrut(
  url: string,
  secret: string,
  corps: string,
  lignes: number,
  rendre: (recues: number) => void,
): Promise<string> {
  try {
    const horodatage = Math.floor(Date.now() / 1000).toString();
    const reponse = await fetch(url, {
      method: "POST",
      // Jamais suivie : un 3xx (ou un statut 0) est un refus du canal, alerté.
      redirect: "manual",
      signal: AbortSignal.timeout(DELAI_ABSTENTION_MS),
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "X-Site-Timestamp": horodatage,
        "X-Site-Signature": signBody(secret, horodatage, corps),
      },
      body: corps,
    });
    if (reponse.status !== 200) {
      await reponse.body?.cancel().catch(() => undefined);
      return String(reponse.status);
    }
    const lu = JSON.parse((await lireBorne(reponse)) ?? "") as { recues?: unknown } | null;
    if (lu?.recues === lignes) {
      rendre(lignes);
      return "ok";
    }
    return "200_non_conforme";
  } catch (e) {
    if (e instanceof SyntaxError) return "200_non_conforme";
    return (e as { name?: unknown } | null)?.name === "TimeoutError" ? "delai" : "reseau";
  }
}

/** 429, 5xx, délai, réseau : passager, repris au passage suivant ; alerte après 24 h. */
const estPassager = (code: string) => /^(429|5\d\d|delai|reseau)$/.test(code);

function adresse(): string | null {
  const url = crmSyncUrl();
  if (!url) return null;
  try {
    return new URL(CHEMIN_NE_PAS_DEMARCHER, url).href;
  } catch {
    return null;
  }
}

async function alerterCanal(detail: string): Promise<void> {
  await alertCrmSync({ kind: "reseau_canal", nature: "abstention_canal", detail });
}

/**
 * Appelé par le worker. Passe ensuite la main à l'envoi des contacts transmis
 * (`reseau-transmission.ts`, éteint par défaut, ne lève jamais) : la file de tâches n'a rien à savoir.
 */
export async function balayerAbstentionsReseau(maintenant: Date): Promise<BilanAbstentions> {
  const bilan = await balayerAbstentions(maintenant);
  await balayerTransmissionsReseau(maintenant);
  return bilan;
}

async function balayerAbstentions(maintenant: Date): Promise<BilanAbstentions> {
  const bilan: BilanAbstentions = {
    envoyes: 0,
    acquittes: 0,
    refus: 0,
    ecartees: 0,
    arret: null,
  };
  // Drapeaux AVANT toute lecture : les deux éteints, rien n'est lu ni envoyé.
  const ancien = isCrmSyncReseauAbstentionEnabled();
  const exclus = isCrmSyncReseauApporteursExclusEnabled();
  if (!ancien && !exclus) return bilan;

  try {
    const url = adresse();
    const secret = crmSyncSecret();
    if (!url || !secret) {
      bilan.arret = "configuration";
      await alerterCanal(bilan.arret);
      return bilan;
    }

    // Toutes les lectures avant le premier envoi : un échec ne laisse partir aucune liste partielle.
    const fins = ancien ? await lireFins(maintenant) : [];
    const lus = exclus ? await lireSirensApporteurs() : null;
    const { entreprises, ecartees } = corpsAbstention(fins, lus?.sirens);
    bilan.ecartees = ecartees;
    if (lus) bilan.apporteurs = lus.comptage;
    const etat = await lireEtat();
    // Rien à envoyer : la série d'échecs est close (empreinte et refus gardés).
    const clore = async () => {
      if (etat.echecDepuis !== null) await ecrireEtat({ ...etat, echecDepuis: null });
    };
    if (entreprises.length === 0) {
      await clore();
      return bilan;
    }

    const liste = empreinte(JSON.stringify(entreprises));
    const lots = [];
    for (let i = 0; i < entreprises.length; i += TAILLE_LOT) {
      const lot = entreprises.slice(i, i + TAILLE_LOT);
      const corps = JSON.stringify({ entreprises: lot });
      lots.push({ corps, marque: empreinte(corps), lignes: lot.length });
    }
    const refusLe = new Map(etat.refuses.map((x) => [x.marque, x.le]));
    const aRetenter = lots.some((l) => {
      const le = refusLe.get(l.marque);
      return le !== undefined && maintenant.getTime() - le >= REESSAI_REFUS_MS;
    });
    if (
      !aRetenter &&
      etat.empreinte === liste &&
      maintenant.getTime() - etat.envoyeLe < RENVOI_ABSTENTION_MS
    ) {
      await clore();
      return bilan;
    }

    let { echecDepuis, dernierEchecLe } = etat;
    const debut = Date.now();
    for (const { corps, marque, lignes } of lots) {
      const le = refusLe.get(marque);
      if (le !== undefined && maintenant.getTime() - le < REESSAI_REFUS_MS) continue;
      // Sous le verrou du job : le reste part au passage suivant.
      if (Date.now() - debut + DELAI_ABSTENTION_MS > BUDGET_ABSTENTION_MS) {
        bilan.arret = "budget";
        break;
      }
      const { issue, recues } = await envoyer(url, secret, corps, lignes);
      bilan.envoyes += 1;
      if (bilan.apporteurs) bilan.apporteurs.recues += recues;
      if (issue === "ok") {
        bilan.acquittes += 1;
      } else if (issue === "422") {
        bilan.refus += 1;
        etat.refuses = [
          ...etat.refuses.filter((x) => x.marque !== marque),
          { marque, le: maintenant.getTime() },
        ].slice(-REFUS_GARDES);
      } else {
        bilan.arret = issue;
        if (!estPassager(issue)) {
          await alerterCanal(issue);
        } else {
          // Canal resté éteint : un échec vieux de plus de 24 h n'ouvre plus la série.
          if (dernierEchecLe !== null && maintenant.getTime() - dernierEchecLe > SILENCE_MAX_MS)
            echecDepuis = null;
          echecDepuis ??= maintenant.getTime();
          dernierEchecLe = maintenant.getTime();
          // Dédoublonnée par jour dans `alertCrmSync`.
          if (maintenant.getTime() - echecDepuis >= SILENCE_MAX_MS) await alerterCanal(issue);
        }
        break;
      }
    }
    // Un passage allé au bout clôt la série : le CRM a répondu, même par des 422.
    if (!bilan.arret) echecDepuis = null;
    await ecrireEtat({
      empreinte: bilan.arret ? etat.empreinte : liste,
      envoyeLe: bilan.arret ? etat.envoyeLe : maintenant.getTime(),
      refuses: etat.refuses,
      echecDepuis,
      dernierEchecLe,
    });
    return bilan;
  } catch (e) {
    const code = (e as { code?: unknown } | null)?.code;
    // Table ou colonne pas encore migrée (fenêtre app/worker) : sortie propre.
    if (code === "P2021" || code === "P2022") {
      bilan.arret = "table_absente";
      return bilan;
    }
    bilan.arret = typeof code === "string" ? code.slice(0, 32) : "erreur_interne";
    console.error(`[crm-reseau] abstentions interrompues : ${bilan.arret}`);
    await alerterCanal(bilan.arret);
    return bilan;
  } finally {
    for (const [nature, libelle, nombre] of [
      ["abstention_refus", "lots « ne pas démarcher » refusés (422)", bilan.refus],
      ["abstention_anomalie", "lignes « ne pas démarcher » écartées", bilan.ecartees],
    ] as const) {
      if (nombre > 0)
        await alertCrmSync({
          kind: "reseau_refus",
          nature,
          count: nombre,
          detail: `${libelle} : ${nombre}`,
        });
    }
  }
}
