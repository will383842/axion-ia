/**
 * « Transmettre à Axion-IA.com » (lot 10-E2, MC-13) : le geste de l'apporteur fige une copie chiffrée
 * d'UN contact dans `apporteur_transmissions` ; l'envoi (`server/crm-sync/reseau-transmission`) ne lit
 * qu'elle, à travers les fonctions du bas. « Transmettre n'est pas déclarer » : rien n'est réservé.
 *
 * La copie est le corps exact à envoyer : un nouvel essai repart à l'octet près, avec la même clé.
 * Une personne bloquée (opposition reçue du CRM) n'est refusée qu'au moment d'une nouvelle
 * transmission, sans motif. Aucune saisie n'est journalisée.
 */

import { createHmac, randomUUID } from "node:crypto";

import { decryptPii, encryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { secretEmpreinte } from "@/lib/security/empreinte-secret";

import { idsApporteursHorsEssai } from "../dossiers-essai-lecture";
import { gesteTransmissionOuvert } from "../interrupteur-carnet";

import { contenuATransmettre, type ContenuTransmis } from "./contenu-transmis";
import { PREFIXE_SUJET } from "./retours-crm";
import { lireCarnet } from "./service";

export const PLAFOND_PAR_JOUR = 50;
/** Sous ce délai, la même copie redemandée est le même geste (double clic) : même réponse. */
export const DOUBLE_CLIC_MS = 10_000;
export const VERSION_INFORMATION = "information-article-14/v5";

export type RefusTransmission =
  "indisponible" | "attestation" | "sansMoyen" | "bloque" | "dejaTransmis" | "plafond";
export type Transmission = "transmis" | RefusTransmission;

function empreinteDe(contenu: ContenuTransmis): string {
  const cle = secretEmpreinte();
  if (!cle && process.env.NODE_ENV === "production") {
    throw new Error("empreinte de transmission : aucun secret d'empreinte");
  }
  return createHmac("sha256", cle ?? "axion-ia-dev-only-do-not-use-in-prod")
    .update(`apporteur-transmission-v1:${JSON.stringify(contenu)}`)
    .digest("hex");
}

export async function transmettreContact(
  apporteurId: string,
  personneId: string,
  atteste: boolean,
  maintenant: Date = new Date(),
): Promise<Transmission> {
  if (!gesteTransmissionOuvert()) return "indisponible";
  if (!atteste) return "attestation";
  // Uniquement SON carnet, lignes actives : la personne d'un autre est introuvable.
  for (const e of await lireCarnet(apporteurId)) {
    const p = e.personnes.find((x) => x.id === personneId);
    if (!p) continue;
    const contenu = contenuATransmettre(e, p);
    if (!contenu) return "sansMoyen";
    return figer(apporteurId, e.id, p.id, contenu, maintenant);
  }
  return "indisponible";
}

async function figer(
  apporteurId: string,
  listeId: string,
  personneId: string,
  contenu: ContenuTransmis,
  maintenant: Date,
): Promise<Transmission> {
  const empreinte = empreinteDe(contenu);
  const id = randomUUID();
  const eventId = randomUUID();
  // L'ordre d'écriture des clés EST l'ordre du corps envoyé.
  const corps = JSON.stringify({
    event_id: eventId,
    event_type: "reseau_enrichissement_contact",
    schema_version: 1,
    occurred_at: maintenant.toISOString(),
    sequence: maintenant.getTime(),
    subject_ref: `${PREFIXE_SUJET}${id}`,
    carnet_ref: `site:carnet-interlocuteur:${personneId.toLowerCase()}`,
    apporteur_ref: `site:apporteur:${apporteurId.toLowerCase()}`,
    ...contenu,
    attestation_art13: true,
    information_art14: { version: VERSION_INFORMATION },
  });
  return prisma.$transaction(async (tx) => {
    // Un geste à la fois par apporteur : le plafond et le doublon se comptent sans course.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`apporteur-transmission:${apporteurId}`}))`;
    // Fiche verrouillée : un effacement en même temps attend, puis vide aussi cette copie.
    await tx.$queryRaw`SELECT id FROM apporteur_liste_interlocuteurs WHERE id = ${personneId}::uuid FOR UPDATE`;
    const fiche = await tx.apporteurListeInterlocuteur.findFirst({
      where: { id: personneId, apporteurId, effaceLe: null },
      select: { bloqueLe: true },
    });
    if (!fiche) return "indisponible";
    if (fiche.bloqueLe) return "bloque";
    // Comparée à la DERNIÈRE seulement : une correction annulée (A, puis B, puis A) doit pouvoir repartir.
    const derniere = await tx.apporteurTransmission.findFirst({
      where: { apporteurId, interlocuteurId: personneId, effaceLe: null, etat: { not: "retiree" } },
      orderBy: [{ creeLe: "desc" }, { id: "desc" }],
      select: { empreinte: true, creeLe: true },
    });
    if (derniere?.empreinte === empreinte) {
      return maintenant.getTime() - derniere.creeLe.getTime() < DOUBLE_CLIC_MS
        ? "transmis"
        : "dejaTransmis";
    }
    // Les transmissions effacées comptent aussi : effacer ne rend pas de place.
    const duJour = await tx.apporteurTransmission.count({
      where: { apporteurId, creeLe: { gt: new Date(maintenant.getTime() - 86_400_000) } },
    });
    if (duJour >= PLAFOND_PAR_JOUR) return "plafond";
    await tx.apporteurTransmission.create({
      data: {
        id,
        apporteurId,
        listeId,
        interlocuteurId: personneId,
        chargeChiffree: encryptPii(corps),
        empreinte,
        attesteInformationArt13: true,
        eventId,
        creeLe: maintenant,
      },
      select: { id: true },
    });
    return "transmis";
  });
}

export interface SuiviTransmission {
  /** `echec` : refus définitif du canal (jamais une opposition), la ligne ne repart plus. */
  readonly etat: "attente" | "echec" | "transmis" | "pris";
  readonly le: Date;
  /** La fiche n'a pas changé depuis : rien à retransmettre. */
  readonly identique: boolean;
  /** Une copie de cette personne est déjà partie : effacer ici ne la retire pas. */
  readonly dejaParti: boolean;
}

const JOUR_PARIS = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris" });
const HEURE_PARIS = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Paris",
  hour: "2-digit",
  hourCycle: "h23",
});
/**
 * Transmission retenue par le site : le CRM ne l'a pas reçue, son accusé ne viendra jamais. Elle se lit
 * « pris en compte » au moment où il serait venu (le lendemain matin, comme toutes les autres).
 */
