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

import { envoyerAvecBoutons } from "@/server/notifications/channels/telegram-interactif";
import { lienConsole } from "@/server/notifications/personne";

import { jourParis } from "../autofacture-donnees";
import { lireVirementsAFaire } from "../facturation";
import { signalerErreurReseau } from "../signaler";
import { gelDe } from "../virement-compte";
import {
  creerJeton,
  creerSuiviSiAbsent,
  empreinteDuJeton,
  libererAnnonce,
  noterAnnonce,
  reserverAnnonce,
} from "./suivi";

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

/**
 * LE montant d'une autofacture à virer : celui de `lireVirementsAFaire`, c'est-à-dire le total que
 * `marquerVerse` compare à `montantAttenduCents` (net des avoirs, reprises et lignes suspendues). Source
 * unique de l'annonce, des rappels, du jeton `p:` et du texte affiché. `null` : rien à virer (réglée,
 * suspendue ou nulle) → rien à annoncer.
 */
export async function montantAVirer(numero: string, montantCents?: number): Promise<number | null> {
  // Montant déjà lu à la source par l'appelant (un passage de rattrapage lit `lireVirementsAFaire` UNE fois) :
  // inutile de relancer cette lecture lourde pour chaque numéro.
  if (montantCents !== undefined) return montantCents > 0 ? montantCents : null;
  const v = (await lireVirementsAFaire()).find((x) => x.numero === numero);
  return v && v.totalCents > 0 && !v.facturesNonCouvertes ? v.totalCents : null;
}

/**
 * Annonce une autofacture à virer. Idempotente : un seul message par autofacture, même si deux passages
 * arrivent en même temps (l'annonce est RÉSERVÉE en base avant l'envoi, libérée si l'envoi échoue).
 * Rend `true` si le message est parti (« posté »). Le montant n'est pas fourni par l'appelant : il est relu à la source (`montantAVirer`). Ne lève jamais.
 */
export async function annoncerAVirer(e: {
  apporteurId: string;
  numero: string;
  echeance: Date;
  prenomInitiale: string;
  /** Total déjà lu à la source (`v.totalCents`) ; absent : relu par `montantAVirer`. */
  montantCents?: number;
}): Promise<boolean> {
  try {
    if (!paiementTelegramActif()) return false;
    // Virement gelé : jamais « à payer » (le rattrapage annoncera après la décision).
    if (await gelDe(e.apporteurId, new Date())) return false;
    const chatId = salonPaiements();
    if (!chatId) return false;
    const montantCents = await montantAVirer(e.numero, e.montantCents);
    if (montantCents === null) return false;
    const now = new Date();
    const suivi = await creerSuiviSiAbsent({
      numero: e.numero,
      apporteurId: e.apporteurId,
      chatId,
    });
    if (suivi === "indisponible") return false;
    if (!(await reserverAnnonce(e.numero, now))) return false;
    let messageId: number | null = null;
    try {
      messageId = await posterAvecBoutons({ ...e, montantCents, entete: "💶 À payer", now });
    } finally {
      if (messageId === null) await libererAnnonce(e.numero);
    }
    if (messageId === null) return false;
    await noterAnnonce(e.numero, messageId, now);
    return true;
  } catch (err) {
    signalerErreurReseau("paiement Telegram : annonce", err);
    return false;
  }
}
