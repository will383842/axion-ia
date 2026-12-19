/**
 * Règles de gestion des comptes de la console, contre un vrai Postgres migré.
 *
 * Les deux écritures simultanées ne peuvent pas se jouer dans une transaction
 * annulée : les lignes sont donc VALIDÉES, puis supprimées en fin de test.
 * Chaque test ne supprime que les lignes qu'il a créées (comptes et lignes de
 * journal qui les concernent). Les super-admins actifs déjà
 * présents (laissés par d'autres tests de Gate D) sont suspendus le temps du
 * test puis remis tels quels : base de test jetable uniquement. Sans `DATABASE_URL`, il ÉCHOUE — il ne se saute pas.
 */

import { describe, expect, it } from "vitest";

import { PrismaClient } from "../../../prisma/generated/client";
import {
  appliquerCreationCompte,
  appliquerMiseAJourCompte,
  appliquerReinitialisation2FA,
  appliquerReinitialisationMotDePasse,
  MSG_SUPER_ADMIN_SEUL,
  MSG_APPELANT_REFUSE,
  MSG_COMPTE_INTROUVABLE,
  MSG_DERNIER_SUPER_ADMIN,
  MSG_SUPER_ADMIN_RESERVE,
} from "../../../src/features/admin-users/regles-comptes";

/**
 * GARDE : s'exécute à l'import, avant toute écriture. Ce test crée, suspend et supprime des
 * comptes : il ne tourne que sur une base locale jetable (hôte localhost ou 127.0.0.1 ; nom de
 * base contenant « test », ou `axion_ia_ci`, la base du job d'intégration de `ci.yml`).
 * Même règle que tests/integration/apporteurs/isolation-entre-apporteurs.spec.ts.
 */
