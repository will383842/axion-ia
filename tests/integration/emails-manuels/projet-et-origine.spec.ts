/**
 * Migration `emails_manuels_projet_origine` et purge du pilote, contre un vrai Postgres migré :
 * clé composée « même client », purge et rejeu avec un e-mail lié à un projet, fusion puis
 * « Défaire », retour arrière sans perte. Sans `DATABASE_URL`, il ÉCHOUE — il ne se saute pas.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

/** GARDE : la purge du pilote supprime des lignes. Base locale jetable seulement. */
function verifierBaseJetable(): void {
  const brut = process.env["DATABASE_URL"];
  if (!brut) throw new Error("DATABASE_URL absent : ce test exige Postgres");
  const u = new URL(brut);
  const base = decodeURIComponent(u.pathname.replace(/^\//, ""));
  const hoteLocal = ["localhost", "127.0.0.1"].includes(u.hostname);
  const baseDeTest = /test/i.test(base) || base === "axion_ia_ci";
  if (!hoteLocal || !baseDeTest || process.env["NODE_ENV"] === "production") {
    throw new Error(
      `REFUS : ce test écrit et supprime. Base jetable seulement. Reçu : « ${u.hostname}/${base} ».`,
    );
  }
}
verifierBaseJetable();
process.env["PII_ENCRYPTION_KEY"] ??= "e".repeat(64);

const { prisma } = await import("../../../src/lib/prisma");
const { purgerPilote, rejouerEffacements } = await import("../../../src/lib/rgpd-erase");
const { fusionnerFiches } = await import("../../../src/features/dossier-client/fusionner");
const { defaireFusion } = await import("../../../src/features/dossier-client/defaire-fusion");

const MARQUE = `projet-email-${Date.now()}`;

/** Ce que CE test a créé, et rien d'autre : `afterAll` ne retire que ces identifiants. */
const crees = {
  clients: [] as string[],
  projets: [] as string[],
  emails: [] as string[],
  fusions: [] as string[],
  admins: [] as string[],
};

async function client(nom: string) {
  const c = await prisma.client.create({
    data: {
      numero: `T-${randomUUID().slice(0, 20)}`,
      type: "entreprise",
      raisonSociale: `${MARQUE} ${nom}`,
    },
    select: { id: true },
  });
  crees.clients.push(c.id);
  return c;
}

async function projet(clientId: string) {
  const p = await prisma.projet.create({
    data: { numero: `T-${randomUUID().slice(0, 20)}`, clientId, titre: MARQUE },
    select: { id: true },
  });
  crees.projets.push(p.id);
  return p;
}

async function email(clientId: string | null, projetId: string | null) {
  const e = await prisma.emailManuel.create({
    data: {
      cleIdempotence: randomUUID(),
      entiteType: "Client",
      entiteId: clientId ?? randomUUID(),
      clientId,
      projetId,
      destinataireChiffre: "chiffre-de-test",
      destinataireHash: "a".repeat(64),
      expediteurNom: "Axion-IA",
      objet: MARQUE,
      corpsSource: "Bonjour,",
      ecritParNom: "Test",
    },
    select: { id: true },
  });
  crees.emails.push(e.id);
  return e;
}

const lire = (id: string) =>
  prisma.emailManuel.findUniqueOrThrow({
    where: { id },
    select: { clientId: true, projetId: true, origineAdresse: true },
  });

/**
 * Retire ce que le test a créé : la base jetable de Gate D sert ensuite à la fixture volumétrique,
 * qui refuse une base contenant des clients. Des `deleteMany` ne suffisent pas : la fusion laisse un
 * journal en ajout seul (AXV02). D'où `session_replication_role = replica` (superutilisateur), limité
 * à cette transaction et aux seuls identifiants mémorisés. Ce mode coupe aussi les clés étrangères.
 */
async function nettoyer(): Promise<void> {
  verifierBaseJetable();
  const { clients, projets, emails, fusions, admins } = crees;
  await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe("SET LOCAL session_replication_role = replica");
    await tx.emailManuel.deleteMany({ where: { id: { in: emails } } });
    await tx.clientFusionElement.deleteMany({ where: { fusionId: { in: fusions } } });
    await tx.clientFusion.deleteMany({ where: { id: { in: fusions } } });
    await tx.clientTestInterne.deleteMany({ where: { clientId: { in: clients } } });
    await tx.projetEvenement.deleteMany({ where: { projetId: { in: projets } } });
    await tx.effacementJournal.deleteMany({
      where: { tableCible: "projets", ligneId: { in: projets } },
    });
    await tx.projet.deleteMany({ where: { id: { in: projets } } });
    await tx.client.deleteMany({ where: { id: { in: clients } } });
    await tx.adminUser.deleteMany({ where: { id: { in: admins } } });
  });
  expect(await prisma.client.count({ where: { id: { in: clients } } })).toBe(0);
  expect(await prisma.projet.count({ where: { id: { in: projets } } })).toBe(0);
}

afterAll(async () => {
  try {
    await nettoyer();
  } finally {
    await prisma.$disconnect();
  }
});

