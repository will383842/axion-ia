/**
 * Signature de l'envoi « réseau apporteur » (lot V2-23). Module PUR : le secret et
 * le `kid` sont reçus en paramètres, jamais lus dans l'environnement ni
 * journalisés. Appelants : `reseau-apporteur.ts` (V2-24),
 * `reseau-declaration.ts`, `reseau-indicateurs.ts`, `reseau-dementi.ts`,
 * `reseau-complement.ts` et `reseau-transmission.ts`.
 *
 * Liste FERMÉE de routes (chemin signé et préfixe de la clé d'idempotence).
 *
 * Chaîne signée : `<ts>.POST <chemin>.<clé d'idempotence>.<corps exact>`.
 */

import { createHash, createHmac } from "node:crypto";

export const CHEMIN_RESEAU_SYNCHRO = "/api/internal/partners/v1/reseau-apporteur-synchro";

export const CHEMIN_RESEAU_DECLARATION = "/api/internal/partners/v1/reseau-apporteur-declaration";

export const CHEMIN_RESEAU_INDICATEURS = "/api/internal/partners/v1/reseau-apporteur-indicateurs";

export const CHEMIN_RESEAU_DEMENTI = "/api/internal/partners/v1/reseau-apporteur-dementi";

export const CHEMIN_RESEAU_COMPLEMENT = "/api/internal/partners/v1/reseau-complement-entreprise";
export const CHEMIN_RESEAU_TRANSMISSION = "/api/internal/partners/v1/reseau-enrichissement-contact";

const PREFIXES_DE_CLE = {
  [CHEMIN_RESEAU_SYNCHRO]: "site-ra:",
  [CHEMIN_RESEAU_DECLARATION]: "site-rd:",
  [CHEMIN_RESEAU_INDICATEURS]: "site-ri:",
  [CHEMIN_RESEAU_DEMENTI]: "site-rdm:",
  [CHEMIN_RESEAU_COMPLEMENT]: "site-rc:",
  [CHEMIN_RESEAU_TRANSMISSION]: "site-re:",
} as const;

export type CheminReseau = keyof typeof PREFIXES_DE_CLE;

export function cleIdempotence(id: string, corps: string): string {
  const empreinte = createHash("sha256").update(corps, "utf8").digest("hex").slice(0, 32);
  return `site-ra:${id}:${empreinte}`;
}

export function signatureReseau(
  secret: string,
  ts: string,
  cle: string,
  corps: string,
  chemin: CheminReseau = CHEMIN_RESEAU_SYNCHRO,
): string {
  if (!secret) throw new Error("[crm-reseau] secret de signature vide");
  // Des chiffres seuls : sans point dans `ts`, la découpe de la chaîne reste sans ambiguïté.
  if (!/^[0-9]{1,20}$/.test(ts)) throw new Error("[crm-reseau] horodatage de signature invalide");
  if (!Object.hasOwn(PREFIXES_DE_CLE, chemin) || !cle.startsWith(PREFIXES_DE_CLE[chemin]))
    throw new Error("[crm-reseau] route ou clé de signature refusée");
  return createHmac("sha256", secret)
    .update(`${ts}.POST ${chemin}.${cle}.${corps}`, "utf8")
    .digest("hex");
}

export function entetesReseau({
  secret,
  kid,
  cle,
  corps,
  maintenant,
  chemin,
}: {
  secret: string;
  kid: string;
  cle: string;
  corps: string;
  maintenant: Date;
  chemin?: CheminReseau;
}): Record<
  "X-Partners-Timestamp" | "X-Partners-Kid" | "X-Partners-Signature" | "Idempotency-Key",
  string
> {
  const ts = Math.floor(maintenant.getTime() / 1000).toString();
  return {
    "X-Partners-Timestamp": ts,
    "X-Partners-Kid": kid,
    "X-Partners-Signature": signatureReseau(secret, ts, cle, corps, chemin),
    "Idempotency-Key": cle,
  };
}
