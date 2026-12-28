/**
 * Retours du CRM sur un contact transmis depuis le carnet (lot 10-E1, R-01, MC-14).
 * `subject_ref` = `site:transmission:<id de apporteur_transmissions>` : le lot qui transmet (10-E2)
 * doit envoyer exactement cet identifiant.
 *
 * - Opposition : les fiches de la personne sont DATÉES « bloquées » (`bloqueLe`), rien de visible ne
 *   change. `lireCarnet` ne lit pas ce champ : le lot qui transmet ne le regarde qu'au moment d'une
 *   NOUVELLE transmission (phrase neutre, sans motif), pour ne jamais révéler un refus.
 * - Effacement : champs vidés, lignes datées (`viderListeEtCarnet`), aucune suppression. Sans égard à
 *   l'interrupteur du carnet : le droit d'une personne n'en dépend pas.
 * - Pris en compte : accusé neutre, même effet quelle que soit la réponse du CRM à la réception.
 *
 * Rien n'est renvoyé au CRM, et aucune saisie n'est journalisée.
 */

import { createHash } from "node:crypto";

import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { viderListeEtCarnet } from "@/lib/rgpd-erase";
import { hashEmailForLookup, normalizeEmail } from "@/lib/security/email-hash";
import { journaliser } from "@/server/journal/journaliser";

import { empreinteTelephone } from "../ma-liste";

import { peutEtreLaMeme } from "./meme-personne";

/** Plafond du balayage des fiches quand l'adresse ne se retrouve pas par la transmission désignée. */
export const MAX_SCAN_FICHES = 20_000;

const SUJET = /^site:transmission:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

export const PREFIXE_SUJET = "site:transmission:";

export function lireSujetTransmission(sujet: string): string | null {
  return SUJET.exec(sujet)?.[1]?.toLowerCase() ?? null;
}

export interface PersonneTransmise {
  readonly transmission: {
    readonly id: string;
    readonly apporteurId: string;
    readonly interlocuteurId: string | null;
    readonly creeLe: Date;
  } | null;
  /** L'adresse en clair, seulement si elle correspond à l'empreinte envoyée par le CRM. */
  readonly adresse: string | null;
  /** Le balayage a atteint son plafond sans trouver : à signaler par l'appelant. */
  readonly plafonne?: boolean;
}

/** sha256 non salé de l'adresse en minuscules : l'empreinte que produit le CRM. */
const correspond = (chiffre: string | null, empreinte: string): string | null => {
  const adresse = chiffre ? decryptPii(chiffre) : null;
  if (!adresse) return null;
  const h = createHash("sha256").update(normalizeEmail(adresse)).digest("hex");
  return h === empreinte ? adresse : null;
};

/** L'adresse de la copie figée, `null` si la copie est vidée ou illisible. */
function emailFige(charge: string | undefined): string | null {
  try {
    const lu = JSON.parse(decryptPii(charge) ?? "") as { personne?: { email?: unknown } };
    return typeof lu.personne?.email === "string" ? lu.personne.email : null;
  } catch {
    return null;
  }
}

export async function trouverPersonneTransmise(
  transmissionId: string,
  empreinte: string | null,
): Promise<PersonneTransmise> {
  const transmission = await prisma.apporteurTransmission.findUnique({
    where: { id: transmissionId },
    select: {
      id: true,
      apporteurId: true,
      interlocuteurId: true,
      creeLe: true,
      chargeChiffree: true,
    },
  });
  if (!empreinte) return { transmission, adresse: null };
  // La copie figée d'abord : elle porte l'adresse envoyée, même si la fiche a changé depuis.
  const figee = correspond(emailFige(transmission?.chargeChiffree), empreinte);
  if (figee) return { transmission, adresse: figee };

  if (transmission?.interlocuteurId) {
    const fiche = await prisma.apporteurListeInterlocuteur.findFirst({
      where: { id: transmission.interlocuteurId },
      select: { emailChiffre: true },
    });
    const adresse = correspond(fiche?.emailChiffre ?? null, empreinte);
    if (adresse) return { transmission, adresse };
  }
  // Fiche corrigée ou déjà vidée : la personne peut être notée ailleurs.
  const fiches = await prisma.apporteurListeInterlocuteur.findMany({
    where: { emailHash: { not: null }, effaceLe: null },
    orderBy: [{ creeLe: "desc" }, { id: "asc" }],
    select: { emailChiffre: true },
    take: MAX_SCAN_FICHES,
  });
  for (const f of fiches) {
    const adresse = correspond(f.emailChiffre, empreinte);
    if (adresse) return { transmission, adresse };
  }
  return { transmission, adresse: null, plafonne: fiches.length >= MAX_SCAN_FICHES };
}