function verifierBaseJetable(): void {
  const brut = process.env["DATABASE_URL"];
  if (!brut) throw new Error("DATABASE_URL absent : ce test exige Postgres");
  let hote: string;
  let base: string;
  try {
    const u = new URL(brut);
    hote = u.hostname;
    base = decodeURIComponent(u.pathname.replace(/^\//, ""));
  } catch {
    throw new Error("DATABASE_URL illisible : refus de lancer ce test.");
  }
  const hoteLocal = ["localhost", "127.0.0.1"].includes(hote);
  const baseDeTest = /test/i.test(base) || base === "axion_ia_ci";
  if (!hoteLocal || !baseDeTest || process.env["NODE_ENV"] === "production") {
    throw new Error(
      `REFUS : ce test écrit et supprime des comptes. Il ne tourne que sur une base jetable ` +
        `(hôte localhost ou 127.0.0.1 ; nom de base contenant « test », ou axion_ia_ci). ` +
        `Reçu : hôte « ${hote} », base « ${base} ».`,
    );
  }
}
verifierBaseJetable();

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

async function lignesJournal(cibleId: string): Promise<number> {
  return db.activityLog.count({ where: { targetId: cibleId } });
}

// Des étapes de Gate D qui précèdent laissent des super-admins actifs validés
// dans la base partagée : la règle du « dernier » les compterait. On les met
// de côté le temps du test, puis on les remet exactement comme ils étaient.
let misDeCote: string[] = [];

/** Un cas : super-admins mis de côté, puis tout remis en état dans un `finally`. */
function cas(nom: string, corps: () => Promise<void>): void {
  it(nom, async () => {
    ids = [];
    misDeCote = [];
    try {
      const presents = await db.adminUser.findMany({
        where: { role: "super_admin", status: "active" },
        select: { id: true },
      });
      misDeCote = presents.map((p) => p.id);
      if (misDeCote.length > 0) {
        await db.adminUser.updateMany({
          where: { id: { in: misDeCote } },
          data: { status: "suspended" },
        });
      }
      await corps();
    } finally {
      try {
        await db.activityLog.deleteMany({
          where: { OR: [{ adminUserId: { in: ids } }, { targetId: { in: ids } }] },
        });
        await db.adminUser.deleteMany({ where: { id: { in: ids } } });
      } finally {
        if (misDeCote.length > 0) {
          await db.adminUser.updateMany({
            where: { id: { in: misDeCote } },
            data: { status: "active" },
          });
        }
      }
    }
  });
}

describe("règles des comptes — vrai Postgres", () => {
  cas("deux rétrogradations simultanées laissent un super-admin actif", async () => {
    const a = await creer("super_admin", "active");
    const b = await creer("super_admin", "active");
    const resultats = await Promise.all([
      appliquerMiseAJourCompte(db, {
        appelantId: b,
        cibleId: a,
        role: "admin",
      }),
      appliquerMiseAJourCompte(db, {
        appelantId: a,
        cibleId: b,
        role: "admin",
      }),
    ]);
    expect(resultats.filter((r) => r.ok)).toHaveLength(1);
    expect(await superAdminsActifs()).toBe(1);
  });

  cas("deux suspensions simultanées laissent un super-admin actif", async () => {
    const a = await creer("super_admin", "active");
    const b = await creer("super_admin", "active");
    await Promise.all([
      appliquerMiseAJourCompte(db, {
        appelantId: b,
        cibleId: a,
        statut: "suspended",
      }),
      appliquerMiseAJourCompte(db, {
        appelantId: a,
        cibleId: b,
        statut: "suspended",
      }),
    ]);
    expect(await superAdminsActifs()).toBe(1);
  });

  cas("le seul super-admin ne peut ni se rétrograder ni se suspendre", async () => {
    const a = await creer("super_admin", "active");
    const r1 = await appliquerMiseAJourCompte(db, { appelantId: a, cibleId: a, role: "admin" });
    const r2 = await appliquerMiseAJourCompte(db, {
      appelantId: a,
      cibleId: a,
      statut: "suspended",
    });
    expect(r1).toEqual({ ok: false, error: MSG_DERNIER_SUPER_ADMIN });
    expect(r2).toEqual({ ok: false, error: MSG_DERNIER_SUPER_ADMIN });
    expect(await superAdminsActifs()).toBe(1);
    expect(await lignesJournal(a)).toBe(0);
  });

  cas("compte visé introuvable", async () => {
    const a = await creer("super_admin", "active");
    const r = await appliquerMiseAJourCompte(db, {
      appelantId: a,
      cibleId: "99999999-9999-4999-8999-999999999999",
      nom: "Autre nom",
    });
    expect(r).toEqual({ ok: false, error: MSG_COMPTE_INTROUVABLE });
  });

  cas("appelant suspendu ou rétrogradé en base : refus, rien n'est écrit", async () => {
    const cible = await creer("editor", "active");
    const suspendu = await creer("admin", "suspended");
    const retrograde = await creer("editor", "active");
    for (const appelantId of [suspendu, retrograde]) {
      const r = await appliquerMiseAJourCompte(db, { appelantId, cibleId: cible, nom: "Autre" });
      expect(r).toEqual({ ok: false, error: MSG_APPELANT_REFUSE });
    }
    expect((await db.adminUser.findUnique({ where: { id: cible } }))?.name).toBe("Test editor");
    expect(await lignesJournal(cible)).toBe(0);
  });

  cas("un super-admin suspendu n'est pas modifiable par un admin", async () => {
    const s = await creer("super_admin", "suspended");
    const adm = await creer("admin", "active");
    const r = await appliquerMiseAJourCompte(db, {
      appelantId: adm,
      cibleId: s,
      statut: "active",
    });
    expect(r).toEqual({ ok: false, error: MSG_SUPER_ADMIN_RESERVE });
    expect((await db.adminUser.findUnique({ where: { id: s } }))?.status).toBe("suspended");
    expect(await lignesJournal(s)).toBe(0);
  });

  cas("un admin ne modifie pas un super-admin", async () => {
    const a = await creer("super_admin", "active");
    const adm = await creer("admin", "active");
    const r = await appliquerMiseAJourCompte(db, {
      appelantId: adm,
      cibleId: a,
      nom: "Autre nom",
    });
    expect(r).toEqual({ ok: false, error: MSG_SUPER_ADMIN_RESERVE });
    expect((await db.adminUser.findUnique({ where: { id: a } }))?.name).toBe("Test super_admin");
    expect(await lignesJournal(a)).toBe(0);
  });

  cas(
    "cas autorisés : suspendre un éditeur, rétrograder avec un autre super-admin actif",
    async () => {
      const a = await creer("super_admin", "active");
      const b = await creer("super_admin", "active");
      const e = await creer("editor", "active");
      expect(
        await appliquerMiseAJourCompte(db, {
          appelantId: a,
          cibleId: e,
          statut: "suspended",
        }),
      ).toEqual({ ok: true });
      expect(await lignesJournal(e)).toBe(1);
      expect(
        await appliquerMiseAJourCompte(db, {
          appelantId: a,
          cibleId: b,
          role: "admin",
        }),
      ).toEqual({ ok: true });
    },
  );

  // Une transaction tient la ligne de l'appelant, l'action démarre et attend le verrou,
  // puis la transaction rétrograde l'appelant et valide : l'action doit relire le rôle
  // après coup et refuser.
  async function actionPendantRetrogradation<T>(
    appelantId: string,
    action: () => Promise<T>,
  ): Promise<T> {
    let enCours: Promise<T> | undefined;
    await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM admin_users WHERE id = ${appelantId}::uuid FOR UPDATE`;
      enCours = action();
      await new Promise((r) => setTimeout(r, 400));
      await tx.adminUser.update({ where: { id: appelantId }, data: { role: "admin" } });
    });
    return enCours as Promise<T>;
  }

  cas("création concurrente d'une rétrogradation : refusée, rien créé", async () => {
    const appelant = await creer("super_admin", "active");
    const email = `${MARQUE}-neuf@example.invalid`;
    const res = await actionPendantRetrogradation(appelant, () =>
      appliquerCreationCompte(db, {
        appelantId: appelant,
        nom: "Nouveau compte",
        email,
        passwordHash: "x",
        role: "admin",
      }),
    );
    expect(res).toEqual({ ok: false, error: MSG_SUPER_ADMIN_SEUL });
    expect(await db.adminUser.count({ where: { email } })).toBe(0);
  });

  cas("réinitialisation 2FA concurrente d'une rétrogradation : refusée", async () => {
    const appelant = await creer("super_admin", "active");
    const cible = await creer("admin", "active");
    await db.adminUser.update({
      where: { id: cible },
      data: { twoFactorEnabled: true, twoFactorSecret: "S" },
    });
    const res = await actionPendantRetrogradation(appelant, () =>
      appliquerReinitialisation2FA(db, { appelantId: appelant, cibleId: cible }),
    );
    expect(res).toEqual({ ok: false, error: MSG_SUPER_ADMIN_SEUL });
    const apres = await db.adminUser.findUnique({ where: { id: cible } });
    expect(apres?.twoFactorEnabled).toBe(true);
    expect(await lignesJournal(cible)).toBe(0);
  });

  cas("réinitialisation du mot de passe concurrente d'une rétrogradation : refusée", async () => {
    const appelant = await creer("super_admin", "active");
    const cible = await creer("admin", "active");
    const res = await actionPendantRetrogradation(appelant, () =>
      appliquerReinitialisationMotDePasse(db, {
        appelantId: appelant,
        cibleId: cible,
        passwordHash: "autre",
      }),
    );
    expect(res).toEqual({ ok: false, error: MSG_SUPER_ADMIN_SEUL });
    expect((await db.adminUser.findUnique({ where: { id: cible } }))?.passwordHash).toBe("x");
  });

  cas("deux réinitialisations croisées entre super-admins : pas d'interblocage", async () => {
    const a = await creer("super_admin", "active");
    const b = await creer("super_admin", "active");
    const res = await Promise.all([
      appliquerReinitialisation2FA(db, { appelantId: a, cibleId: b }),
      appliquerReinitialisation2FA(db, { appelantId: b, cibleId: a }),
    ]);
    expect(res.every((r) => r.ok)).toBe(true);
  });

  cas("cible inexistante : message clair", async () => {
    const appelant = await creer("super_admin", "active");
    const res = await appliquerReinitialisation2FA(db, {
      appelantId: appelant,
      cibleId: "00000000-0000-4000-8000-0000000000ff",
    });
    expect(res).toEqual({ ok: false, error: MSG_COMPTE_INTROUVABLE });
  });
});
