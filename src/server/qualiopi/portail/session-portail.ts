/**
 * Sessions du portail stagiaire (REFONTE-524).
 *
 * Le lien envoyé par e-mail est ÉCHANGÉ contre un jeton de session distinct, que « Quitter » ferme côté
 * serveur. Les deux vivent dans `portail_acces`. Un ancien cookie porte le jeton du lien : il reste accepté.
 *
 * Module à part de `portail-service` : ce dernier est remplacé en entier dans plusieurs essais.
 */

import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { hacherToken } from "@/server/qualiopi/tokens/hacher-token";

/** Préfixe du jeton de session, dans le cookie. */
const PREFIXE_JETON = "s.";
/** Préfixe de la clé en base : jamais celui d'un hachage de lien (hexadécimal). */
export const PREFIXE_SESSION = "s:";

const DUREE_SESSION_MS = 30 * 24 * 60 * 60 * 1000;

/** Filtre Prisma : les lectures qui montrent des « accès » écartent les sessions. */
export const SANS_SESSIONS = { NOT: { tokenHash: { startsWith: PREFIXE_SESSION } } } as const;

export const estJetonDeSession = (jeton: string): boolean => jeton.startsWith(PREFIXE_JETON);

/** Clé en base. Session : "s:" + 62 caractères du SHA-256, soit 64. Lien : inchangée. */
export const clePortail = (jeton: string): string =>
  estJetonDeSession(jeton) ? PREFIXE_SESSION + hacherToken(jeton).slice(0, 62) : hacherToken(jeton);

/**
 * Ouvre une session à partir d'un lien d'accès valable. Rend `null` si le lien ne l'est pas.
 * La session ne dépasse jamais le lien, ni 30 jours.
 */
export async function ouvrirSessionPortail(
  jetonDuLien: string,
): Promise<{ jeton: string; expiresAt: Date } | null> {
  if (estJetonDeSession(jetonDuLien)) return null;

  const lireLien = () =>
    prisma.portailAcces.findUnique({
      where: { tokenHash: clePortail(jetonDuLien) },
      select: { id: true, traineeId: true, expiresAt: true, revoked: true },
    });

  const maintenant = new Date();
  const lien = await lireLien();
  if (lien === null || lien.revoked || lien.expiresAt < maintenant) return null;

  const jeton = PREFIXE_JETON + randomBytes(32).toString("hex");
  const expiresAt = new Date(
    Math.min(lien.expiresAt.getTime(), maintenant.getTime() + DUREE_SESSION_MS),
  );
  await prisma.portailAcces.create({
    data: { traineeId: lien.traineeId, tokenHash: clePortail(jeton), expiresAt },
    select: { id: true },
  });

  // Relecture : si le lien est déjà révoqué ici, la session créée est refermée. Ce contrôle ne couvre
  // pas tout à lui seul : `revoquerAcces` repasse aussi une seconde fois.
  const relu = await lireLien();
  if (relu === null || relu.revoked) {
    await fermerSessionPortail(jeton);
    return null;
  }

  return { jeton, expiresAt };
}

/**
 * Ferme une session. Un ancien cookie (jeton du lien) n'écrit rien : le lien de la convocation doit
 * continuer d'ouvrir. Ne lève jamais.
 */
export async function fermerSessionPortail(jeton: string): Promise<void> {
  if (!estJetonDeSession(jeton)) return;
  try {
    await prisma.portailAcces.updateMany({
      where: { tokenHash: clePortail(jeton), revoked: false },
      data: { revoked: true },
    });
  } catch (err) {
    console.error(
      "[portail] session non fermée :",
      err instanceof Error ? err.message : String(err),
    );
  }
}
