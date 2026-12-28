/**
 * Interrupteur des e-mails 2027, par famille (lot E0, plan PLAN-CODE-EMAILS-PDF § 3.1).
 *
 * TOUT est « v2027 » : les huit familles sont en service (accord nommé du dirigeant du 28/12/2026,
 * décision D8, lot EB). Retour en arrière d'UNE famille : remettre sa ligne à « ancienne » dans CE
 * fichier, jamais ailleurs ; les sept autres ne bougent pas. L'ancien châssis (`_layout.tsx`) reste
 * donc en place, et sert aussi aux noms d'envoi inconnus du classement.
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

/** Une ligne par famille, chacune réversible seule. */
export const EMAILS_2027 = {
  transactionnel: "v2027",
  "rendez-vous": "v2027",
  formation: "v2027",
  facturation: "v2027",
  apporteurs: "v2027",
  equipe: "v2027",
  alertes: "v2027",
  informatif: "v2027",
} as const satisfies Record<FamilleEmail2027, ChoixChassis>;