const accuseSerait = (envoyeeLe: Date, maintenant: Date) =>
  JOUR_PARIS.format(maintenant) > JOUR_PARIS.format(envoyeeLe) &&
  (Number(HEURE_PARIS.format(maintenant)) >= 7 ||
    maintenant.getTime() - envoyeeLe.getTime() > 2 * 86_400_000);

/** La dernière transmission de chaque personne du carnet de CET apporteur. */
export async function suiviDesTransmissions(
  apporteurId: string,
  contenus: ReadonlyMap<string, ContenuTransmis | null>,
  maintenant: Date = new Date(),
): Promise<Map<string, SuiviTransmission>> {
  const lignes = await prisma.apporteurTransmission.findMany({
    where: { apporteurId, effaceLe: null, etat: { not: "retiree" } },
    orderBy: [{ creeLe: "asc" }, { id: "asc" }],
    select: {
      interlocuteurId: true,
      empreinte: true,
      etat: true,
      creeLe: true,
      envoyeeLe: true,
      dernierCode: true,
    },
  });
  const suivi = new Map<string, SuiviTransmission>();
  for (const l of lignes) {
    if (!l.interlocuteurId) continue;
    const contenu = contenus.get(l.interlocuteurId);
    const pris =
      l.etat === "prise_en_compte" ||
      (l.dernierCode === RETENUE && l.envoyeeLe !== null && accuseSerait(l.envoyeeLe, maintenant));
    suivi.set(l.interlocuteurId, {
      etat: pris
        ? "pris"
        : l.etat === "envoyee"
          ? "transmis"
          : l.dernierCode?.startsWith(FIGEE)
            ? "echec"
            : "attente",
      le: l.envoyeeLe ?? l.creeLe,
      identique: Boolean(contenu) && empreinteDe(contenu!) === l.empreinte,
      dejaParti: l.envoyeeLe !== null || (suivi.get(l.interlocuteurId)?.dejaParti ?? false),
    });
  }
  return suivi;
}

// ── Lu et écrit par l'envoi (worker) ─────────────────────────────────────────

