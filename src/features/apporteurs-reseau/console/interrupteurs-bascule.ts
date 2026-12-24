/**
 * Ce que le composant client de bascule (`BasculeInterrupteurEquipe`) a le droit d'importer.
 *
 * ⛔ AUCUN import ici. Le registre voisin (`interrupteurs-registre.ts`) importe
 * `@/server/equipe/interrupteurs`, qui importe Prisma : quand le composant client y prenait une
 * seule constante, tout le client Prisma partait dans le navigateur (≈ 65 kB brotli).
 */

/** Ce que l'interrupteur touche, quand c'est sensible. */
export type NatureRisque = "argent" | "envois";

export const MESSAGE_RISQUE: Readonly<Record<NatureRisque, string>> = {
  argent:
    "Attention : cet interrupteur touche à l'argent des apporteurs (commissions, primes, paiements ou droits liés).",
  envois:
    "Attention : cet interrupteur peut faire partir des e-mails ou des messages vers des apporteurs ou leurs clients.",
};

export type EtatBasculeInterrupteur =
  { ok: true; message: string; actif: boolean } | { ok: false; error: string };
