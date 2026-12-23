/**
 * Signature de l'envoi « réseau apporteur » (lot V2-23). Module PUR : le secret et
 * le `kid` sont reçus en paramètres, jamais lus dans l'environnement ni
 * journalisés. Seul appelant : `reseau-apporteur.ts` (V2-24).
 *
 * Chaîne signée : `<ts>.POST <chemin>.<clé d'idempotence>.<corps exact>`.
 */

import { createHash, createHmac } from "node:crypto";

export const CHEMIN_RESEAU_SYNCHRO = "/api/internal/partners/v1/reseau-apporteur-synchro";

export function cleIdempotence(id: string, corps: string): string {
  const empreinte = createHash("sha256").update(corps, "utf8").digest("hex").slice(0, 32);
  return `site-ra:${id}:${empreinte}`;
}

export function signatureReseau(secret: string, ts: string, cle: string, corps: string): string {
  if (!secret) throw new Error("[crm-reseau] secret de signature vide");
  // Des chiffres seuls : sans point dans `ts`, la découpe de la chaîne reste sans ambiguïté.
  if (!/^[0-9]{1,20}$/.test(ts)) throw new Error("[crm-reseau] horodatage de signature invalide");
  return createHmac("sha256", secret)
    .update(`${ts}.POST ${CHEMIN_RESEAU_SYNCHRO}.${cle}.${corps}`, "utf8")
    .digest("hex");
}

export function entetesReseau({
  secret,
  kid,
  cle,
  corps,
  maintenant,
}: {
  secret: string;
  kid: string;
  cle: string;
  corps: string;
  maintenant: Date;
}): Record<
  "X-Partners-Timestamp" | "X-Partners-Kid" | "X-Partners-Signature" | "Idempotency-Key",
  string
> {
  const ts = Math.floor(maintenant.getTime() / 1000).toString();
  return {
    "X-Partners-Timestamp": ts,
    "X-Partners-Kid": kid,
    "X-Partners-Signature": signatureReseau(secret, ts, cle, corps),
    "Idempotency-Key": cle,
  };
}