describe("e-mails écrits à la main : projet et origine (Postgres réel)", () => {
  it("refuse le projet d'un autre client, et un projet sans client", async () => {
    const a = await client("A");
    const b = await client("B");
    const pB = await projet(b.id);
    await expect(email(a.id, pB.id)).rejects.toThrow(
      /emails_manuels_projet_meme_client|P2003|Foreign key/i,
    );
    await expect(email(null, pB.id)).rejects.toThrow(/emails_manuels_projet_a_un_client|23514/);
    const bon = await email(b.id, pB.id);
    expect(await lire(bon.id)).toMatchObject({ projetId: pB.id, origineAdresse: null });
  });

  it("purge puis rejeu du client d'essai : aucune erreur, projet gardé et signalé", async () => {
    const fiche = await client("essai");
    await prisma.clientTestInterne.create({ data: { clientId: fiche.id } });
    const garde = await projet(fiche.id);
    const libre = await projet(fiche.id);
    const e = await email(fiche.id, garde.id);

    const r = await purgerPilote();
    expect(r.projetsGardes).toBeGreaterThanOrEqual(1);
    expect(await prisma.projet.count({ where: { id: garde.id } })).toBe(1);
    expect(await prisma.projet.count({ where: { id: libre.id } })).toBe(0);
    expect(
      await prisma.effacementJournal.count({ where: { tableCible: "projets", ligneId: garde.id } }),
    ).toBe(0);

    // Rejeu après une restauration : le journal désigne le projet, l'e-mail le vise.
    await prisma.effacementJournal.create({
      data: { tableCible: "projets", ligneId: garde.id, motif: "pilote" },
    });
    const rejeu = await rejouerEffacements({ appliquer: true });
    expect(rejeu.projetsPiloteGardes).toBeGreaterThanOrEqual(1);
    expect(await prisma.projet.count({ where: { id: garde.id } })).toBe(1);
    expect(await lire(e.id)).toMatchObject({ projetId: garde.id });
  });

  it("fusion puis « Défaire » : le client de l'e-mail suit le projet, dans les deux sens", async () => {
    const absorbee = await client("absorbée");
    const absorbante = await client("absorbante");
    const p = await projet(absorbee.id);
    const e = await email(absorbee.id, p.id);
    const admin = await prisma.adminUser.create({
      data: { name: "Test", email: `${MARQUE}@example.invalid`, passwordHash: "x" },
      select: { id: true },
    });
    crees.admins.push(admin.id);
    const { fusionId } = await fusionnerFiches(prisma, {
      absorbeeId: absorbee.id,
      absorbanteId: absorbante.id,
      motif: "Même client, deux fiches de test",
      parAdminId: admin.id,
      reporterSiren: false,
    });
    crees.fusions.push(fusionId);
    expect(await lire(e.id)).toMatchObject({ clientId: absorbante.id, projetId: p.id });
    await defaireFusion(prisma, {
      fusionId,
      motif: "Fusion de test à défaire",
      parAdminId: admin.id,
    });
    expect(await lire(e.id)).toMatchObject({ clientId: absorbee.id, projetId: p.id });
  });

  it("retour arrière puis remise sans perte (joués puis annulés)", async () => {
    const c = await client("retour");
    const p = await projet(c.id);
    const e = await email(c.id, p.id);
    const lireSql = (fichier: string): string[] =>
      readFileSync(
        join(
          process.cwd(),
          "prisma/migrations/20261226100000_emails_manuels_projet_origine",
          fichier,
        ),
        "utf8",
      )
        .split("\n")
        .filter((l) => !l.trim().startsWith("--"))
        .join("\n")
        .split(";")
        .map((i) => i.trim())
        .filter((i) => i !== "" && i !== "BEGIN" && i !== "COMMIT");
    const instructions = lireSql("rollback.sql");
    const remise = [
      `ALTER TABLE "emails_manuels" RENAME COLUMN "projet_id_retire_20261226" TO "projet_id"`,
      `ALTER TABLE "emails_manuels" RENAME COLUMN "origine_adresse_retire_20261226" TO "origine_adresse"`,
      ...lireSql("migration.sql").slice(2),
    ];
    const annulation = new Error("annulation voulue");
    await expect(
      prisma.$transaction(async (tx) => {
        const avant = await tx.emailManuel.count();
        for (const i of instructions) await tx.$executeRawUnsafe(i);
        const apres = await tx.$queryRaw<
          { n: bigint }[]
        >`SELECT count(*) AS n FROM "emails_manuels"`;
        expect(Number(apres[0]?.n)).toBe(avant);
        const garde = await tx.$queryRaw<{ p: string }[]>`
          SELECT "projet_id_retire_20261226"::text AS p FROM "emails_manuels" WHERE id = ${e.id}::uuid`;
        expect(garde[0]?.p).toBe(p.id);
        for (const i of remise) await tx.$executeRawUnsafe(i);
        const remis = await tx.$queryRaw<{ p: string }[]>`
          SELECT "projet_id"::text AS p FROM "emails_manuels" WHERE id = ${e.id}::uuid`;
        expect(remis[0]?.p).toBe(p.id);
        throw annulation;
      }),
    ).rejects.toBe(annulation);
    expect(await lire(e.id)).toMatchObject({ projetId: p.id });
  });
});
