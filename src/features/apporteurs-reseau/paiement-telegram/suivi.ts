/**
 * Suivi des paiements d'apporteurs annoncés par Telegram (plan PLAN-PAIEMENTS-TELEGRAM, fiche F1).
 *
 * Ce module est chargé par le worker ET par l'app (fenêtre app/worker, cf. AGENTS.md « DEUX conteneurs ») :
 * chaque fonction tolère la table absente (P2021) et rend alors un résultat NEUF (« indisponible », `false`),
 * jamais une exception. Toute AUTRE erreur est relancée. L'idempotence est en BASE, par mises à jour
 * conditionnelles (`updateMany ... IS NULL`), pas par la déduplication Redis.
 */

import { createHash } from "node:crypto";

import { prisma } from "@/lib/prisma";

const absente = (err: unknown) => (err as { code?: unknown })?.code === "P2021";

/** Exécute `f` ; table absente → `neutre`. */
async function tolerant<T>(f: () => Promise<T>, neutre: T): Promise<T> {
  try {
    return await f();
  } catch (err) {
    if (absente(err)) return neutre;
    throw err;
  }
}

export type PalierRappel = "j3" | "j5" | "j0";
const COLONNE_RAPPEL = { j3: "rappelJ3At", j5: "rappelJ5At", j0: "rappelJ0At" } as const;

export type CanalPaiement = "telegram" | "console";

/** Empreinte (sha256 hex) d'un jeton : seule elle est gardée en base. */
export function empreinteDuJeton(jeton: string): string {
  return createHash("sha256").update(jeton).digest("hex");
}

/** Crée la ligne de suivi d'une autofacture si elle n'existe pas. */
export async function creerSuiviSiAbsent(e: {
  numero: string;
  apporteurId: string;
  chatId: string;
}): Promise<"cree" | "existe" | "indisponible"> {
  return tolerant<"cree" | "existe" | "indisponible">(async () => {
    const r = await prisma.apporteurPaiementTelegram.createMany({
      data: { autofactureNumero: e.numero, apporteurId: e.apporteurId, chatId: e.chatId },
      skipDuplicates: true,
    });
    return r.count === 1 ? "cree" : "existe";
  }, "indisponible");
}

export interface LigneSuivi {
  autofactureNumero: string;
  messageId: number | null;
  annonceAt: Date | null;
  rappelJ3At: Date | null;
  rappelJ5At: Date | null;
  rappelJ0At: Date | null;
  payeAt: Date | null;
}

/** Lit les lignes de suivi (toutes si `numeros` est absent) ; table absente (P2021) → liste vide ; autre erreur relancée. */
export async function lireSuivis(numeros?: string[]): Promise<LigneSuivi[]> {
  if (numeros !== undefined && numeros.length === 0) return [];
  try {
    return await prisma.apporteurPaiementTelegram.findMany({
      where: numeros === undefined ? {} : { autofactureNumero: { in: numeros } },
      select: {
        autofactureNumero: true,
        messageId: true,
        annonceAt: true,
        rappelJ3At: true,
        rappelJ5At: true,
        rappelJ0At: true,
        payeAt: true,
      },
    });
  } catch (err) {
    if ((err as { code?: unknown })?.code === "P2021") return [];
    throw err;
  }
}

/**
 * Numéros d'autofactures dont le paiement a été noté PAR Telegram (`payeVia = "telegram"`, `payeAt` posé).
 * UNE requête groupée, lecture seule ; table absente (P2021) → ensemble vide ; autre erreur relancée.
 */
export async function lirePayesViaTelegram(numeros: readonly string[]): Promise<Set<string>> {
  const uniques = [...new Set(numeros)];
  if (uniques.length === 0) return new Set();
  try {
    const lignes = await prisma.apporteurPaiementTelegram.findMany({
      where: { autofactureNumero: { in: uniques }, payeVia: "telegram", payeAt: { not: null } },
      select: { autofactureNumero: true },
    });
    return new Set(lignes.map((l) => l.autofactureNumero));
  } catch (err) {
    if (absente(err)) return new Set();
    throw err;
  }
}

/**
 * Réserve l'annonce AVANT l'envoi : `true` pour un seul appelant (annonce non encore réservée, pas payée),
 * `false` si elle est déjà prise (ou table absente).
 */
export async function reserverAnnonce(numero: string, now: Date): Promise<boolean> {
  return tolerant(async () => {
    const r = await prisma.apporteurPaiementTelegram.updateMany({
      where: { autofactureNumero: numero, annonceAt: null, payeAt: null },
      data: { annonceAt: now },
    });
    return r.count === 1;
  }, false);
}

/** Libère l'annonce dont l'envoi a échoué (annonce et identifiant de message remis à vide). */
export async function libererAnnonce(numero: string): Promise<void> {
  await tolerant(async () => {
    await prisma.apporteurPaiementTelegram.updateMany({
      where: { autofactureNumero: numero },
      data: { annonceAt: null, messageId: null },
    });
  }, undefined);
}

/** Note le message posté (identifiant Telegram) et l'instant de l'annonce. */
export async function noterAnnonce(numero: string, messageId: number, now: Date): Promise<boolean> {
  return tolerant(async () => {
    const r = await prisma.apporteurPaiementTelegram.updateMany({
      where: { autofactureNumero: numero },
      data: { messageId, annonceAt: now },
    });
    return r.count === 1;
  }, false);
}

