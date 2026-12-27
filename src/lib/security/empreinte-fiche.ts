/**
 * Empreinte d'une FICHE (`Trainer:<id>`, `Trainee:<id>`…) : la personne effacée reste reconnue même
 * si elle change d'adresse, sans garder d'identifiant lisible. Même secret et même refus de la clé de
 * développement en production que `email-hash.ts`, domaine séparé.
 */

import { createHmac } from "node:crypto";

import { secretEmpreinte } from "./empreinte-secret";

const DOMAIN = "fiche-interdite-v1";
const DEFAULT_DEV_KEY = "axion-ia-dev-only-do-not-use-in-prod";

export function empreinteFiche(type: string, id: string): string {
  const key = secretEmpreinte() ?? DEFAULT_DEV_KEY;
  if (key === DEFAULT_DEV_KEY && process.env.NODE_ENV === "production") {
    throw new Error("PII_EMPREINTE_SECRET / clé de chiffrement PII manquant en production.");
  }
  return createHmac("sha256", key).update(`${DOMAIN}:${type}:${id}`).digest("hex");
}
