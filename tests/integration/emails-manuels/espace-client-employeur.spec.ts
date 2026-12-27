/**
 * Espace client (ADR 0086, lot L7) : l'employeur d'une place, par la VRAIE action de la console, contre un
 * vrai Postgres migré. Sans `DATABASE_URL`, il ÉCHOUE. Rangé ici, car Gate D joue ce dossier.
 */
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ userId: "" }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/server/actions/knowledge/_guards", () => {
  const s = async () => ({ userId: h.userId, role: "super_admin", email: "dir@exemple.invalid" });
  return {
    requireAdminRead: s,
    requireAdminWrite: s,
    requireAdminPublish: s,
    requireAdminDelete: s,
    requireSuperAdmin: s,
  };
});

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
const { setEnrollmentFinancementAction } =
  await import("../../../src/server/actions/qualiopi/inter-entreprises");

const MARQUE = `ec-employeur-${randomUUID().slice(0, 8)}`;
let n = 0;
const numero = () => `${MARQUE}-${++n}`;
let formationId = "";
let [a, b] = ["", ""];

const fiche = async () =>
  (
    await prisma.client.create({
      data: { numero: numero(), type: "entreprise", raisonSociale: "Société d'essai" },
    })
  ).id;

async function place(p: { inter?: boolean; employeur?: string | null } = {}) {
  const session = await prisma.trainingSession.create({
    data: {
      numero: numero(),
      titreSession: "Session d'essai",
      formationId,
      dateDebut: new Date("2027-03-01T09:00:00Z"),
      dateFin: new Date("2027-03-01T17:00:00Z"),
      modalite: "presentiel",
      montantHtCents: 100_000,
      nbParticipantsPrevus: 2,
      clientId: a,
      interEntreprises: p.inter ?? false,
    },
  });
  const t = await prisma.trainee.create({
    data: { nom: "Essai", prenom: "Alix", email: `${numero()}@exemple.invalid` },
  });
  const e = await prisma.enrollment.create({
    data: { sessionId: session.id, traineeId: t.id, clientId: p.employeur ?? null },
  });
  return { id: e.id, sessionId: session.id };
}
const convention = (sessionId: string) =>
  prisma.documentGenere.create({
    data: {
      type: "convention",
      numero: numero(),
      sessionId,
      clientId: a,
      hashSha256: "0".repeat(64),
      suppressionPrevueAt: new Date("2031-01-01"),
    },
  });
const lue = (id: string) =>
  prisma.enrollment.findUniqueOrThrow({
    where: { id },
    select: { clientId: true, montantHtCents: true },
  });

beforeAll(async () => {
  const admin = await prisma.adminUser.create({
    data: { name: "Direction (essai)", email: `${MARQUE}@exemple.invalid`, passwordHash: "x" },
  });
  h.userId = admin.id;
  const offre = await prisma.offreSite.create({
    data: {
      code: MARQUE,
      titreFr: "Offre d'essai",
      slug: MARQUE,
      formatPedagogique: "collectif_1jour",
      anglePedagogiqueFr: "Essai",
      publicViseFr: "Essai",
      dureeHeuresMin: 7,
      dureeHeuresMax: 7,
      tarifType: "sur_devis",
      promessePrincipaleFr: "Essai",
    },
  });
  const f = await prisma.formation.create({
    data: {
      numero: MARQUE,
      slug: MARQUE,
      titre: "Formation d'essai",
      offreSiteId: offre.id,
      dureeHeures: 7,
    },
  });
  formationId = f.id;
  [a, b] = [await fiche(), await fiche()];
});

afterAll(async () => {
  verifierBaseJetable();
  const marque = { startsWith: MARQUE };
  await prisma.$transaction(async (tx) => {
    // Journaux en ajout seul : les déclencheurs se taisent le temps du ménage.
    await tx.$executeRawUnsafe("SET LOCAL session_replication_role = replica");
    await tx.activityLog.deleteMany({ where: { adminUserId: h.userId } });
    await tx.documentGenere.deleteMany({ where: { numero: marque } });
    await tx.enrollment.deleteMany({ where: { session: { numero: marque } } });
    await tx.trainingSession.deleteMany({ where: { numero: marque } });
    await tx.trainee.deleteMany({ where: { email: marque } });
    await tx.formation.deleteMany({ where: { numero: MARQUE } });
    await tx.offreSite.deleteMany({ where: { code: MARQUE } });
    await tx.client.deleteMany({ where: { numero: marque } });
    await tx.adminUser.deleteMany({ where: { id: h.userId } });
  });
});

describe("l'employeur d'une place", () => {
  it("intra : un autre employeur est refusé et rien n'est écrit, pas même les autres champs", async () => {
    const p = await place();
    const r = await setEnrollmentFinancementAction({
      enrollmentId: p.id,
      clientId: b,
      montantHtEuros: 10,
    });
    expect(r).toEqual({ error: expect.stringContaining("intra-entreprise") });
    expect(await lue(p.id)).toEqual({ clientId: null, montantHtCents: null });
  });

  it("intra : l'entreprise de la session, puis vide", async () => {
    const p = await place();
    for (const clientId of [a, null]) {
      const r = await setEnrollmentFinancementAction({ enrollmentId: p.id, clientId });
      expect(r).toEqual({ data: { enrollmentId: p.id } });
      expect((await lue(p.id)).clientId).toBe(clientId);
    }
  });

  it("intra : un employeur ancien et incohérent n'empêche pas de changer le reste", async () => {
    const p = await place({ employeur: b });
    await convention(p.sessionId);
    const r = await setEnrollmentFinancementAction({
      enrollmentId: p.id,
      clientId: b,
      montantHtEuros: 10,
    });
    expect(r).toEqual({ data: { enrollmentId: p.id } });
    expect(await lue(p.id)).toEqual({ clientId: b, montantHtCents: 1000 });
  });

  it("inter : libre, puis figé par la convention émise, puis libre une fois annulée", async () => {
    const p = await place({ inter: true });
    const donner = (clientId: string) =>
      setEnrollmentFinancementAction({ enrollmentId: p.id, clientId });
    expect(await donner(b)).toEqual({ data: { enrollmentId: p.id } });
    const c = await convention(p.sessionId);
    expect(await donner(a)).toEqual({ error: expect.stringContaining("convention") });
    expect((await lue(p.id)).clientId).toBe(b);
    await prisma.documentGenere.update({
      where: { id: c.id },
      data: { annuleeAt: new Date(), annuleeMotif: "Annulée pour l'essai" },
    });
    expect(await donner(a)).toEqual({ data: { enrollmentId: p.id } });
  });
});