export interface TransmissionAEnvoyer {
  readonly id: string;
  readonly apporteurId: string;
  readonly interlocuteurId: string | null;
  readonly chargeChiffree: string;
  readonly essais: number;
  readonly creeLe: Date;
}

/** Attente après un plafond du CRM. */
export const ATTENTE_PLAFOND_MS = 60 * 60 * 1000;
/** `dernier_code` d'un 429 sans motif : le canal est saturé, pour un instant. */
export const SATURE = "429_canal";
export const ATTENTE_SATURE_MS = 60 * 1000;
/** Préfixe des `dernier_code` « apporteur inconnu ou inactif au CRM » : jamais définitifs. */
export const APPORTEUR_ABSENT = "422_";

/** Temps à laisser passer après le dernier essai. Apporteur absent : 15 min, doublées à chaque essai, 24 h au plus. */
function attenteApres(code: string | null, essais: number): number {
  if (code === "429") return ATTENTE_PLAFOND_MS;
  if (code === SATURE) return ATTENTE_SATURE_MS;
  if (!code?.startsWith(APPORTEUR_ABSENT)) return 0;
  return Math.min(15 * 60 * 1000 * 2 ** Math.max(0, essais - 1), 24 * 60 * 60 * 1000);
}
/** Préfixe d'un `dernier_code` définitif : la ligne ne repart plus. */
export const FIGEE = "fige_";
/** `dernier_code` d'une ligne close sans envoi : la personne s'est opposée avant. */
export const RETENUE = "retenue";

/** `dernier_code` d'une ligne close : le contrat de l'apporteur est terminé, elle ne repart jamais. */
export const APPORTEUR_TERMINE = `${FIGEE}contrat_termine`;

/** Un contrat terminé, et lui seul : un apporteur suspendu ou incomplet attend. */
const termine = (maintenant: Date) => ({
  OR: [{ statut: "resilie" as const }, { resilieAt: { lte: maintenant } }],
});

/**
 * Close, sans rien effacer, les transmissions encore à envoyer des apporteurs dont le contrat est
 * terminé. Rend le nombre de lignes closes.
 */
export async function clorePourContratTermine(maintenant: Date): Promise<number> {
  const aEnvoyer = {
    etat: "a_envoyer",
    effaceLe: null,
    OR: [{ dernierCode: null }, { NOT: { dernierCode: { startsWith: FIGEE } } }],
  };
  const lignes = await prisma.apporteurTransmission.findMany({
    where: aEnvoyer,
    select: { apporteurId: true },
    distinct: ["apporteurId"],
  });
  if (lignes.length === 0) return 0;
  const finis = await prisma.apporteurReseau.findMany({
    where: { id: { in: lignes.map((l) => l.apporteurId) }, ...termine(maintenant) },
    select: { id: true },
  });
  if (finis.length === 0) return 0;
  const { count } = await prisma.apporteurTransmission.updateMany({
    where: { ...aEnvoyer, apporteurId: { in: finis.map((a) => a.id) } },
    data: { dernierCode: APPORTEUR_TERMINE, dernierEssaiLe: maintenant },
  });
  return count;
}

/**
 * Les transmissions qui peuvent partir : apporteur contresigné, ni résilié, ni effacé, hors dossiers
 * d'essai. Les jamais essayées d'abord, puis le dernier essai le plus ancien.
 */
export async function transmissionsAEnvoyer(maintenant: Date): Promise<TransmissionAEnvoyer[]> {
  const lignes = await prisma.apporteurTransmission.findMany({
    where: {
      etat: "a_envoyer",
      effaceLe: null,
      attesteInformationArt13: true,
      OR: [{ dernierCode: null }, { NOT: { dernierCode: { startsWith: FIGEE } } }],
    },
    orderBy: [{ dernierEssaiLe: { sort: "asc", nulls: "first" } }, { creeLe: "asc" }],
    select: {
      id: true,
      apporteurId: true,
      interlocuteurId: true,
      chargeChiffree: true,
      essais: true,
      creeLe: true,
      dernierCode: true,
      dernierEssaiLe: true,
    },
  });
  if (lignes.length === 0) return [];
  const ids = [...new Set(lignes.map((l) => l.apporteurId))];
  const actifs = await prisma.apporteurReseau.findMany({
    where: {
      id: { in: ids },
      statut: "signe",
      signeParApporteurAt: { not: null },
      signeParSocieteAt: { not: null },
      contratSigneCle: { not: null },
      resilieAt: null,
      effaceLe: null,
    },
    select: { id: true },
  });
  const horsEssai = await idsApporteursHorsEssai(actifs.map((a) => a.id));
  return lignes.filter(
    (l) =>
      horsEssai.has(l.apporteurId) &&
      maintenant.getTime() - (l.dernierEssaiLe?.getTime() ?? 0) >=
        attenteApres(l.dernierCode, l.essais),
  );
}

