// Jeton d'aperçu signé d'une fiche collaborateur (contrôle du rendu avant la première publication).
// Module PUR (node:crypto seul). Jeton = `<échéance en secondes>.<HMAC-SHA256 hex>` sur `<id fiche>:<échéance>`.
// Clé dérivée de `AUTH_SECRET` (déjà exigé en production) : aucune variable nouvelle. Sans secret exploitable
// (absent ou < 32 caractères), on ne signe pas et on ne valide rien : l'appelant se replie proprement.
import { createHmac, timingSafeEqual } from "node:crypto";

export const DUREE_JETON_APERCU_MS = 10 * 60 * 1000;
const DOMAINE = "axion-ia:equipe-apercu:v1";

function cle(): Buffer | null {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) return null;
  return createHmac("sha256", secret).update(DOMAINE).digest();
}

function signer(k: Buffer, id: string, echeance: string): string {
  return createHmac("sha256", k).update(`${id}:${echeance}`).digest("hex");
}

/** Jeton valable `DUREE_JETON_APERCU_MS` pour CETTE fiche ; `null` si aucun secret exploitable. */
export function creerJetonApercu(id: string, maintenant: number = Date.now()): string | null {
  const k = cle();
  if (!k || !id) return null;
  const echeance = String(Math.floor((maintenant + DUREE_JETON_APERCU_MS) / 1000));
  return `${echeance}.${signer(k, id, echeance)}`;
}

/** Vrai seulement si le jeton est bien formé, signé pour `id`, et non échu. Comparaison en temps constant. */
export function jetonApercuValide(
  id: string,
  jeton: string | undefined | null,
  maintenant: number = Date.now(),
): boolean {
  const k = cle();
  if (!k || !id || typeof jeton !== "string") return false;
  const m = /^(\d{1,12})\.([0-9a-f]{64})$/.exec(jeton);
  if (!m) return false;
  const [, echeance, signature] = m as unknown as [string, string, string];
  const attendu = Buffer.from(signer(k, id, echeance), "hex");
  const recu = Buffer.from(signature, "hex");
  if (attendu.length !== recu.length || !timingSafeEqual(attendu, recu)) return false;
  return Number(echeance) * 1000 > maintenant;
}
