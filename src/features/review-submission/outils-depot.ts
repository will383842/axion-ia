// Outils communs aux dépôts d'avis (clients ET collaborateurs) : photo, contrainte unique,
// invitation déjà consommée. Aucun accès à une table d'avis : ce module peut être importé par
// les deux familles sans les mélanger.

import { hashIp } from "@/lib/security/ip-hash";

export const PHOTO_MAX_BYTES = 5 * 1024 * 1024; // 5 Mo

/** Marques ISO-BMFF acceptées pour une photo : HEIC (iPhone), HEIX, MIF1 (HEIF générique), AVIF. */
export const MARQUES_PHOTO_HEIF = ["heic", "heix", "mif1", "avif"] as const;

/** Vrai si les 12 premiers octets sont « ftyp » + l'une des marques ci-dessus (jamais MP4 & co). */
export function estPhotoHeif(entete: Uint8Array): boolean {
  if (entete.length < 12) return false;
  const lit = (a: number, b: number) => String.fromCharCode(...Array.from(entete.subarray(a, b)));
  if (lit(4, 8) !== "ftyp") return false;
  return (MARQUES_PHOTO_HEIF as readonly string[]).includes(lit(8, 12));
}

/** Validation photo (facultative) : taille + magic-bytes JPEG/PNG/WebP/HEIC/AVIF. */
export function validatePhoto(file: File, buf: Buffer): string | null {
  if (file.size > PHOTO_MAX_BYTES) return "La photo est trop lourde (5 Mo au plus).";
  const s = buf.subarray(0, 12);
  const isJpg = s[0] === 0xff && s[1] === 0xd8 && s[2] === 0xff;
  const isPng = s[0] === 0x89 && s[1] === 0x50 && s[2] === 0x4e && s[3] === 0x47;
  const isWebp =
    s[0] === 0x52 &&
    s[1] === 0x49 &&
    s[2] === 0x46 &&
    s[3] === 0x46 &&
    s[8] === 0x57 &&
    s[9] === 0x45 &&
    s[10] === 0x42 &&
    s[11] === 0x50;
  const isHeif = estPhotoHeif(s);
  if (!isJpg && !isPng && !isWebp && !isHeif)
    return "Ce format de photo n'est pas accepté (JPG, PNG, WebP, HEIC ou AVIF).";
  return null;
}

/** Violation de contrainte unique (P2002) ; `cible` : le nom de la colonne visée, s'il est connu. */
export function violationUnique(e: unknown, cible?: string): boolean {
  if (typeof e !== "object" || e === null || (e as { code?: string }).code !== "P2002")
    return false;
  if (!cible) return true;
  const t = (e as { meta?: { target?: unknown } }).meta?.target;
  return Array.isArray(t) ? t.includes(cible) : String(t ?? "").includes(cible);
}

export class InvitationDejaUtilisee extends Error {
  constructor() {
    super("invitation déjà utilisée");
  }
}

/** Hash IP tolérant : ne bloque JAMAIS le dépôt si IP_HASH_SALT manque. */
export function safeHashIp(ip: string): string | null {
  try {
    return hashIp(ip);
  } catch {
    return null;
  }
}
