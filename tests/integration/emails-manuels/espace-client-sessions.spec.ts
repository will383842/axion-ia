/**
 * Espace client (ADR 0086, lot L7) : quitter cet appareil, quitter partout, contre un vrai Postgres migré et
 * par les VRAIES routes. Seule la file d'e-mails est doublée (le lien envoyé s'y lit). Sans `DATABASE_URL`,
 * il ÉCHOUE. Rangé ici, car Gate D joue ce dossier.
 */
import { randomUUID } from "node:crypto";

import { NextRequest } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({ lien: "" }));
vi.mock("server-only", () => ({}));
vi.mock("@/server/queue/queues", () => ({
  enqueueEmail: async (_g: string, _a: string, _l: string, charge: Record<string, unknown>) => {
    d.lien = String(charge["lienEspaceClient"]).split("/").at(-1) as string;
    return { enqueued: true };
  },
}));

/** GARDE : ce test écrit, supprime et bloque une table. Base locale jetable seulement. */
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
process.env["PII_ENCRYPTION_KEY"] = "ab".repeat(32);

const { prisma } = await import("../../../src/lib/prisma");
const { hashEmailForLookup } = await import("../../../src/lib/security/email-hash");
const { hacherToken } = await import("../../../src/server/qualiopi/tokens/hacher-token");
const { SITE_URL } = await import("../../../src/lib/site-url");
const { inviterMembre } = await import("../../../src/server/espace-client/acces/inviter");
const { entrerParLien } = await import("../../../src/server/espace-client/acces/entrer");
const { nouveauJeton } = await import("../../../src/server/espace-client/acces/regles");
const { fermerSessionsDuMembre, lireSession } =
  await import("../../../src/server/espace-client/acces/session");
const { CLE_ESPACE_CLIENT } = await import("../../../src/server/espace-client/interrupteur");
const R = await import("../../../src/server/espace-client/routes");
const APP = "../../../src/app/[locale]/espace-client/quitter";
const routeQuitter = await import(/* @vite-ignore */ `${APP}/route`);
const routePartout = await import(/* @vite-ignore */ `${APP}/partout/route`);

const MARQUE = `ec-sessions-${Date.now()}`;
const crees: string[] = [];
let reglageDAvant: { value: unknown } | null = null;

const reglerEspace = (etat: string) =>
  prisma.setting.upsert({
    where: { key: CLE_ESPACE_CLIENT },
    create: { key: CLE_ESPACE_CLIENT, value: { etat } },
    update: { value: { etat } },
  });

async function fiche(): Promise<string> {
  const c = await prisma.client.create({
    data: {
      numero: `T-${randomUUID().slice(0, 20)}`,
      type: "entreprise",
      raisonSociale: `${MARQUE} ${crees.length}`,
    },
    select: { id: true },
  });
  crees.push(c.id);
  return c.id;
}

/** Un membre, et un lien qui n'a pas encore servi. */
async function invite(clientId: string, email = `p-${randomUUID()}@exemple.invalid`) {
  const c = await prisma.clientContact.create({
    data: {
      clientId,
      nom: "Camille Dupré",
      origine: "saisie",
      adresses: {
        create: { email, emailHash: hashEmailForLookup(email) as string, nature: "pro" },
      },
    },
    select: { id: true },
  });
  const r = await inviterMembre({
    clientId,
    contactId: c.id,
    email,
    role: "responsable",
    invitePar: randomUUID(),
  });
  if (!r.ok) throw new Error(`invitation refusée : ${r.refus}`);
  return { membreId: r.membreId, lien: d.lien };
}

/** Un nouveau lien pour ce membre, posé en base : les plafonds de demande ne sont pas le sujet ici. */
async function nouveauLien(membreId: string): Promise<string> {
  const jeton = nouveauJeton();
  await prisma.espaceClientLien.create({
    data: {
      membreId,
      tokenHash: hacherToken(jeton),
      nature: "redemande",
      expiresAt: new Date(Date.now() + 3_600_000),
    },
  });
  return jeton;
}
const entrer = async (lien: string): Promise<string> => {
  const s = await entrerParLien(lien);
  if (s === null) throw new Error("entrée refusée");
  return s;
};
/** Un membre connecté sur deux appareils. */
async function deuxAppareils(clientId: string, email?: string) {
  const m = await invite(clientId, email);
  const un = await entrer(m.lien);
  return { ...m, un, deux: await entrer(await nouveauLien(m.membreId)) };
}

