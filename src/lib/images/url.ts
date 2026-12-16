/**
 * URL signées des images. `urlImage()` ajoute `v=IMAGES_VERSION` et `s=<HMAC>` ; la clé
 * `IMAGES_SIGNATURE_CLE` est lue AU RUNTIME (jamais au chargement du module, jamais via `@/env`).
 * Sans clé, ou si la signature ne correspond pas, on rend la carte « marque » neutre : une URL
 * d'image ne peut pas faire écrire n'importe quel texte sous le logo de la marque.
 *
 * Sans `node:crypto` (module importé par des routes edge, cf. `hmac.ts`).
 * Servies par `src/app/api/og/carte/[role]/route.tsx` (lot 1a).
 */
import { IMAGES_VERSION } from "./cache";
import { egalesDureeConstante, hmacSha256 } from "./hmac";
import { estRole, type DonneesEntree, type Role } from "./regles";

/** Chemin (relatif) de la route `src/app/api/og/carte/[role]` ; l'appelant le fait précéder de l'origine du site. */
export const CHEMIN_IMAGES = "/api/og/carte";

const lireCle = (): string | undefined => {
  const cle = process.env["IMAGES_SIGNATURE_CLE"];
  return cle && cle.length >= 16 ? cle : undefined;
};

const signer = (cle: string, role: string, d: string, v: string): string =>
  Buffer.from(
    hmacSha256(new TextEncoder().encode(cle), new TextEncoder().encode(`${role}\n${d}\n${v}`)),
  ).toString("base64url");

const encoder = (donnees: unknown): string =>
  Buffer.from(JSON.stringify(donnees ?? {}), "utf8").toString("base64url");

/** Paramètres signés (`d`, `v`, `s`) d'un rôle et de ses données ; `null` sans clé de signature. */
export function parametresSignes<R extends Role>(
  role: R,
  donnees: DonneesEntree<R>,
): URLSearchParams | null {
  const cle = lireCle();
  if (!cle) return null;
  const d = encoder(donnees);
  return new URLSearchParams({ d, v: IMAGES_VERSION, s: signer(cle, role, d, IMAGES_VERSION) });
}

/** URL (relative) de l'image d'un rôle. Sans clé de signature : carte « marque » neutre. */
export function urlImage<R extends Role>(role: R, donnees: DonneesEntree<R>): string {
  const params = parametresSignes(role, donnees);
  if (!params) return `${CHEMIN_IMAGES}/marque?v=${IMAGES_VERSION}`;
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
  if (!egalesDureeConstante(signer(cle, role, d, v), s)) return neutre(versionnee);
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