/** Le corps figé, ou `null` s'il ne se déchiffre pas. */
export function corpsDe(t: TransmissionAEnvoyer): string | null {
  try {
    const corps = decryptPii(t.chargeChiffree);
    return corps?.startsWith("{") ? corps : null;
  } catch {
    return null;
  }
}

/**
 * Prend la ligne pour cet essai. `null` : un autre passage l'a prise, ou elle a été effacée.
 * `bloquee` : la personne s'est opposée depuis le geste, rien ne doit partir.
 * `terminee` : le contrat de l'apporteur a pris fin depuis la lecture de la file.
 */
export async function reserverEnvoi(
  t: TransmissionAEnvoyer,
  maintenant: Date,
): Promise<"reservee" | "bloquee" | "terminee" | null> {
  const { count } = await prisma.apporteurTransmission.updateMany({
    where: { id: t.id, etat: "a_envoyer", effaceLe: null, essais: t.essais },
    data: { essais: { increment: 1 }, dernierEssaiLe: maintenant },
  });
  if (count !== 1) return null;
  const fini = await prisma.apporteurReseau.findFirst({
    where: { id: t.apporteurId, ...termine(maintenant) },
    select: { id: true },
  });
  if (fini) return "terminee";
  if (!t.interlocuteurId) return "reservee";
  const fiche = await prisma.apporteurListeInterlocuteur.findFirst({
    where: { id: t.interlocuteurId, apporteurId: t.apporteurId, effaceLe: null },
    select: { bloqueLe: true },
  });
  return fiche && !fiche.bloqueLe ? "reservee" : "bloquee";
}

/**
 * Close : le CRM l'a reçue, ou elle ne doit plus partir (opposition). Dans les deux cas l'apporteur
 * lit le même « Transmis le » : un refus ne se montre jamais.
 */
export async function marquerEnvoyee(
  id: string,
  code: string,
  maintenant: Date,
  /** Personne seulement rapprochée (numéro, nom) : la copie se garde, elle n'a peut-être rien demandé. */
  garderCopie = false,
): Promise<void> {
  const oppose = !garderCopie && (code === RETENUE || code === "opposee");
  await prisma.apporteurTransmission.updateMany({
    where: { id, etat: "a_envoyer", effaceLe: null },
    data: {
      etat: "envoyee",
      envoyeeLe: maintenant,
      dernierCode: code.slice(0, 32),
      // Personne opposée : le contrat du CRM (§ 4) demande de ne plus garder que le strict nécessaire.
      ...(oppose ? { chargeChiffree: COPIE_VIDEE } : {}),
    },
  });
  if (!oppose) return;
  // Les copies déjà parties de la même fiche aussi. Jamais une copie en attente : vidée, elle se lirait « échec ».
  const ligne = await prisma.apporteurTransmission.findUnique({
    where: { id },
    select: { apporteurId: true, interlocuteurId: true },
  });
  if (ligne?.interlocuteurId) await viderCopiesParties(ligne);
}

const COPIE_VIDEE = "[effacé]";

/** Vide la charge des copies DÉJÀ PARTIES visées ; empreinte et état restent, l'écran ne change pas. */
async function viderCopiesParties(cible: {
  apporteurId: string;
  interlocuteurId: string | null;
}): Promise<void> {
  await prisma.apporteurTransmission.updateMany({
    where: { ...cible, etat: { in: ["envoyee", "prise_en_compte"] }, effaceLe: null },
    data: { chargeChiffree: COPIE_VIDEE },
  });
}

/** Essai sans suite définitive (ou figé, avec le préfixe `FIGEE`). */
export async function noterEssai(id: string, code: string): Promise<void> {
  await prisma.apporteurTransmission.updateMany({
    where: { id, etat: "a_envoyer", effaceLe: null },
    data: { dernierCode: code.slice(0, 32) },
  });
}
