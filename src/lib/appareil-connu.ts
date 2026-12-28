/**
 * APPAREIL CONNU de la console : un cookie signé PAR COMPTE, posé après une connexion réussie.
 *
 * Il n'ouvre AUCUNE session et ne remplace ni le mot de passe ni le second code. Il sert à
 * choisir le compteur d'essais (`cleConnexionCompte`) et à dire si une connexion vient d'un
 * appareil déjà vu. Illisible, expiré ou d'un autre compte : l'appareil est « inconnu ».
 *
 * Aucune fonction ne lève : une erreur ici ne doit jamais empêcher une connexion.
 */
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const PREFIXE_COOKIE = "axion_appareil_";

/** 180 jours, renouvelés à chaque connexion réussie. */
export const DUREE_APPAREIL_S = 180 * 24 * 60 * 60;

/** Écart d'horloge toléré pour une date de pose dans le futur. */
const AVANCE_TOLEREE_MS = 60_000;

const MOTIF = /^([0-9a-f]{32})\.([0-9a-f]{32})\.(\d{1,15})\.([0-9a-f]{64})$/;

function hmac(usage: "adresse" | "cookie" | "nom", texte: string): string | null {
  const secret = process.env.AUTH_SECRET;
  if (!secret) return null;
  return createHmac("sha256", secret).update(`appareil-connu:${usage}:${texte}`).digest("hex");
}

/** Empreinte d'une adresse de connexion, sans tenir compte de la casse. `null` sans secret. */
export function empreinteAdresse(email: string): string | null {
  return hmac("adresse", email.toLowerCase())?.slice(0, 32) ?? null;
}

/**
 * Nom du cookie de ce compte : un condensé à clé, sans donnée personnelle. Deux comptes sur un même
 * navigateur ont chacun le leur. `null` sans secret.
 */
export function nomCookieAppareil(email: string): string | null {
  const condense = hmac("nom", email.toLowerCase());
  return condense ? `${PREFIXE_COOKIE}${condense.slice(0, 16)}` : null;
}

/** Valeur du cookie. `id` : identifiant déjà connu à garder, sinon un nouveau est tiré. */
export function nouvelleValeurAppareil(
  email: string,
  id: string | null,
  maintenant: number,
): string | null {
  const empreinte = empreinteAdresse(email);
  if (!empreinte) return null;
  const corps = `${empreinte}.${id ?? randomBytes(16).toString("hex")}.${maintenant}`;
  const signature = hmac("cookie", corps);
  return signature ? `${corps}.${signature}` : null;
}

/** Identifiant de l'appareil s'il est connu POUR CE COMPTE, sinon `null`. */
export function idAppareilConnu(
  enteteCookie: string | null | undefined,
  email: string,
  maintenant: number,
): string | null {
  const nom = nomCookieAppareil(email);
  if (!nom) return null;
  const brut = enteteCookie
    ?.split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${nom}=`))
    ?.slice(nom.length + 1);
  const champs = MOTIF.exec(brut ?? "");
  if (!champs) return null;
  const [, empreinte, id, date, signature] = champs as unknown as [
    string,
    string,
    string,
    string,
    string,
  ];
  const attendue = hmac("cookie", `${empreinte}.${id}.${date}`);
  if (!attendue || !timingSafeEqual(Buffer.from(attendue), Buffer.from(signature))) return null;
  if (empreinte !== empreinteAdresse(email)) return null;
  const age = maintenant - Number(date);
  return age >= -AVANCE_TOLEREE_MS && age <= DUREE_APPAREIL_S * 1000 ? id : null;
}

export function optionsCookieAppareil() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: DUREE_APPAREIL_S,
  };
}
