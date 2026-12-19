/**
 * Règles de gestion des comptes de la console, contre un vrai Postgres migré.
 *
 * Les deux écritures simultanées ne peuvent pas se jouer dans une transaction
 * annulée : les lignes sont donc VALIDÉES, puis supprimées en fin de test.
 * Le test exige une base sans autre super-admin actif (base de CI neuve) ;
 * sinon il échoue avec un message clair plutôt que de passer pour de mauvaises
 * raisons. Sans `DATABASE_URL`, il ÉCHOUE — il ne se saute pas.
 */

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { PrismaClient } from "../../../prisma/generated/client";
import {
  appliquerMiseAJourCompte,
  MSG_DERNIER_SUPER_ADMIN,
  MSG_SUPER_ADMIN_RESERVE,
} from "../../../src/features/admin-users/regles-comptes";

const db = new PrismaClient();
const MARQUE = `regles-comptes-${Date.now()}`;
let ids: string[] = [];

async function creer(role: "super_admin" | "admin" | "editor", status: "active" | "suspended") {
  const u = await db.adminUser.create({
    data: {
      name: `Test ${role}`,
      email: `${MARQUE}-${ids.length}@example.invalid`,
      passwordHash: "x",
      role,
      status,
    },
  });
  ids.push(u.id);
  return u.id;
}

async function superAdminsActifs(): Promise<number> {
  return db.adminUser.count({ where: { role: "super_admin", status: "active" } });
}

beforeEach(async () => {
  ids = [];
  const autres = await db.adminUser.count({ where: { role: "super_admin", status: "active" } });
  if (autres > 0) throw new Error("Base de test non vide : un super-admin actif existe déjà.");
});

afterEach(async () => {
  await db.activityLog.deleteMany({ where: { adminUserId: { in: ids } } });
  await db.adminUser.deleteMany({ where: { id: { in: ids } } });
});

describe("règles des comptes — vrai Postgres", () => {
  it("deux rétrogradations simultanées laissent un super-admin actif", async () => {
    const a = await creer("super_admin", "active");
    const b = await creer("super_admin", "active");
    const resultats = await Promise.all([
      appliquerMiseAJourCompte(db, {
        appelantId: b,
        appelantRole: "super_admin",
        cibleId: a,
        role: "admin",
      }),
      appliquerMiseAJourCompte(db, {
        appelantId: a,
        appelantRole: "super_admin",
        cibleId: b,
        role: "admin",
      }),
    ]);
    expect(resultats.filter((r) => r.ok)).toHaveLength(1);
    expect(await superAdminsActifs()).toBe(1);
  });

  it("deux suspensions simultanées laissent un super-admin actif", async () => {
    const a = await creer("super_admin", "active");
    const b = await creer("super_admin", "active");
    await Promise.all([
      appliquerMiseAJourCompte(db, {
        appelantId: b,
        appelantRole: "super_admin",
        cibleId: a,
        statut: "suspended",
      }),
      appliquerMiseAJourCompte(db, {
        appelantId: a,
        appelantRole: "super_admin",
        cibleId: b,
        statut: "suspended",
      }),
    ]);
    expect(await superAdminsActifs()).toBe(1);
  });

  it("le dernier super-admin n'est ni rétrogradé ni suspendu", async () => {
    const a = await creer("super_admin", "active");
    const autre = await creer("admin", "active");
    const r1 = await appliquerMiseAJourCompte(db, {
      appelantId: autre,
      appelantRole: "super_admin",
      cibleId: a,
      role: "admin",
    });
    const r2 = await appliquerMiseAJourCompte(db, {
      appelantId: autre,
      appelantRole: "super_admin",
      cibleId: a,
      statut: "suspended",
    });
    expect(r1).toEqual({ ok: false, error: MSG_DERNIER_SUPER_ADMIN });
    expect(r2).toEqual({ ok: false, error: MSG_DERNIER_SUPER_ADMIN });
    expect(await superAdminsActifs()).toBe(1);
  });

  it("un admin ne modifie pas un super-admin", async () => {
    const a = await creer("super_admin", "active");
    const adm = await creer("admin", "active");
    const r = await appliquerMiseAJourCompte(db, {
      appelantId: adm,
      appelantRole: "admin",
      cibleId: a,
      nom: "Autre nom",
    });
    expect(r).toEqual({ ok: false, error: MSG_SUPER_ADMIN_RESERVE });
    expect((await db.adminUser.findUnique({ where: { id: a } }))?.name).toBe("Test super_admin");
  });

  it("cas autorisés : suspendre un éditeur, rétrograder avec un autre super-admin actif", async () => {
    const a = await creer("super_admin", "active");
    const b = await creer("super_admin", "active");
    const e = await creer("editor", "active");
    expect(
      await appliquerMiseAJourCompte(db, {
        appelantId: a,
        appelantRole: "super_admin",
        cibleId: e,
        statut: "suspended",
      }),
    ).toEqual({ ok: true });
    expect(
      await appliquerMiseAJourCompte(db, {
        appelantId: a,
        appelantRole: "super_admin",
        cibleId: b,
        role: "admin",
      }),
    ).toEqual({ ok: true });
  });
});
