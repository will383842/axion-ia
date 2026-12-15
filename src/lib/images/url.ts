/**
 * URL signées des images. `urlImage()` ajoute `v=IMAGES_VERSION` et `s=<HMAC>` ; la clé
 * `IMAGES_SIGNATURE_CLE` est lue AU RUNTIME (jamais au chargement du module, jamais via `@/env`).
 * Sans clé, ou si la signature ne correspond pas, on rend la carte « marque » neutre : une URL
 * d'image ne peut pas faire écrire n'importe quel texte sous le logo de la marque.
 *
 * Servies par `src/app/api/og/carte/[role]/route.tsx` (lot 1a).
 */
import { createHmac, timingSafeEqual } from "node:crypto";

import { IMAGES_VERSION } from "./cache";
import { estRole, type DonneesEntree, type Role } from "./regles";

/** Chemin (relatif) de la route `src/app/api/og/carte/[role]` ; l'appelant le fait précéder de l'origine du site. */
export const CHEMIN_IMAGES = "/api/og/carte";

const lireCle = (): string | undefined => {
  const cle = process.env["IMAGES_SIGNATURE_CLE"];
  return cle && cle.length >= 16 ? cle : undefined;
};

const signer = (cle: string, role: string, d: string, v: string): string =>
  createHmac("sha256", cle).update(`${role}\n${d}\n${v}`).digest("base64url");

const encoder = (donnees: unknown): string =>
  Buffer.from(JSON.stringify(donnees ?? {}), "utf8").toString("base64url");

/** URL (relative) de l'image d'un rôle. Sans clé de signature : carte « marque » neutre. */
export function urlImage<R extends Role>(role: R, donnees: DonneesEntree<R>): string {
  const cle = lireCle();
  if (!cle) return `${CHEMIN_IMAGES}/marque?v=${IMAGES_VERSION}`;
  const d = encoder(donnees);
  const params = new URLSearchParams({
    d,
    v: IMAGES_VERSION,
    s: signer(cle, role, d, IMAGES_VERSION),
  });
  return `${CHEMIN_IMAGES}/${role}?${params.toString()}`;
}

export interface ParametresImage {
  role: Role;
  donnees: unknown;
  /** Vrai si l'URL porte la version courante (cache immuable). */
  versionnee: boolean;
  /** Vrai si la carte demandée a été remplacée par la carte « marque » neutre. */
  repli: boolean;
}

/** Relit une URL : rôle et données si la signature est valide, sinon la carte « marque » neutre. */
export function lireUrlImage(role: string, params: URLSearchParams): ParametresImage {
  const neutre = (versionnee: boolean): ParametresImage => ({
    role: "marque",
    donnees: {},
    versionnee,
    repli: true,
  });
  const v = params.get("v") ?? "";
  const versionnee = v === IMAGES_VERSION;
  const cle = lireCle();
  const d = params.get("d");
  const s = params.get("s");
  if (!estRole(role)) return neutre(versionnee);
  if (role === "marque" && !d) return { role, donnees: {}, versionnee, repli: false };
  if (!cle || !d || !s) return neutre(versionnee);
  const attendu = Buffer.from(signer(cle, role, d, v));
  const recu = Buffer.from(s);
  if (attendu.length !== recu.length || !timingSafeEqual(attendu, recu)) return neutre(versionnee);
  try {
    return {
      role,
      donnees: JSON.parse(Buffer.from(d, "base64url").toString("utf8")),
      versionnee,
      repli: false,
    };
  } catch {
    return neutre(versionnee);
  }
}
