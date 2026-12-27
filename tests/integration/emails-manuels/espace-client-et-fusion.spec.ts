/**
 * Espace client (ADR 0086, lot L2) et fusion de fiches, contre un vrai Postgres migré : contraintes de
 * M1, fusion d'une fiche qui a un membre, « Défaire », invitation concurrente. Sans `DATABASE_URL`, il
 * ÉCHOUE. Rangé ici, à côté de l'autre test de fusion, car Gate D joue ce dossier.
 */

import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";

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
const { hacherToken } = await import("../../../src/server/qualiopi/tokens/hacher-token");
const { fusionnerFiches } = await import("../../../src/features/dossier-client/fusionner");
const { defaireFusion } = await import("../../../src/features/dossier-client/defaire-fusion");

const MARQUE = `espace-client-${Date.now()}`;
const DEMAIN = new Date(Date.now() + 86_400_000);
const crees = { clients: [] as string[], admins: [] as string[] };

async function client(): Promise<string> {
  const c = await prisma.client.create({
    data: { numero: `T-${randomUUID().slice(0, 20)}`, type: "entreprise", raisonSociale: MARQUE },
    select: { id: true },
  });
  crees.clients.push(c.id);
  return c.id;
}

async function contact(clientId: string): Promise<string> {
  const c = await prisma.clientContact.create({
    data: { clientId, nom: MARQUE, origine: "saisie" },
    select: { id: true },
  });
  return c.id;
}

/** Un membre avec un lien et une session en cours. */
async function membre(clientId: string, contactId: string): Promise<string> {
  const acces = () => ({ tokenHash: hacherToken(randomUUID()), expiresAt: DEMAIN });
  const m = await prisma.espaceClientMembre.create({
    data: {
      clientId,
      contactId,
      role: "responsable",
      liens: { create: { ...acces(), nature: "invitation" } },
      sessions: { create: acces() },
    },
    select: { id: true },
  });
  return m.id;
}

const lire = (id: string) =>
  prisma.espaceClientMembre.findUniqueOrThrow({
    where: { id },
    include: { liens: true, sessions: true },
  });

let admin: string | undefined;
async function parAdmin(): Promise<string> {
  if (admin === undefined) {
    const a = await prisma.adminUser.create({
      data: { name: "Test", email: `${MARQUE}@example.invalid`, passwordHash: "x" },
      select: { id: true },
    });
    admin = a.id;
    crees.admins.push(a.id);
  }
  return admin;
}

const fusionner = async (absorbeeId: string, absorbanteId: string) =>
  fusionnerFiches(prisma, {
    absorbeeId,
    absorbanteId,
    motif: "Même client, deux fiches de test",
    parAdminId: await parAdmin(),
    reporterSiren: false,
  });

/**
 * Ne retire que ce que ce test a créé : Gate D réutilise la base. `replica` (limité à la transaction)
 * parce que la fusion laisse un journal en ajout seul ; il coupe aussi les clés étrangères.
 */
afterAll(async () => {
  try {
    verifierBaseJetable();
    const { clients, admins } = crees;
    await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = replica");
      const membres = { membre: { clientId: { in: clients } } };
      await tx.espaceClientLien.deleteMany({ where: membres });
      await tx.espaceClientSession.deleteMany({ where: membres });
      await tx.espaceClientMembre.deleteMany({ where: { clientId: { in: clients } } });
      const fusions = await tx.clientFusion.findMany({
        where: { absorbeId: { in: clients } },
        select: { id: true },
      });
      const ids = fusions.map((f) => f.id);
      await tx.clientFusionElement.deleteMany({ where: { fusionId: { in: ids } } });
      await tx.clientFusion.deleteMany({ where: { id: { in: ids } } });
      await tx.clientContact.deleteMany({ where: { clientId: { in: clients } } });
      await tx.client.deleteMany({ where: { id: { in: clients } } });
      await tx.adminUser.deleteMany({ where: { id: { in: admins } } });
    });
    expect(await prisma.client.count({ where: { id: { in: clients } } })).toBe(0);
  } finally {
    await prisma.$disconnect();
  }
});

