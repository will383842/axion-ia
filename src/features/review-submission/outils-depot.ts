// Outils communs aux dépôts d'avis (clients ET collaborateurs) : photo, contrainte unique,
// invitation déjà consommée. Aucun accès à une table d'avis : ce module peut être importé par
// les deux familles sans les mélanger.

import { hashIp } from "@/lib/security/ip-hash";

export const PHOTO_MAX_BYTES = 5 * 1024 * 1024; // 5 Mo

/** Validation photo (facultative) : taille + magic-bytes JPEG/PNG/WebP/HEIC. */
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
  const isHeif = s[4] === 0x66 && s[5] === 0x74 && s[6] === 0x79 && s[7] === 0x70;
  if (!isJpg && !isPng && !isWebp && !isHeif)
    return "Ce format de photo n'est pas accepté (JPG, PNG, WebP ou HEIC).";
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