/** Réserve un rappel AVANT l'envoi : `true` pour un seul appelant, `false` s'il est déjà pris (ou table absente). */
export async function reserverRappel(
  numero: string,
  palier: PalierRappel,
  now: Date,
): Promise<boolean> {
  const col = COLONNE_RAPPEL[palier];
  return tolerant(async () => {
    const r = await prisma.apporteurPaiementTelegram.updateMany({
      where: { autofactureNumero: numero, [col]: null, payeAt: null },
      data: { [col]: now },
    });
    return r.count === 1;
  }, false);
}

/** Libère un rappel dont l'envoi a échoué, pour qu'un prochain passage le retente. */
export async function libererRappel(numero: string, palier: PalierRappel): Promise<void> {
  const col = COLONNE_RAPPEL[palier];
  await tolerant(async () => {
    await prisma.apporteurPaiementTelegram.updateMany({
      where: { autofactureNumero: numero },
      data: { [col]: null },
    });
  }, undefined);
}

/**
 * Rouvre le suivi d'un numéro : paiement, annonce et trois rappels remis à vide, pour que le rattrapage
 * réannonce le complément restant à virer (versement partiel, suspension levée). Table absente : sans effet.
 * Avec `payeAtLu`, la réouverture est conditionnelle à ce `payeAt` exact (lu par l'appelant) : `false` si la
 * ligne a changé entre-temps (soldée, déjà rouverte) ou si rien n'a été touché.
 */
export async function rouvrirSuivi(numero: string, payeAtLu?: Date | null): Promise<boolean> {
  return tolerant(async () => {
    const r = await prisma.apporteurPaiementTelegram.updateMany({
      where: { autofactureNumero: numero, ...(payeAtLu ? { payeAt: payeAtLu } : {}) },
      data: {
        annonceAt: null,
        rappelJ3At: null,
        rappelJ5At: null,
        rappelJ0At: null,
        payeAt: null,
        payeVia: null,
        payeParAdminId: null,
      },
    });
    return r.count > 0;
  }, false);
}

/**
 * Note le paiement, une seule fois : `false` s'il était déjà noté (ou table absente).
 *
 * `payeAt` n'est posé que si le numéro n'est PLUS dans `lireVirementsAFaire`. Versement partiel (ligne
 * suspendue qui reste à virer) : le numéro y est encore ; le suivi est alors remis à vide (annonce, rappels,
 * paiement) pour que le reste soit réannoncé, et `false` est rendu (rien n'est « payé »).
 */
export async function noterPaye(
  numero: string,
  e: {
    via: CanalPaiement;
    adminId: string | null;
    now: Date;
    /** Liste des virements à faire DÉJÀ lue par l'appelant (évite une seconde lecture lourde). */
    aVirer?: ReadonlyArray<{ numero: string }>;
  },
): Promise<boolean> {
  return tolerant(async () => {
    let liste = e.aVirer;
    if (!liste) {
      // Import dynamique : `facturation` importe ce module (annonce, console) ; un import statique ferait un cycle.
      const { lireVirementsAFaire } = await import("../facturation");
      liste = await lireVirementsAFaire();
    }
    if (liste.some((v) => v.numero === numero)) {
      await rouvrirSuivi(numero);
      return false;
    }
    const r = await prisma.apporteurPaiementTelegram.updateMany({
      where: { autofactureNumero: numero, payeAt: null },
      data: { payeAt: e.now, payeVia: e.via, payeParAdminId: e.adminId },
    });
    if (r.count === 1) return true;
    // Déjà `payeAt` posé (ex. : rouvert à tort par un passage de rappels concurrent) : seul `payeAt` est
    // réécrit (le plus récent), pour qu'une réouverture conditionnelle sur l'ancien `payeAt` échoue. La
    // trace du premier payeur (canal, administrateur) n'est jamais écrasée par un second paiement noté.
    // ⚠️ Conséquence : après un second paiement, `payeAt` est la date du DERNIER geste alors que `payeVia` et
    // `payeParAdminId` décrivent le PREMIER ; `payeAt` n'est donc plus attribuable à `payeVia` (aucune migration,
    // aucun journal propre au suivi). La pastille « Payé via Telegram » reste vraie : le premier paiement l'était.
    await prisma.apporteurPaiementTelegram.updateMany({
      where: { autofactureNumero: numero, payeAt: { not: null } },
      data: { payeAt: e.now },
    });
    return false;
  }, false);
}

/** Enregistre un jeton (par son empreinte). Un doublon d'empreinte est ignoré. */
export async function creerJeton(e: {
  empreinte: string;
  action: string;
  numero: string;
  telegramUserId: string | null;
  montantCents: number;
  expireAt: Date;
}): Promise<"cree" | "indisponible"> {
  return tolerant<"cree" | "indisponible">(async () => {
    await prisma.apporteurPaiementTelegramJeton.createMany({
      data: {
        empreinte: e.empreinte,
        action: e.action,
        autofactureNumero: e.numero,
        telegramUserId: e.telegramUserId,
        montantCents: e.montantCents,
        expireAt: e.expireAt,
      },
      skipDuplicates: true,
    });
    return "cree";
  }, "indisponible");
}

/** Consomme un jeton : `true` pour un seul appelant, tant qu'il n'est ni consommé ni expiré. */
export async function consommerJeton(empreinte: string, now: Date): Promise<boolean> {
  return tolerant(async () => {
    const r = await prisma.apporteurPaiementTelegramJeton.updateMany({
      where: { empreinte, consommeAt: null, expireAt: { gt: now } },
      data: { consommeAt: now },
    });
    return r.count === 1;
  }, false);
}
