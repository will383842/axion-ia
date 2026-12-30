/**
 * Avant une action sensible, sur son propre compte ou sur celui d'une autre
 * personne (création, rôle, statut, mot de passe, double authentification) :
 * mot de passe actuel de la personne qui agit, plus son code (TOTP ou de
 * secours) si sa double authentification est active. Essais limités.
 *
 * Module serveur ordinaire (pas « use server ») : rien n'est appelable du client.
 */
import { prisma } from "@/lib/prisma";
import { verifyPasswordSafe } from "@/lib/auth-password";
import { verifierCode2FAStocke } from "@/lib/auth-2fa-secret";
import { reserverCodeTotp } from "@/lib/auth-anti-rejeu-totp";
import { checkRateLimit } from "@/lib/rate-limit";
import { LIMITE_CONFIRMATION_2FA, cleConfirmation2FA } from "@/lib/limites-connexion-admin";
import {
  consommerCodeSecours,
  MOTIF_CODE_SECOURS,
  normaliserCodeSecours,
} from "@/lib/auth-codes-secours";
import { MSG_CODE_REFUSE, MSG_MOT_DE_PASSE_ACTUEL_INCORRECT } from "./messages-identite";

/** `null` : identité confirmée. Sinon le message à afficher. */
export async function refusIdentiteAppelant(
  adminUserId: string,
  formData: FormData,
): Promise<string | null> {
  const limite = await checkRateLimit(cleConfirmation2FA(adminUserId), LIMITE_CONFIRMATION_2FA);
  if (!limite.allowed) {
    return limite.panne
      ? "Vérification momentanément indisponible. Réessayez dans quelques minutes."
      : "Trop de tentatives. Réessayez dans 15 minutes.";
  }
  const compte = await prisma.adminUser.findUnique({
    where: { id: adminUserId },
    select: { passwordHash: true, twoFactorEnabled: true, twoFactorSecret: true, status: true },
  });
  const motDePasse = String(formData.get("password") ?? "");
  if (
    !compte ||
    compte.status !== "active" ||
    !(await verifyPasswordSafe(compte.passwordHash, motDePasse))
  ) {
    return MSG_MOT_DE_PASSE_ACTUEL_INCORRECT;
  }
  if (!compte.twoFactorEnabled) return null;
  const code = String(formData.get("code") ?? "");
  const refus = MSG_CODE_REFUSE;
  if (/^\d{6}$/.test(code)) {
    if (!compte.twoFactorSecret) return refus;
    if (!verifierCode2FAStocke(adminUserId, code, compte.twoFactorSecret).valide) return refus;
    return (await reserverCodeTotp(adminUserId, code)) ? null : refus;
  }
  const normalise = normaliserCodeSecours(code);
  if (!MOTIF_CODE_SECOURS.test(normalise)) return refus;
  return (await consommerCodeSecours(prisma, adminUserId, normalise, new Date())) ? null : refus;
}
