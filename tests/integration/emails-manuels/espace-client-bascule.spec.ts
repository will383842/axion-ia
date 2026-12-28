/**
 * Espace client (ADR 0086) : la bascule de l'interrupteur, contre un vrai Postgres migré. Sans
 * `DATABASE_URL`, il ÉCHOUE. Rangé ici, car Gate D joue ce dossier.
 */
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

/** GARDE : ce test écrit et supprime. Base locale jetable seulement. */
function verifierBaseJetable(): void {
  const brut = process.env["DATABASE_URL"];
  if (!brut) throw new Error("DATABASE_URL absent : ce test exige Postgres");
  const u = new URL(brut);
  const base = decodeURIComponent(u.pathname.replace(/^\//, ""));
  const locale = ["localhost", "127.0.0.1"].includes(u.hostname);
  if (!locale || !(/test/i.test(base) || base === "axion_ia_ci")) {
    throw new Error(`REFUS : base jetable seulement. Reçu : « ${u.hostname}/${base} ».`);
  }
}
verifierBaseJetable();

const { prisma } = await import("../../../src/lib/prisma");
const { basculerEspaceClient } = await import("../../../src/server/espace-client/bascule");
const { CLE_ESPACE_CLIENT, lireInterrupteur } =
  await import("../../../src/server/espace-client/interrupteur");

const ADMIN = randomUUID();
const ou = { where: { key: CLE_ESPACE_CLIENT } };
let reglageDAvant: { value: unknown } | null = null;

const basculer = (etat: "eteint" | "essai" | "ouvert", adminUserId = ADMIN) =>
  basculerEspaceClient({ etat, adminUserId });
const traces = async () =>
  (await prisma.activityLog.findMany({ where: { adminUserId: ADMIN } })).map(
    (l) => l.changes as { cle: string; avant: string; apres: string },
  );

beforeAll(async () => {
  reglageDAvant = await prisma.setting.findUnique({ ...ou, select: { value: true } });
  await prisma.adminUser.create({
    data: {
      id: ADMIN,
      name: "Test bascule espace client",
      email: `${ADMIN}@exemple.invalid`,
      passwordHash: "x",
      role: "super_admin",
    },
  });
});
beforeEach(async () => {
  await prisma.setting.deleteMany(ou);
  await prisma.activityLog.deleteMany({ where: { adminUserId: ADMIN } });
});
afterAll(async () => {
  try {
    await prisma.activityLog.deleteMany({ where: { adminUserId: ADMIN } });
    await prisma.adminUser.deleteMany({ where: { id: ADMIN } });
    await prisma.setting.deleteMany(ou);
    if (reglageDAvant) {
      await prisma.setting.create({
        data: { key: CLE_ESPACE_CLIENT, value: reglageDAvant.value as never },
      });
    }
  } finally {
    await prisma.$disconnect();
  }
});

it("clé absente = éteint ; chaque bascule vaut dès la lecture suivante, et laisse sa trace", async () => {
  expect(await lireInterrupteur()).toBe("eteint");
  for (const etat of ["essai", "ouvert", "eteint"] as const) {
    await basculer(etat);
    expect(await lireInterrupteur()).toBe(etat);
  }
  const cle = CLE_ESPACE_CLIENT;
  expect(await traces()).toEqual(
    expect.arrayContaining([
      { cle, avant: "eteint", apres: "essai" },
      { cle, avant: "essai", apres: "ouvert" },
      { cle, avant: "ouvert", apres: "eteint" },
    ]),
  );
  expect(await prisma.setting.findUnique(ou)).toMatchObject({
    value: { etat: "eteint" },
    updatedBy: ADMIN,
  });
});

it("journal refusé par la base : le réglage ne bouge pas", async () => {
  await basculer("essai");
  // Compte inconnu : la ligne de journal viole sa clé étrangère, après l'écriture du réglage.
  await expect(basculer("ouvert", randomUUID())).rejects.toThrow();
  expect(await lireInterrupteur()).toBe("essai");
  expect(await traces()).toHaveLength(1);
});

it("bascules simultanées : chaque « avant » est l'« après » d'une autre, sans trou", async () => {
  const etats = [
    "essai",
    "ouvert",
    "eteint",
    "essai",
    "ouvert",
    "eteint",
    "essai",
    "ouvert",
  ] as const;
  await Promise.all(etats.map((e) => basculer(e)));
  const vues = await traces();
  expect(vues).toHaveLength(etats.length);
  // Une seule file : les états quittés, plus l'état final, sont les états atteints, plus le départ.
  const quittes = [...vues.map((v) => v.avant), await lireInterrupteur()].sort();
  const atteints = ["eteint", ...vues.map((v) => v.apres)].sort();
  expect(quittes).toEqual(atteints);
});
