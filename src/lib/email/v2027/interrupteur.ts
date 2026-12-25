/**
 * Interrupteur des e-mails 2027, par famille (lot E0, plan PLAN-CODE-EMAILS-PDF § 3.1).
 *
 * TOUT est « ancienne » : un destinataire ne voit AUCUN changement tant que Williams n'a pas dit oui
 * par écrit (décision D8). La bascule d'une famille (lot EB) est une PR d'une ligne dans CE fichier,
 * jamais ailleurs. Retour en arrière = la PR inverse.
 *
 * ⚠️ Le rendu se fait dans le WORKER (`email-worker.ts` → `renderEmailTemplate`) : une bascule prend
 * effet au déploiement du worker, pas de l'application (AGENTS.md, fenêtre app/worker). La console
 * (aperçu) est servie par l'application : pendant la fenêtre, aperçu et envoi peuvent différer.
 *
 * Module PUR, sans aucun import : il est lu par le worker.
 */

export const FAMILLES_EMAIL_2027 = [
  "transactionnel",
  "rendez-vous",
  "formation",
  "facturation",
  "apporteurs",
  "equipe",
  "alertes",
  "informatif",
] as const;

/** Les huit familles des maquettes 01 à 08 (`31-emails/maquettes/`). */
export type FamilleEmail2027 = (typeof FAMILLES_EMAIL_2027)[number];

/** Le châssis qui habille une famille. */
export type ChoixChassis = "ancienne" | "v2027";

export const EMAILS_2027 = {
  transactionnel: "ancienne",
  "rendez-vous": "ancienne",
  formation: "ancienne",
  facturation: "ancienne",
  apporteurs: "ancienne",
  equipe: "ancienne",
  alertes: "ancienne",
  informatif: "ancienne",
} as const satisfies Record<FamilleEmail2027, ChoixChassis>;
