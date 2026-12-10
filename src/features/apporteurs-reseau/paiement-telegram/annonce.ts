/**
 * Annonce Telegram d'une autofacture à virer (plan PLAN-PAIEMENTS-TELEGRAM, fiche F3).
 *
 * Contenu du message : prénom + initiale, montant, numéro de pièce, date limite. JAMAIS d'IBAN (ni de fin
 * d'IBAN), de nom complet ni d'e-mail : le détail se lit dans la console (lien du bouton).
 * Contrat avec F4 : bouton « Payé » = `callback_data` `p:<jeton>`, jeton de 16 octets aléatoires en
 * base64url (22 caractères), enregistré par son empreinte seule (action « payer », 45 jours).
 *
 * Ne lève jamais. Éteint tant que `APPORTEUR_PAIEMENT_TELEGRAM_ENABLED` n'est pas « true ».
 */

import { randomBytes } from "node:crypto";

import { prisma } from "@/lib/prisma";
import { envoyerAvecBoutons } from "@/server/notifications/channels/telegram-interactif";
import { lienConsole } from "@/server/notifications/personne";

import { jourParis } from "../autofacture-donnees";
import { signalerErreurReseau } from "../signaler";
import { creerJeton, creerSuiviSiAbsent, empreinteDuJeton, noterAnnonce } from "./suivi";

const JETON_VALIDE_MS = 45 * 24 * 3600 * 1000;

export function paiementTelegramActif(): boolean {
  return process.env.APPORTEUR_PAIEMENT_TELEGRAM_ENABLED === "true";
}

export function salonPaiements(): string | undefined {
  const v = process.env.TELEGRAM_CHAT_ID_PAIEMENTS_APPORTEURS?.trim();
  return v ? v : undefined;
}

/** « 750,00 € » (espaces ordinaires). */
export function montantFr(cents: number): string {
  return (cents / 100)
    .toLocaleString("fr-FR", { style: "currency", currency: "EUR" })
    .replace(/[  ]/g, " ");
}

/** « 24/12 » (jour de Paris). */
export function jourMoisFr(d: Date): string {
  const [, m, j] = jourParis(d).split("-");
  return `${j}/${m}`;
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

/** Lit les lignes de suivi ; table absente (P2021) → liste vide ; autre erreur relancée. */
export async function lireSuivis(numeros: string[]): Promise<LigneSuivi[]> {
  if (numeros.length === 0) return [];
  try {
    return await prisma.apporteurPaiementTelegram.findMany({
      where: { autofactureNumero: { in: numeros } },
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
 * Poste un message (annonce ou rappel) avec ses deux boutons et un jeton neuf.
 * Rend l'identifiant du message, ou `null` si rien n'est parti.
 */
export async function posterAvecBoutons(e: {
  entete: string;
  apporteurId: string;
  numero: string;
  montantCents: number;
  echeance: Date;
  prenomInitiale: string;
  repondreA?: number;
  now: Date;
}): Promise<number | null> {
  const jeton = randomBytes(16).toString("base64url");
  const cree = await creerJeton({
    empreinte: empreinteDuJeton(jeton),
    action: "payer",
    numero: e.numero,
    telegramUserId: null,
    montantCents: e.montantCents,
    expireAt: new Date(e.now.getTime() + JETON_VALIDE_MS),
  });
  if (cree !== "cree") return null;
  const texte = `${e.entete} : ${e.prenomInitiale} · ${montantFr(e.montantCents)} · Facture ${e.numero} · avant le ${jourMoisFr(e.echeance)}`;
  const r = await envoyerAvecBoutons({
    texte,
    boutons: [
      [
        { texte: "✅ Payé", callbackData: `p:${jeton}` },
        { texte: "📂 Ouvrir dans la console", url: lienConsole(`apporteurs/${e.apporteurId}`) },
      ],
    ],
    ...(e.repondreA !== undefined ? { repondreA: e.repondreA } : {}),
  });
  return r.ok && r.messageId !== undefined ? r.messageId : null;
}

/** Annonce une autofacture à virer. Idempotente : un seul message par autofacture. Ne lève jamais. */
export async function annoncerAVirer(e: {
  apporteurId: string;
  numero: string;
  montantCents: number;
  echeance: Date;
  prenomInitiale: string;
}): Promise<void> {
  try {
    if (!paiementTelegramActif()) return;
    const chatId = salonPaiements();
    if (!chatId) return;
    const now = new Date();
    const suivi = await creerSuiviSiAbsent({
      numero: e.numero,
      apporteurId: e.apporteurId,
      chatId,
    });
    if (suivi === "indisponible") return;
    const [ligne] = await lireSuivis([e.numero]);
    if (!ligne || ligne.annonceAt || ligne.payeAt) return;
    const messageId = await posterAvecBoutons({ ...e, entete: "💶 À payer", now });
    if (messageId === null) return;
    await noterAnnonce(e.numero, messageId, now);
  } catch (err) {
    signalerErreurReseau("paiement Telegram : annonce", err);
  }
}
