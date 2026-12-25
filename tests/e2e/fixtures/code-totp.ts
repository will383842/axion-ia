// Code TOTP des comptes d'administration de test (secret fictif de la source unique).
//
// Le serveur accepte la fenêtre courante ± 1. Un code déjà consommé par un autre worker peut être
// refusé (anti-rejeu) : l'appelant essaie la fenêtre précédente, la courante, la suivante, puis
// attend la fenêtre suivante.

import { generateSync } from "otplib";

import { ADMIN_DEV_TOTP_SECRET } from "../../../prisma/seeds/identifiants-admin-dev";

export const PERIODE_TOTP_S = 30;
/** Essais au plus par compte et par connexion. */
export const ESSAIS_TOTP_MAX = 10;

/** Code du secret fictif pour la fenêtre décalée de `decalage` (-1, 0, +1) par rapport à `maintenantMs`. */
export function codeTotp(decalage: number, maintenantMs: number = Date.now()): string {
  const epoch = Math.floor(maintenantMs / 1000) + decalage * PERIODE_TOTP_S;
  return generateSync({ secret: ADMIN_DEV_TOTP_SECRET, epoch });
}

/** Millisecondes jusqu'au début de la fenêtre suivante (+ 1 s de marge). */
export function msAvantFenetreSuivante(maintenantMs: number = Date.now()): number {
  const periodeMs = PERIODE_TOTP_S * 1000;
  return periodeMs - (maintenantMs % periodeMs) + 1000;
}

/**
 * Ordre d'essai pour le n-ième essai (à partir de 0) : précédente, courante, suivante, puis
 * on attend la fenêtre suivante et on recommence. Rend le décalage à utiliser et s'il faut attendre avant.
 */
export function planEssai(essai: number): { decalage: number; attendreFenetre: boolean } {
  const rang = essai % 3;
  return { decalage: rang - 1, attendreFenetre: essai > 0 && rang === 0 };
}
