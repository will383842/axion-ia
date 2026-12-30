// Règles de gestion des comptes de la console : qui peut modifier quel compte.
//
// Ce module ne dépend ni de la session ni de Next : il reçoit un client Prisma,
// ce qui permet de l'essayer contre une vraie base (tests/integration).

import type { AdminRole, PrismaClient } from "../../../prisma/generated/client";
import { invaliderCodesSecours } from "@/lib/auth-codes-secours";

export type ClientComptes = Pick<PrismaClient, "$transaction">;
type Tx = Parameters<Parameters<PrismaClient["$transaction"]>[0]>[0];

export interface DemandeMiseAJourCompte {
  appelantId: string;
  cibleId: string;
  nom?: string | undefined;
  role?: string | undefined;
  statut?: "active" | "suspended" | undefined;
  adresseIp?: string | null;
}

export type ResultatMiseAJourCompte = { ok: true } | { ok: false; error: string };

export const MSG_SUPER_ADMIN_RESERVE =
  "Seul un super-admin peut modifier le compte d'un super-admin.";
export const MSG_DERNIER_SUPER_ADMIN =
  "C'est le dernier super-admin actif : il ne peut être ni suspendu ni rétrogradé. Nommez d'abord un autre super-admin.";
export const MSG_COMPTE_INTROUVABLE = "Compte introuvable.";
export const MSG_SESSION_EXPIREE = "Votre session a expiré, reconnectez-vous.";
export const MSG_APPELANT_REFUSE = "Permission insuffisante.";
export const MSG_ROLE_RESERVE = "Changement de rôle réservé au super-admin.";

/**
 * Applique la modification dans UNE transaction :
 *  1. verrouille les super-admins actifs ET la ligne de l'appelant (triés par id,
 *     donc sans interblocage) ;
 *  2. relit le rôle et le statut de l'appelant : seul ce rôle relu décide ;
 *  3. relit le compte visé et vérifie les règles ;
 *  4. écrit, puis journalise.
 * Deux modifications simultanées passent donc l'une après l'autre.
 */
export async function appliquerMiseAJourCompte(
  db: ClientComptes,
  demande: DemandeMiseAJourCompte,
): Promise<ResultatMiseAJourCompte> {
  return db.$transaction(async (tx): Promise<ResultatMiseAJourCompte> => {
    await tx.$queryRaw`SELECT id FROM admin_users WHERE (role = 'super_admin' AND status = 'active') OR id = ${demande.appelantId}::uuid ORDER BY id FOR UPDATE`;

    const appelant = await tx.adminUser.findUnique({
      where: { id: demande.appelantId },
      select: { role: true, status: true },
    });
    if (
      !appelant ||
      appelant.status !== "active" ||
      (appelant.role !== "admin" && appelant.role !== "super_admin")
    ) {
      return { ok: false, error: MSG_APPELANT_REFUSE };
    }
    const appelantSuper = appelant.role === "super_admin";
    if (demande.role && !appelantSuper) return { ok: false, error: MSG_ROLE_RESERVE };

    const cible = await tx.adminUser.findUnique({
      where: { id: demande.cibleId },
      select: { role: true, status: true },
    });
    if (!cible) return { ok: false, error: MSG_COMPTE_INTROUVABLE };

    if (cible.role === "super_admin" && !appelantSuper) {
      return { ok: false, error: MSG_SUPER_ADMIN_RESERVE };
    }

    const etaitSuperActif = cible.role === "super_admin" && cible.status === "active";
    const resteSuperActif =
      (demande.role ?? cible.role) === "super_admin" &&
      (demande.statut ?? cible.status) === "active";
    if (etaitSuperActif && !resteSuperActif) {
      const actifs = await tx.adminUser.count({ where: { role: "super_admin", status: "active" } });
      if (actifs <= 1) return { ok: false, error: MSG_DERNIER_SUPER_ADMIN };
    }

    const data: Record<string, string> = {};
    if (demande.nom) data.name = demande.nom;
    if (demande.role) data.role = demande.role;
    if (demande.statut) data.status = demande.statut;

    await tx.adminUser.update({ where: { id: demande.cibleId }, data });
    await tx.activityLog.create({
      data: {
        adminUserId: demande.appelantId,
        action: "user.updated",
        targetType: "admin_user",
        targetId: demande.cibleId,
        changes: data,
        ipAddress: demande.adresseIp ?? null,
      },
    });
    return { ok: true };
  });
}

export const MSG_SUPER_ADMIN_SEUL = "Action réservée au super-admin.";
export const MSG_EMAIL_PRIS = "Email déjà utilisé.";

/**
 * Verrouille les lignes données (triées par identifiant, donc sans interblocage),
 * puis relit l'appelant : seul ce rôle relu décide.
 */
async function appelantSuperAdminVerrouille(
  tx: Tx,
  appelantId: string,
  autresIds: string[] = [],
): Promise<boolean> {
  const ids = [...new Set([appelantId, ...autresIds])].sort();
  await tx.$queryRaw`SELECT id FROM admin_users WHERE id = ANY(${ids}::uuid[]) ORDER BY id FOR UPDATE`;
  const appelant = await tx.adminUser.findUnique({
    where: { id: appelantId },
    select: { role: true, status: true },
  });
  return appelant?.role === "super_admin" && appelant.status === "active";
}

