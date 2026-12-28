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
import { transmissionPossible } from "../interrupteur-carnet";

import { contenuATransmettre, type ContenuTransmis } from "./contenu-transmis";
import { PREFIXE_SUJET } from "./retours-crm";
import { lireCarnet } from "./service";

export const PLAFOND_PAR_JOUR = 50;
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
  if (!transmissionPossible()) return "indisponible";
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
    const fiche = await tx.apporteurListeInterlocuteur.findFirst({
      where: { id: personneId, apporteurId, effaceLe: null },
      select: { bloqueLe: true },
    });
    if (!fiche) return "indisponible";
    if (fiche.bloqueLe) return "bloque";
    const meme = await tx.apporteurTransmission.findFirst({
      where: { apporteurId, interlocuteurId: personneId, empreinte, effaceLe: null },
      select: { id: true },
    });
    if (meme) return "dejaTransmis";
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
  readonly etat: "attente" | "transmis" | "pris";
  readonly le: Date;
  /** La fiche n'a pas changé depuis : rien à retransmettre. */
  readonly identique: boolean;
}

/** La dernière transmission de chaque personne du carnet de CET apporteur. */
export async function suiviDesTransmissions(
  apporteurId: string,
  contenus: ReadonlyMap<string, ContenuTransmis | null>,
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
    },
  });
  const suivi = new Map<string, SuiviTransmission>();
  for (const l of lignes) {
    if (!l.interlocuteurId) continue;
    const contenu = contenus.get(l.interlocuteurId);
    suivi.set(l.interlocuteurId, {
      etat: l.etat === "prise_en_compte" ? "pris" : l.etat === "envoyee" ? "transmis" : "attente",
      le: l.envoyeeLe ?? l.creeLe,
      identique: Boolean(contenu) && empreinteDe(contenu!) === l.empreinte,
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
}

/** Attente après un plafond du CRM. */
export const ATTENTE_PLAFOND_MS = 60 * 60 * 1000;
/** Préfixe d'un `dernier_code` définitif : la ligne ne repart plus. */
export const FIGEE = "fige_";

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
      !(
        l.dernierCode === "429" &&
        maintenant.getTime() - (l.dernierEssaiLe?.getTime() ?? 0) < ATTENTE_PLAFOND_MS
      ),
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
 */
export async function reserverEnvoi(
  t: TransmissionAEnvoyer,
  maintenant: Date,
): Promise<"reservee" | "bloquee" | null> {
  const { count } = await prisma.apporteurTransmission.updateMany({
    where: { id: t.id, etat: "a_envoyer", effaceLe: null, essais: t.essais },
    data: { essais: { increment: 1 }, dernierEssaiLe: maintenant },
  });
  if (count !== 1) return null;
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
export async function marquerEnvoyee(id: string, code: string, maintenant: Date): Promise<void> {
  await prisma.apporteurTransmission.updateMany({
    where: { id, etat: "a_envoyer", effaceLe: null },
    data: { etat: "envoyee", envoyeeLe: maintenant, dernierCode: code.slice(0, 32) },
  });
}

/** Essai sans suite définitive (ou figé, avec le préfixe `FIGEE`). */
export async function noterEssai(id: string, code: string): Promise<void> {
  await prisma.apporteurTransmission.updateMany({
    where: { id, etat: "a_envoyer", effaceLe: null },
    data: { dernierCode: code.slice(0, 32) },
  });
}
