// Règles de gestion des comptes de la console : qui peut modifier quel compte.
//
// Ce module ne dépend ni de la session ni de Next : il reçoit un client Prisma,
// ce qui permet de l'essayer contre une vraie base (tests/integration).

import type { PrismaClient } from "../../../prisma/generated/client";

export type ClientComptes = Pick<PrismaClient, "$transaction">;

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