/** Nom chiffré, ramené à une clé comparable (sans accent, casse ni ponctuation). */
export const cleNom = (v: string | null) =>
  (v ? (decryptPii(v) ?? "") : "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

interface FicheLiee {
  readonly id: string;
  readonly apporteurId: string;
}

/**
 * Les AUTRES fiches de la même personne, chez tous les apporteurs : même nom, à la même adresse ou au
 * même numéro (règle du CRM). Une adresse ou un numéro partagés ne relient jamais deux noms ; nom de la
 * personne inconnu, ou prénom noté d'un seul côté : aucune (doute). Fiche modifiée depuis l'envoi : elle
 * peut porter quelqu'un d'autre que la personne transmise, aucune non plus.
 */
async function autresFichesDeLaPersonne(p: PersonneTransmise): Promise<FicheLiee[]> {
  const designee = p.transmission?.interlocuteurId
    ? await prisma.apporteurListeInterlocuteur.findFirst({
        where: {
          id: p.transmission.interlocuteurId,
          effaceLe: null,
          modifieLe: { lte: p.transmission.creeLe },
        },
        select: { id: true, nom: true, prenom: true, phoneHash: true },
      })
    : null;
  const nom = cleNom(designee?.nom ?? null);
  if (!designee || !nom) return [];
  const prenom = cleNom(designee.prenom);
  const emailHash = hashEmailForLookup(p.adresse);
  const ou = [
    ...(emailHash ? [{ emailHash }] : []),
    ...(designee.phoneHash ? [{ phoneHash: designee.phoneHash }] : []),
  ];
  if (ou.length === 0) return [];
  const fiches = await prisma.apporteurListeInterlocuteur.findMany({
    where: { OR: ou, effaceLe: null, id: { not: designee.id } },
    select: { id: true, apporteurId: true, nom: true, prenom: true },
  });
  return fiches
    .filter((f) => cleNom(f.nom) === nom && cleNom(f.prenom) === prenom)
    .map(({ id, apporteurId }) => ({ id, apporteurId }));
}

/**
 * Juste AVANT un envoi : la personne de la copie figée s'est-elle opposée, ou a-t-elle demandé
 * l'effacement ? Fiche bloquée, ou adresse au registre d'opposition (une demande d'effacement y est
 * inscrite) : oui. Une lecture en échec lève : rien ne part.
 * - `certaine` : par l'adresse de la copie ;
 * - `rapprochee` : par sa fiche d'aujourd'hui, ou par son numéro chez tous les apporteurs
 *   (`peutEtreLaMeme`). Rien ne part, mais la copie se garde : elle peut parler de quelqu'un d'autre.
 */
export async function personneRetenue(
  corps: string,
  interlocuteurId: string | null,
): Promise<"certaine" | "rapprochee" | null> {
  const { personne } = JSON.parse(corps) as {
    personne?: { nom?: unknown; prenom?: unknown; email?: unknown; telephone?: unknown };
  };
  const texte = (v: unknown) => (typeof v === "string" ? v : "");
  const emailHash = hashEmailForLookup(texte(personne?.email));
  const phoneHash = empreinteTelephone(texte(personne?.telephone));
  const figee = { nom: texte(personne?.nom), prenom: texte(personne?.prenom) };
  const ou = [
    ...(emailHash ? [{ emailHash }] : []),
    ...(phoneHash ? [{ phoneHash }] : []),
    ...(interlocuteurId ? [{ id: interlocuteurId }] : []),
  ];
  if (ou.length === 0) return null;
  const fiches = await prisma.apporteurListeInterlocuteur.findMany({
    where: { OR: ou, effaceLe: null },
    select: { nom: true, prenom: true, emailHash: true, bloqueLe: true },
  });
  const parAdresse = fiches.filter((f) => emailHash !== null && f.emailHash === emailHash);
  const proches = fiches.filter((f) => !parAdresse.includes(f) && peutEtreLaMeme(figee, f));
  if (parAdresse.some((f) => f.bloqueLe)) return "certaine";
  const empreintes = [emailHash, ...proches.map((f) => f.emailHash)].filter((h) => h !== null);
  const oppositions =
    empreintes.length === 0
      ? []
      : await prisma.emailOpposition.findMany({
          where: { emailHash: { in: empreintes } },
          select: { emailHash: true },
        });
  if (oppositions.some((o) => o.emailHash === emailHash)) return "certaine";
  return oppositions.length > 0 || proches.some((f) => f.bloqueLe) ? "rapprochee" : null;
}

/** Trace exigée AVANT le geste : des identifiants, jamais une saisie. */
async function tracer(
  apporteurId: string,
  action: "opposition_crm" | "effacement_crm",
  changes: { transmissionId: string } | { personneId: string },
) {
  await journaliser(
    prisma,
    {
      action: `apporteur.carnet.${action}`,
      targetType: "ApporteurReseau",
      targetId: apporteurId,
      changes,
      session: null,
    },
    { exiger: true },
  );
}

/** `false` : rien du carnet ne correspond. */
export async function bloquerPersonneTransmise(p: PersonneTransmise): Promise<boolean> {
  const { transmission: t, adresse } = p;
  const cles = [];
  if (t?.interlocuteurId) cles.push({ id: t.interlocuteurId, apporteurId: t.apporteurId });
  const emailHash = hashEmailForLookup(adresse);
  if (emailHash) cles.push({ emailHash });
  const autres = await autresFichesDeLaPersonne(p);
  if (autres.length > 0) cles.push({ id: { in: autres.map((f) => f.id) } });
  if (t) await tracer(t.apporteurId, "opposition_crm", { transmissionId: t.id });
  if (cles.length === 0) return t !== null;
  // La première date reste : un rejeu ne la déplace pas.
  const aBloquer = await prisma.apporteurListeInterlocuteur.findMany({
    where: { OR: cles, bloqueLe: null, effaceLe: null },
    select: { id: true, apporteurId: true, modifieLe: true },
  });
  // Aucune fiche modifiée sans trace, chez quelque apporteur que ce soit.
  for (const f of aBloquer) {
    if (f.id !== t?.interlocuteurId) {
      await tracer(f.apporteurId, "opposition_crm", { personneId: f.id });
    }
  }
  // `modifieLe` ne dit que les saisies de l'apporteur : le blocage ne le déplace pas.
  const bloqueLe = new Date();
  let bloquees = 0;
  for (const { id, modifieLe } of aBloquer) {
    const r = await prisma.apporteurListeInterlocuteur.updateMany({
      where: { id, bloqueLe: null, effaceLe: null },
      data: { bloqueLe, modifieLe },
    });
    bloquees += r.count;
  }
  return t !== null || bloquees > 0;
}

/** `false` : rien du carnet ne correspond. Chaque étape se rejoue sans effet de plus. */
export async function effacerPersonneTransmise(p: PersonneTransmise): Promise<boolean> {
  const { transmission: t, adresse } = p;
  const emailHash = hashEmailForLookup(adresse);
  // Les autres fiches D'ABORD : une fois la fiche désignée vidée, son nom ne se retrouve plus.
  for (const f of await autresFichesDeLaPersonne(p)) {
    await tracer(f.apporteurId, "effacement_crm", { personneId: f.id });
    await viderListeEtCarnet({ apporteurId: f.apporteurId, id: f.id });
  }
  if (t) await tracer(t.apporteurId, "effacement_crm", { transmissionId: t.id });
  if (t?.interlocuteurId) {
    await viderListeEtCarnet({ apporteurId: t.apporteurId, id: t.interlocuteurId });
  } else if (t) {
    await prisma.apporteurTransmission.updateMany({
      where: { id: t.id, effaceLe: null },
      data: {
        chargeChiffree: "[effacé]",
        empreinte: "0".repeat(64),
        dernierCode: null,
        etat: "retiree",
        effaceLe: new Date(),
      },
    });
  }
  return t !== null || emailHash !== null;
}

/** `false` : transmission inconnue. Une transmission retirée ou effacée ne change pas d'état. */
export async function marquerPriseEnCompte(transmissionId: string, le: Date): Promise<boolean> {
  const connue = await prisma.apporteurTransmission.findUnique({
    where: { id: transmissionId },
    select: { id: true },
  });
  if (!connue) return false;
  await prisma.apporteurTransmission.updateMany({
    where: { id: transmissionId, effaceLe: null, etat: { in: ["a_envoyer", "envoyee"] } },
    data: { etat: "prise_en_compte", priseEnCompteLe: le },
  });
  return true;
}
