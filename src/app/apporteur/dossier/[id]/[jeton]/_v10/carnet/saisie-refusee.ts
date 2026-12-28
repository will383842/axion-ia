/**
 * La saisie d'un ajout refusé, gardée deux minutes dans un cookie lisible du seul serveur, CHIFFRÉE
 * (noms et coordonnées), et liée à l'apporteur. Sans elle, les huit champs se videraient au refus.
 */

import { decryptPii, encryptPii } from "@/lib/pii-crypto";

export const COOKIE_SAISIE_CARNET = "carnet_saisie";
export const COOKIE_SAISIE_SECONDES = 120;

const CHAMPS = [
  "entreprise",
  "ville",
  "numero",
  "prenom",
  "nom",
  "fonction",
  "email",
  "telephone",
] as const;

export type SaisieRefusee = Partial<Record<(typeof CHAMPS)[number], string>>;

export function scellerSaisie(apporteurId: string, saisie: SaisieRefusee): string {
  // Bornée : un cookie trop gros serait refusé par le navigateur.
  const champs = Object.fromEntries(CHAMPS.map((c) => [c, (saisie[c] ?? "").slice(0, 200)]));
  return encryptPii(JSON.stringify({ apporteurId, champs }));
}

/** `null` : absente, abîmée, ou d'un autre apporteur. */
export function ouvrirSaisie(apporteurId: string, brut: string | undefined): SaisieRefusee | null {
  if (!brut) return null;
  try {
    const lu = JSON.parse(decryptPii(brut) ?? "") as {
      apporteurId?: unknown;
      champs?: SaisieRefusee;
    };
    return lu.apporteurId === apporteurId && lu.champs ? lu.champs : null;
  } catch {
    return null;
  }
}
