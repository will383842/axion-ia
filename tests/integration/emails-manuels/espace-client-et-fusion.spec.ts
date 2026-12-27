/**
 * Espace client (ADR 0086, lot L2) et fusion de fiches, contre un vrai Postgres migré : contraintes de
 * M1, fusion d'une fiche qui a un membre, « Défaire », chaîne de fusions, gestes concurrents. Sans `DATABASE_URL`, il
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
const { hashEmailForLookup } = await import("../../../src/lib/security/email-hash");
const { fusionnerFiches } = await import("../../../src/features/dossier-client/fusionner");
const { dansLaTransaction } = await import("../../../src/features/dossier-client/base");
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

const empreinte = (adresse = `${randomUUID()}@example.invalid`): string =>
  hashEmailForLookup(adresse) as string;
const acces = () => ({ tokenHash: hacherToken(randomUUID()), expiresAt: DEMAIN });

/** Un membre avec un lien et une session en cours. */
async function membre(
  clientId: string,
  contactId: string,
  emailHash = empreinte(),
): Promise<string> {
  const m = await prisma.espaceClientMembre.create({
    data: {
      clientId,
      contactId,
      emailHash,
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

const defaire = async (fusionId: string) =>
  defaireFusion(prisma, {
    fusionId,
    motif: "Fusion de test à défaire",
    parAdminId: await parAdmin(),
  });

type Transaction = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

/** Attend que `n` connexions de cette base soient EN ATTENTE d'un verrou. */
const attendreVerrou = (n = 1) =>
  vi.waitFor(
    async () => {
      const [r] = await prisma.$queryRaw<{ n: bigint }[]>`
        SELECT count(*) AS n FROM pg_stat_activity
        WHERE datname = current_database() AND wait_event_type = 'Lock'`;
      expect(Number(r?.n)).toBeGreaterThanOrEqual(n);
    },
    { timeout: 3_000 },
  );

/**
 * `geste` écrit et garde sa transaction ouverte ; `concurrents` partent alors et doivent TOUS attendre
 * un verrou avant que `geste` ne soit validé. Rend l'issue de chacun.
 */
async function pendant<T>(
  geste: (tx: Transaction) => Promise<T>,
  ...concurrents: (() => Promise<unknown>)[]
): Promise<{ valeur: T; issues: PromiseSettledResult<unknown>[] }> {
  await parAdmin();
  let partis: Promise<PromiseSettledResult<unknown>[]> | undefined;
  try {
    const valeur = await prisma.$transaction(
      async (tx) => {
        const v = await geste(tx);
        partis = Promise.allSettled(concurrents.map((c) => c()));
        await attendreVerrou(concurrents.length);
        return v;
      },
      { timeout: 10_000 },
    );
    return { valeur, issues: (await partis) ?? [] };
  } finally {
    await partis;
  }
}

const inviter = (tx: Transaction, clientId: string, contactId: string) =>
  tx.espaceClientMembre.create({
    data: { clientId, contactId, emailHash: empreinte(), role: "responsable" },
    select: { id: true },
  });

const ABOUTI = { status: "fulfilled" };
const COUPE = { revokedAt: expect.any(Date) };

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

  it("un seul membre vivant par adresse invitée et par fiche, même pour deux personnes", async () => {
    const [a, b] = [await client(), await client()];
    const adresse = empreinte();
    const premier = await membre(a, await contact(a), adresse);
    const doublon = await contact(a);
    await expect(membre(a, doublon, adresse)).rejects.toThrow(/Unique|un_vivant_par_email/i);
    await expect(membre(b, await contact(b), adresse)).resolves.toEqual(expect.any(String));
    await prisma.espaceClientMembre.update({
      where: { id: premier },
      data: { retireLe: new Date(), retireMotif: "retrait" },
    });
    await expect(membre(a, doublon, adresse)).resolves.toEqual(expect.any(String));
    await expect(
      membre(a, await contact(a), `${randomUUID()}@example.invalid`.slice(0, 64)),
    ).rejects.toThrow(/email_hash_check/);
  });

  it("refuse un jeton qui n'a pas la forme d'une empreinte, un rôle inconnu et un retrait sans motif", async () => {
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
    await defaire(fusionId);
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

  it("deux personnes à la même adresse : ni la fusion ni « Défaire » n'échouent", async () => {
    const [absorbee, absorbante] = [await client(), await client()];
    const adresse = empreinte();
    const double = await contact(absorbee);
    const a = await membre(absorbee, double, adresse);
    const b = await membre(absorbante, await contact(absorbante), adresse);
    const { fusionId } = await fusionner(absorbee, absorbante);
    expect(await lire(a)).toMatchObject({ clientId: absorbante, retireMotif: "fusion" });
    expect(await lire(b)).toMatchObject({ retireLe: null });

    // L'accès passe à l'autre personne de la même adresse, puis chacune retourne sur sa fiche.
    await prisma.espaceClientMembre.update({
      where: { id: b },
      data: { retireLe: new Date(), retireMotif: "retrait" },
    });
    const c = await membre(absorbante, double, adresse);
    await defaire(fusionId);
    expect(await lire(c)).toMatchObject({ clientId: absorbee, retireMotif: "fusion" });
    await expect(membre(absorbee, double, adresse)).resolves.toEqual(expect.any(String));
  });
});

describe("gestes concurrents (Postgres réel)", () => {
  it("une invitation en cours pendant la fusion ne passe pas vivante dans l'autre fiche", async () => {
    const [absorbee, absorbante] = [await client(), await client()];
    const personne = await contact(absorbee);
    const { valeur, issues } = await pendant(
      (tx) => inviter(tx, absorbee, personne),
      () => fusionner(absorbee, absorbante),
    );
    expect(issues).toMatchObject([ABOUTI]);
    expect(await lire(valeur.id)).toMatchObject({ clientId: absorbante, retireMotif: "fusion" });
  });

  it("une invitation en cours pendant « Défaire » ne revient pas vivante sur la fiche rendue", async () => {
    const [absorbee, absorbante] = [await client(), await client()];
    const personne = await contact(absorbee);
    const { fusionId } = await fusionner(absorbee, absorbante);
    const { valeur, issues } = await pendant(
      (tx) => inviter(tx, absorbante, personne),
      () => defaire(fusionId),
    );
    expect(issues).toMatchObject([ABOUTI]);
    expect(await lire(valeur.id)).toMatchObject({ clientId: absorbee, retireMotif: "fusion" });
  });

  it("double « Défaire » : un seul aboutit, l'autre est refusé", async () => {
    const [absorbee, absorbante] = [await client(), await client()];
    await contact(absorbee);
    const { fusionId } = await fusionner(absorbee, absorbante);
    const { issues } = await pendant(
      (tx) => tx.$queryRaw`SELECT id FROM clients WHERE id = ${absorbee}::uuid FOR UPDATE`,
      () => defaire(fusionId),
      () => defaire(fusionId),
    );
    expect(issues.filter((i) => i.status === "fulfilled")).toHaveLength(1);
    const refus = issues.find((i) => i.status === "rejected") as PromiseRejectedResult;
    expect(String(refus.reason)).toMatch(/déjà défaite/);
  });

  it("une session créée pendant la fusion est révoquée", async () => {
    const [absorbee, absorbante] = [await client(), await client()];
    const m = await membre(absorbee, await contact(absorbee));
    const { issues } = await pendant(
      (tx) => tx.espaceClientSession.create({ data: { membreId: m, ...acces() } }),
      () => fusionner(absorbee, absorbante),
    );
    expect(issues).toMatchObject([ABOUTI]);
    expect((await lire(m)).sessions).toMatchObject([COUPE, COUPE]);
  });

  it("une session créée pendant « Défaire », sur la fiche restée, est fermée", async () => {
    const [absorbee, absorbante] = [await client(), await client()];
    await contact(absorbee);
    const m = await membre(absorbante, await contact(absorbante));
    const { fusionId } = await fusionner(absorbee, absorbante);
    const { issues } = await pendant(
      (tx) => tx.espaceClientSession.create({ data: { membreId: m, ...acces() } }),
      () => defaire(fusionId),
    );
    expect(issues).toMatchObject([ABOUTI]);
    expect(await lire(m)).toMatchObject({ retireLe: null, sessions: [COUPE, COUPE] });
  });
});

describe("chaîne de fusions : A dans B, puis B dans C (Postgres réel)", () => {
  async function chaine() {
    const [a, b, c] = [await client(), await client(), await client()];
    const personne = await contact(a);
    const { fusionId } = await fusionner(a, b);
    return { a, b, c, personne, fusionId, reste: await membre(c, await contact(c)) };
  }

  it("défaire la première ferme les sessions de C et retire l'accès reçu sur C", async () => {
    const s = await chaine();
    await fusionner(s.b, s.c);
    const reinvite = await membre(s.c, s.personne);
    await defaire(s.fusionId);
    expect(await lire(reinvite)).toMatchObject({
      clientId: s.a,
      retireMotif: "fusion",
      sessions: [COUPE],
    });
    expect(await lire(s.reste)).toMatchObject({ retireLe: null, sessions: [COUPE] });
  });

  it("une invitation en cours sur C pendant ce « Défaire » ne passe pas vivante sur A", async () => {
    const s = await chaine();
    await fusionner(s.b, s.c);
    const { valeur, issues } = await pendant(
      (tx) => inviter(tx, s.c, s.personne),
      () => defaire(s.fusionId),
    );
    expect(issues).toMatchObject([ABOUTI]);
    expect(await lire(valeur.id)).toMatchObject({ clientId: s.a, retireMotif: "fusion" });
  });

  it("la seconde fusion est en cours pendant ce « Défaire » : C est vue après le verrou", async () => {
    const s = await chaine();
    const { issues } = await pendant(
      async (tx) =>
        fusionnerFiches(dansLaTransaction(tx), {
          absorbeeId: s.b,
          absorbanteId: s.c,
          motif: "Même client, deux fiches de test",
          parAdminId: await parAdmin(),
          reporterSiren: false,
        }),
      () => defaire(s.fusionId),
    );
    expect(issues).toMatchObject([ABOUTI]);
    expect(await lire(s.reste)).toMatchObject({ retireLe: null, sessions: [COUPE] });
  });
});
