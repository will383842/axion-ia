/**
 * Console apporteurs — message de retour porté par l'adresse (recette 99, N2).
 *
 * Les actions sans JavaScript client reviennent sur la page avec `?retour=` ou `?erreur=`. Le texte
 * étant libre, un lien fabriqué pouvait faire dire n'importe quoi à la console. L'action SCELLE
 * désormais son message (HMAC sur `AUTH_SECRET`, clé comprise : une erreur ne se rejoue pas en
 * succès) et la page n'affiche que ce qu'elle reconnaît.
 */
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

// Sans secret (essais, build) : un secret de processus, jamais une valeur devinable.
const DE_SECOURS = randomBytes(32).toString("hex");

export type CleMessage = "retour" | "erreur" | "retrait" | "retraitErreur";

function sceau(cle: CleMessage, message: string): string {
  return createHmac("sha256", process.env.AUTH_SECRET || DE_SECOURS)
    .update(`message-console\n${cle}\n${message}`)
    .digest("base64url")
    .slice(0, 22);
}

/** La requête à écrire dans la redirection : le message et son sceau. */
export function requeteScellee(cle: CleMessage, message: string): string {
  return `${cle}=${encodeURIComponent(message)}&sceau=${sceau(cle, message)}`;
}

/** Le message, seulement si le sceau est le sien ; sinon rien (lien fabriqué ou modifié). */
export function messageScelle(
  cle: CleMessage,
  message: string | undefined,
  recu: string | undefined,
): string | undefined {
  if (!message || !recu) return undefined;
  const attendu = Buffer.from(sceau(cle, message));
  const donne = Buffer.from(recu);
  return attendu.length === donne.length && timingSafeEqual(attendu, donne) ? message : undefined;
}