export interface DemandeCreationCompte {
  appelantId: string;
  nom: string;
  email: string;
  passwordHash: string;
  role: AdminRole;
  adresseIp?: string | null;
}

export type ResultatCreationCompte = { ok: true; id: string } | { ok: false; error: string };

export async function appliquerCreationCompte(
  db: ClientComptes,
  demande: DemandeCreationCompte,
): Promise<ResultatCreationCompte> {
  return db.$transaction(async (tx): Promise<ResultatCreationCompte> => {
    if (!(await appelantSuperAdminVerrouille(tx, demande.appelantId))) {
      return { ok: false, error: MSG_SUPER_ADMIN_SEUL };
    }
    const u = await tx.adminUser.create({
      data: {
        name: demande.nom,
        email: demande.email,
        passwordHash: demande.passwordHash,
        role: demande.role,
        status: "active",
      },
    });
    await tx.activityLog.create({
      data: {
        adminUserId: demande.appelantId,
        action: "user.created",
        targetType: "admin_user",
        targetId: u.id,
        changes: { email: demande.email, role: demande.role },
        ipAddress: demande.adresseIp ?? null,
      },
    });
    return { ok: true, id: u.id };
  });
}

export interface DemandeActionSurCompte {
  appelantId: string;
  cibleId: string;
  adresseIp?: string | null;
  /** Sur son propre compte : n'écrire que si la version est celle de la session. */
  versionAppelant?: number | undefined;
}

const cibleAttendue = (d: DemandeActionSurCompte) =>
  d.cibleId === d.appelantId && d.versionAppelant !== undefined
    ? { id: d.cibleId, sessionVersion: d.versionAppelant }
    : { id: d.cibleId };

/**
 * Aucune ligne écrite. Sur son propre compte, l'appelant vient d'être relu sous
 * verrou : il existe, c'est donc sa version de session qui a changé.
 */
const refusSansEcriture = (d: DemandeActionSurCompte): ResultatMiseAJourCompte => ({
  ok: false,
  error:
    d.cibleId === d.appelantId && d.versionAppelant !== undefined
      ? MSG_SESSION_EXPIREE
      : MSG_COMPTE_INTROUVABLE,
});

/** Réinitialisation de la double authentification d'un autre compte. */
export async function appliquerReinitialisation2FA(
  db: ClientComptes,
  demande: DemandeActionSurCompte,
): Promise<ResultatMiseAJourCompte> {
  const resultat = await db.$transaction(async (tx): Promise<ResultatMiseAJourCompte> => {
    if (!(await appelantSuperAdminVerrouille(tx, demande.appelantId, [demande.cibleId]))) {
      return { ok: false, error: MSG_SUPER_ADMIN_SEUL };
    }
    const ecrit = await tx.adminUser.updateMany({
      where: cibleAttendue(demande),
      data: {
        twoFactorEnabled: false,
        twoFactorVerified: false,
        twoFactorSecret: null,
        sessionVersion: { increment: 1 },
      },
    });
    if (ecrit.count === 0) return refusSansEcriture(demande);
    await tx.activityLog.create({
      data: {
        adminUserId: demande.appelantId,
        action: "user.2fa_reset_cross",
        targetType: "admin_user",
        targetId: demande.cibleId,
        ipAddress: demande.adresseIp ?? null,
      },
    });
    return { ok: true };
  });
  // Les codes de secours ne servent plus : étape À PART, après la transaction.
  // Table absente (migration en échec) : la réinitialisation reste réussie ; les
  // anciens codes sont de toute façon invalidés à la prochaine activation.
  if (resultat.ok) {
    try {
      await db.$transaction((tx) => invaliderCodesSecours(tx, demande.cibleId, new Date()));
    } catch (err) {
      console.error("[reinitialisation-2fa] codes de secours non invalidés", {
        code: (err as { code?: unknown } | null)?.code,
      });
    }
  }
  return resultat;
}

/** Réinitialisation du mot de passe d'un autre compte (empreinte déjà calculée). */
export async function appliquerReinitialisationMotDePasse(
  db: ClientComptes,
  demande: DemandeActionSurCompte & { passwordHash: string },
): Promise<ResultatMiseAJourCompte> {
  return db.$transaction(async (tx): Promise<ResultatMiseAJourCompte> => {
    if (!(await appelantSuperAdminVerrouille(tx, demande.appelantId, [demande.cibleId]))) {
      return { ok: false, error: MSG_SUPER_ADMIN_SEUL };
    }
    const ecrit = await tx.adminUser.updateMany({
      where: cibleAttendue(demande),
      data: { passwordHash: demande.passwordHash, sessionVersion: { increment: 1 } },
    });
    if (ecrit.count === 0) return refusSansEcriture(demande);
    await tx.activityLog.create({
      data: {
        adminUserId: demande.appelantId,
        action: "user.password_reset_cross",
        targetType: "admin_user",
        targetId: demande.cibleId,
        ipAddress: demande.adresseIp ?? null,
      },
    });
    return { ok: true };
  });
}