describe("M1 de l'espace client (Postgres réel)", () => {
  it("refuse le contact d'une autre fiche et un second membre vivant", async () => {
    const [a, b] = [await client(), await client()];
    const personne = await contact(b);
    await expect(membre(a, personne)).rejects.toThrow(/meme_client|P2003|Foreign key/i);
    const premier = await membre(b, personne);
    await expect(membre(b, personne)).rejects.toThrow(/un_vivant_par_contact|Unique/i);
    await prisma.espaceClientMembre.update({
      where: { id: premier },
      data: { retireLe: new Date(), retireMotif: "retrait" },
    });
    await expect(membre(b, personne)).resolves.toEqual(expect.any(String));
  });

  it("refuse un jeton en clair, un rôle inconnu et un retrait sans motif", async () => {
    const a = await client();
    const id = await membre(a, await contact(a));
    await expect(
      prisma.espaceClientSession.create({
        data: { membreId: id, tokenHash: randomUUID(), expiresAt: DEMAIN },
      }),
    ).rejects.toThrow(/token_hash_check/);
    const changer = (data: { role?: string; retireLe?: Date }) =>
      prisma.espaceClientMembre.update({ where: { id }, data });
    await expect(changer({ role: "patron" })).rejects.toThrow(/role_check/);
    await expect(changer({ retireLe: new Date() })).rejects.toThrow(/retrait_motive_check/);
  });

  it("fusion avec un membre : elle aboutit, l'accès est coupé ; « Défaire » ne le rend pas", async () => {
    const [absorbee, absorbante] = [await client(), await client()];
    const personne = await contact(absorbee);
    const perdu = await membre(absorbee, personne);
    const reste = await membre(absorbante, await contact(absorbante));

    const { fusionId } = await fusionner(absorbee, absorbante);
    // La ligne suit la personne (CASCADE), déjà retirée.
    expect(await lire(perdu)).toMatchObject({
      clientId: absorbante,
      retireLe: expect.any(Date),
      retireMotif: "fusion",
      liens: [{ revokedAt: expect.any(Date) }],
      sessions: [{ revokedAt: expect.any(Date) }],
    });
    expect(await lire(reste)).toMatchObject({
      retireLe: null,
      liens: [{ revokedAt: null }],
      sessions: [{ revokedAt: null }],
    });

    const reinvite = await membre(absorbante, personne);
    await defaireFusion(prisma, {
      fusionId,
      motif: "Fusion de test à défaire",
      parAdminId: await parAdmin(),
    });
    for (const id of [perdu, reinvite]) {
      expect(await lire(id)).toMatchObject({
        clientId: absorbee,
        retireMotif: "fusion",
        sessions: [{ revokedAt: expect.any(Date) }],
      });
    }
    expect(await lire(reste)).toMatchObject({
      retireLe: null,
      sessions: [{ revokedAt: expect.any(Date) }],
    });
  });

  it("une invitation en cours pendant la fusion ne passe pas vivante dans l'autre fiche", async () => {
    const [absorbee, absorbante] = [await client(), await client()];
    const personne = await contact(absorbee);
    let fusion: Promise<unknown> | undefined;
    const invite = await prisma.$transaction(async (tx) => {
      const m = await tx.espaceClientMembre.create({
        data: { clientId: absorbee, contactId: personne, role: "responsable" },
        select: { id: true },
      });
      fusion = fusionner(absorbee, absorbante);
      // La fusion doit être EN ATTENTE du verrou avant que l'invitation ne soit validée.
      await vi.waitFor(async () => {
        const [r] = await prisma.$queryRaw<{ n: bigint }[]>`
          SELECT count(*) AS n FROM pg_stat_activity
          WHERE datname = current_database() AND wait_event_type = 'Lock'`;
        expect(Number(r?.n)).toBeGreaterThan(0);
      });
      return m.id;
    });
    await fusion;
    expect(await lire(invite)).toMatchObject({ clientId: absorbante, retireMotif: "fusion" });
  });
});
