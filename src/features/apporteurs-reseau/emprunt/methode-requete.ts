/**
 * « VOIR EN TANT QUE » — la MÉTHODE HTTP de la requête, attestée par le proxy (B1 de l'audit de
 * sécurité du 2026-12-11).
 *
 * Pourquoi : le blocage par défaut et le journal `emprunt_action` reposaient sur des en-têtes que
 * le client choisit (`next-action`, `content-type`, `rsc`). Or Next traite comme Server Action TOUT
 * `POST` `multipart/form-data`, avec ou sans `next-action`, sans regarder `rsc` : un `POST`
 * multipart portant `rsc: 1` était exécuté ET classé « lecture » (ni blocage, ni journal).
 *
 * Le correctif s'appuie sur ce que le client ne choisit pas : la MÉTHODE HTTP. `src/proxy.ts`
 * écrase, sur toute requête de `/apporteur/dossier/<id>/voir-en-tant-que[/…]`, l'en-tête interne
 * `ENTETE_METHODE_EMPRUNT` avec une ATTESTATION `<MÉTHODE>.<horodatage>.<HMAC>`. Le HMAC (clé
 * dérivée d'`AUTH_SECRET`, domaine propre) empêche de forger l'en-tête sur une adresse que le proxy
 * ne verrait pas ; l'horodatage borne un éventuel rejeu à `VALIDITE_ATTESTATION_S`.
 *
 * Côté serveur, `methodeAttestee` rend la méthode, ou `null` (absente, forgée, expirée) : l'appelant
 * traite alors la requête comme une ÉCRITURE (le pire cas est un refus, jamais une écriture qui
 * passe sans trace).
 *
 * Le GET que Next fait après une action qui redirige (`createRedirectRenderResult`) est une VRAIE
 * requête HTTP : il repasse par le proxy, qui écrase l'attestation `POST` recopiée par Next.
 *
 * Module PUR, Web Crypto seulement (exécuté par le proxy) : ni `node:crypto`, ni Prisma, ni
 * `next/headers`.
 */

/** L'en-tête interne. Toujours ÉCRASÉ par le proxy : une valeur envoyée par le client est perdue. */
export const ENTETE_METHODE_EMPRUNT = "x-axion-emprunt-methode";

/** Durée de validité d'une attestation : largement plus que le rendu d'une page. */
export const VALIDITE_ATTESTATION_S = 120;

const CHEMIN_EMPRUNT = /^\/apporteur\/dossier\/[^/]+\/voir-en-tant-que(?:\/|$)/i;
const METHODE = /^[A-Z]{1,10}$/;
const ATTESTATION = /^([A-Z]{1,10})\.(\d{1,15})\.([A-Za-z0-9_-]{43})$/;
const DOMAINE = "axion-emprunt-methode:v1";

/** L'adresse est-elle celle d'un espace emprunté (`…/voir-en-tant-que[/…]`) ? */
export function estCheminEmprunt(pathname: string): boolean {
  return CHEMIN_EMPRUNT.test(pathname);
}

async function cle(): Promise<CryptoKey | null> {
  const secret = process.env["AUTH_SECRET"];
  let graine: string;
  if (secret && secret.length > 0) graine = `${DOMAINE}|${secret}`;
  else if (process.env.NODE_ENV === "production") return null;
  else graine = `${DOMAINE}|dev`;
  const brut = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(graine));
  return crypto.subtle.importKey("raw", brut, { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
    "verify",
  ]);
}

function base64url(octets: ArrayBuffer): string {
  let s = "";
  for (const o of new Uint8Array(octets)) s += String.fromCharCode(o);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function depuisBase64url(texte: string): Uint8Array<ArrayBuffer> {
  const b = atob(texte.replace(/-/g, "+").replace(/_/g, "/"));
  const octets = new Uint8Array(new ArrayBuffer(b.length));
  for (let i = 0; i < b.length; i++) octets[i] = b.charCodeAt(i);
  return octets;
}

const message = (methode: string, t: number) =>
  new TextEncoder().encode(`${DOMAINE}:${methode}:${t}`);

/** L'attestation de `methode` à l'instant donné, ou `null` (pas de secret en production). */
export async function attesterMethode(
  methode: string,
  maintenantS: number = Math.floor(Date.now() / 1000),
): Promise<string | null> {
  const m = methode.toUpperCase();
  if (!METHODE.test(m)) return null;
  const k = await cle();
  if (k === null) return null;
  const mac = await crypto.subtle.sign("HMAC", k, message(m, maintenantS));
  return `${m}.${maintenantS}.${base64url(mac)}`;
}

/**
 * La méthode attestée par le proxy, ou `null` : en-tête absent (le proxy n'est pas passé), signature
 * fausse, attestation trop ancienne ou datée du futur. Comparaison en temps constant (`verify`).
 */
export async function methodeAttestee(
  valeur: string | null | undefined,
  maintenantS: number = Math.floor(Date.now() / 1000),
): Promise<string | null> {
  if (typeof valeur !== "string" || valeur.length > 80) return null;
  const r = ATTESTATION.exec(valeur);
  if (!r) return null;
  const [, methode, horodatage, mac] = r as unknown as [string, string, string, string];
  const t = Number(horodatage);
  if (!Number.isSafeInteger(t) || t > maintenantS + 5 || maintenantS - t > VALIDITE_ATTESTATION_S) {
    return null;
  }
  const k = await cle();
  if (k === null) return null;
  const ok = await crypto.subtle.verify("HMAC", k, depuisBase64url(mac), message(methode, t));
  return ok ? methode : null;
}