type Sortie = "appareil" | "partout";
const SORTIES = ["appareil", "partout"] as const;
const poster = (
  sortie: Sortie,
  session: string | null,
  entetes: Record<string, string> = {},
  locale = "fr",
): Promise<Response> =>
  (sortie === "partout" ? routePartout : routeQuitter).POST(
    new NextRequest(
      `${SITE_URL}${sortie === "partout" ? R.CHEMIN_QUITTER_PARTOUT : R.CHEMIN_QUITTER}`,
      {
        method: "POST",
        headers: {
          "sec-fetch-site": "same-origin",
          origin: "null",
          ...(session === null ? {} : { cookie: `${R.COOKIE_SESSION}=${session}` }),
          ...entetes,
        },
      },
    ),
    { params: Promise.resolve({ locale }) },
  );

const ouverte = async (jeton: string) => (await lireSession(jeton)) !== null;
const vers = (r: Response) => r.headers.get("location")?.replace(SITE_URL, "");
const cookies = (r: Response) => r.headers.getSetCookie();
const QUITTE = `${R.CHEMIN_DEMANDER}?etat=quitte`;

function attendreSortie(r: Response): void {
  expect([r.status, vers(r)]).toEqual([303, QUITTE]);
  expect(cookies(r)).toHaveLength(1);
  expect(cookies(r)[0]).toMatch(new RegExp(`^${R.COOKIE_SESSION}=;.*Max-Age=0`));
}

beforeAll(async () => {
  reglageDAvant = await prisma.setting.findUnique({
    where: { key: CLE_ESPACE_CLIENT },
    select: { value: true },
  });
});
beforeEach(async () => {
  await reglerEspace("ouvert");
});
afterAll(async () => {
  try {
    verifierBaseJetable();
    const dans = { clientId: { in: crees } };
    await prisma.$transaction(async (tx) => {
      // Journal en ajout seul : le déclencheur se tait le temps du ménage de cette base jetable.
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = replica");
      await tx.espaceClientJournal.deleteMany({ where: dans });
      await tx.espaceClientLien.deleteMany({ where: { membre: dans } });
      await tx.espaceClientSession.deleteMany({ where: { membre: dans } });
      await tx.espaceClientMembre.deleteMany({ where: dans });
      await tx.clientContactAdresse.deleteMany({ where: { contact: dans } });
      await tx.clientContact.deleteMany({ where: dans });
      await tx.client.deleteMany({ where: { id: { in: crees } } });
    });
    await prisma.setting.deleteMany({ where: { key: CLE_ESPACE_CLIENT } });
    if (reglageDAvant) {
      await prisma.setting.create({
        data: { key: CLE_ESPACE_CLIENT, value: reglageDAvant.value as never },
      });
    }
    expect(await prisma.client.count({ where: { id: { in: crees } } })).toBe(0);
  } finally {
    await prisma.$disconnect();
  }
});

describe("qui est déconnecté", () => {
  it("cet appareil : l'autre appareil reste", async () => {
    const m = await deuxAppareils(await fiche());
    attendreSortie(await poster("appareil", m.un));
    expect([await ouverte(m.un), await ouverte(m.deux)]).toEqual([false, true]);
  });

  it("partout : tous ses appareils, ni le collègue, ni la même personne dans une autre entreprise", async () => {
    const [a, b] = [await fiche(), await fiche()];
    const email = `double-${randomUUID()}@exemple.invalid`;
    const chezA = await deuxAppareils(a, email);
    const chezB = await deuxAppareils(b, email);
    const collegue = await deuxAppareils(a);

    attendreSortie(await poster("partout", chezA.deux));
    expect([await ouverte(chezA.un), await ouverte(chezA.deux)]).toEqual([false, false]);
    for (const reste of [chezB.un, chezB.deux, collegue.un, collegue.deux]) {
      expect(await ouverte(reste)).toBe(true);
    }
  });

  it("l'accès lui-même reste : un nouveau lien fait entrer de nouveau", async () => {
    const m = await deuxAppareils(await fiche());
    await poster("partout", m.un);
    expect(await ouverte(await entrer(await nouveauLien(m.membreId)))).toBe(true);
  });
});

