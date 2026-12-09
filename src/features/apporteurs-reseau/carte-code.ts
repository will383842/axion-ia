import "server-only";
import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { SITE_URL } from "@/lib/site-url";

/**
 * Code court et aléatoire du QR de la carte de visite d'un apporteur (`/c/<code>`).
 *
 * Un code par apporteur, stable à vie, jamais supprimé ni réattribué. Il n'est dérivé ni de l'id, ni du nom,
 * ni de l'e-mail, ni d'une date : 50 bits tirés au hasard. Aucune donnée personnelle dans la table.
 * SEUL ce module fabrique l'adresse `/c/…` (aucun lien vers elle depuis le site).
 */

/** Crockford en minuscules : 32 signes, sans i, l, o, u. */
export const ALPHABET_CARTE = "0123456789abcdefghjkmnpqrstvwxyz";
export const LONGUEUR_CODE_CARTE = 10;
const FORME = /^[0-9a-hjkmnp-tv-z]{10}$/;
const ESSAIS_MAX = 5;

/** 10 signes de 5 bits : `& 31` sur un octet n'a aucun biais (256 = 8 × 32). */
export function nouveauCode(): string {
  const octets = randomBytes(LONGUEUR_CODE_CARTE);
  let code = "";
  for (const o of octets) code += ALPHABET_CARTE[o & 31];
  return code;
}

/** Minuscules, 10 signes de l'alphabet ; tout autre texte → `null` (sans aucune lecture en base). */
export function normaliserCode(texte: string): string | null {
  const t = texte.toLowerCase();
  return FORME.test(t) ? t : null;
}

export function urlCarte(code: string): string {
  return `${SITE_URL.replace(/\/+$/, "")}/c/${code}`;
}

function codeErreur(err: unknown): string | null {
  return typeof err === "object" && err !== null && "code" in err
    ? String((err as { code: unknown }).code)
    : null;
}
function cibleP2002(err: unknown): string {
  const meta = (err as { meta?: { target?: unknown } }).meta;
  const t = meta?.target;
  return Array.isArray(t) ? t.join(",") : typeof t === "string" ? t : "";
}

async function lire(apporteurId: string): Promise<string | null> {
  const l = await prisma.apporteurCarteCode.findUnique({
    where: { apporteurId },
    select: { code: true },
  });
  return l?.code ?? null;
}

/** Lecture seule (console) : ne crée JAMAIS de code. `null` si aucun, ou si la table n'existe pas encore. */
export async function lireCodeCarte(apporteurId: string): Promise<string | null> {
  try {
    return await lire(apporteurId);
  } catch (err) {
    if (codeErreur(err) === "P2021") return null;
    throw err;
  }
}

/**
 * Le code de l'apporteur, créé paresseusement au premier besoin (jamais de lot). Le code existant est rendu tel
 * quel, jamais mis à jour. `null` si la table n'existe pas encore (migration pas passée) ou après 5 collisions.
 */
export async function assurerCodeCarte(apporteurId: string): Promise<string | null> {
  try {
    const existant = await lire(apporteurId);
    if (existant) return existant;
    for (let essai = 0; essai < ESSAIS_MAX; essai++) {
      try {
        const cree = await prisma.apporteurCarteCode.create({
          data: { code: nouveauCode(), apporteurId },
          select: { code: true },
        });
        return cree.code;
      } catch (err) {
        if (codeErreur(err) !== "P2002") throw err;
        if (cibleP2002(err).includes("apporteur_id")) return await lire(apporteurId);
        // collision sur le code : nouvel essai
      }
    }
    return null;
  } catch (err) {
    if (codeErreur(err) === "P2021") return null;
    throw err;
  }
}