describe.each(SORTIES)("quitter (%s)", (sortie) => {
  it.each([
    { "sec-fetch-site": "cross-site" },
    { "sec-fetch-site": "same-site" },
    { "sec-fetch-site": "same-origin", origin: "https://exemple.invalid" },
  ])("une autre origine est refusée : %j", async (entetes) => {
    const m = await deuxAppareils(await fiche());
    const r = await poster(sortie, m.un, entetes);
    expect([r.status, vers(r), cookies(r)]).toEqual([303, R.CHEMIN_ESPACE_CLIENT, []]);
    expect(r.headers.get("cache-control")).toBe("private, no-store");
    expect([await ouverte(m.un), await ouverte(m.deux)]).toEqual([true, true]);
  });

  it("espace éteint, ou hors du français : 404 neutre, rien n'est fermé", async () => {
    const m = await deuxAppareils(await fiche());
    await reglerEspace("eteint");
    const reponses = [await poster(sortie, m.un)];
    await reglerEspace("ouvert");
    reponses.push(await poster(sortie, m.un, {}, "en"));
    for (const r of reponses) {
      expect([r.status, await r.text(), cookies(r)]).toEqual([404, "not found", []]);
      expect(r.headers.get("cache-control")).toBe("private, no-store");
      expect(r.headers.get("referrer-policy")).toBe("no-referrer");
    }
    expect([await ouverte(m.un), await ouverte(m.deux)]).toEqual([true, true]);
  });

  it("double clic, simultané ou non, puis sans cookie ou avec n'importe quoi : même réponse", async () => {
    const m = await deuxAppareils(await fiche());
    const clics = await Promise.all([poster(sortie, m.un), poster(sortie, m.un)]);
    clics.push(await poster(sortie, m.un));
    for (const jeton of [null, "x", nouveauJeton()]) clics.push(await poster(sortie, jeton));
    for (const r of clics) {
      attendreSortie(r);
      expect(r.headers.get("cache-control")).toBe("private, no-store");
    }
    expect([await ouverte(m.un), await ouverte(m.deux)]).toEqual([false, sortie === "appareil"]);
  });

  it("journal des accès en panne : la sortie se fait quand même, et n'y écrit rien", async () => {
    const f = await fiche();
    const m = await deuxAppareils(f);
    const lignes = () => prisma.espaceClientJournal.count({ where: { clientId: f } });
    const avant = await lignes();
    await prisma.$executeRawUnsafe(
      `ALTER TABLE "espace_client_journal" ADD CONSTRAINT "panne_d_essai" CHECK (false) NOT VALID`,
    );
    try {
      attendreSortie(await poster(sortie, m.un));
    } finally {
      await prisma.$executeRawUnsafe(
        `ALTER TABLE "espace_client_journal" DROP CONSTRAINT "panne_d_essai"`,
      );
    }
    expect([await ouverte(m.un), await ouverte(m.deux)]).toEqual([false, sortie === "appareil"]);
    expect(await lignes()).toBe(avant);
    const { revokedAt } = await prisma.espaceClientSession.findUniqueOrThrow({
      where: { tokenHash: hacherToken(m.un) },
    });
    expect(revokedAt).not.toBeNull();
  });
});

describe("partout, en même temps qu'autre chose", () => {
  /** Tient la fiche et le membre, comme une entrée en cours, pendant que `geste` attend. */
  async function pendant(
    clientId: string,
    membreId: string,
    geste: () => Promise<void>,
    puis: (tx: Tx) => Promise<void>,
  ) {
    let fini: Promise<void> = Promise.resolve();
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM clients WHERE id = ${clientId}::uuid FOR NO KEY UPDATE`;
      await tx.$queryRaw`SELECT id FROM espace_client_membres WHERE id = ${membreId}::uuid FOR UPDATE`;
      fini = geste();
      await vi.waitFor(async () => {
        const [r] = await prisma.$queryRaw<{ n: bigint }[]>`
          SELECT count(*) AS n FROM pg_stat_activity
          WHERE datname = current_database() AND wait_event_type = 'Lock'`;
        expect(Number(r?.n)).toBeGreaterThan(0);
      });
      await puis(tx);
    });
    await fini;
  }
  type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];
  const neuve = (membreId: string, jeton: string) => ({
    membreId,
    tokenHash: hacherToken(jeton),
    lastUsedAt: new Date(),
    expiresAt: new Date(Date.now() + 86_400_000),
  });

  it("une entrée en cours est attendue, puis fermée aussi", async () => {
    const f = await fiche();
    const m = await deuxAppareils(f);
    const jeton = nouveauJeton();
    await pendant(
      f,
      m.membreId,
      () => fermerSessionsDuMembre(m.un),
      async (tx) => void (await tx.espaceClientSession.create({ data: neuve(m.membreId, jeton) })),
    );
    expect(await ouverte(jeton)).toBe(false);
  });

  it("un clic en retard, d'une session fermée entre-temps, ne coupe pas l'entrée faite depuis", async () => {
    const f = await fiche();
    const m = await deuxAppareils(f);
    const jeton = nouveauJeton();
    await pendant(
      f,
      m.membreId,
      () => fermerSessionsDuMembre(m.un),
      async (tx) => {
        await tx.espaceClientSession.updateMany({
          where: { membreId: m.membreId },
          data: { revokedAt: new Date() },
        });
        await tx.espaceClientSession.create({ data: neuve(m.membreId, jeton) });
      },
    );
    expect(await ouverte(jeton)).toBe(true);
  });
});
