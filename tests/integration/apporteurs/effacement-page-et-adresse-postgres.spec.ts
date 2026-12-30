/**
 * RECETTE FINALE (sécurité) contre un VRAI Postgres.
 *   · S1 : une adresse mise à l'écart ne reçoit plus l'alerte « Ce n'est pas moi » : elle ne se change plus.
 *   · S2 : une demande d'effacement ne retire rien d'elle-même, mais l'alerte dit que la page publique est en
 *     ligne et où la retirer ; l'effacement fait à la main la retire.
 *
 *     DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/effacement-page-et-adresse-postgres.spec.ts
 *
 * Sème ses propres lignes (adresses en `.test`) et les supprime. Sans base jetable, il se SAUTE. La file
 * d'e-mails est une doublure : aucun Redis, aucun e-mail.
 */
// @vitest-environment node

import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const url = process.env["DATABASE_URL"];
const jetable = (() => {
  if (!url) return false;
  try {
    const u = new URL(url);
    const base = decodeURIComponent(u.pathname.replace(/^\//, ""));
    return (
      ["localhost", "127.0.0.1", "postgres"].includes(u.hostname) &&
      (/test/i.test(base) || base === "axion_ia_ci") &&
      process.env["NODE_ENV"] !== "production"
    );
  } catch {
    return false;
  }
})();

// Le service d'alertes tire `next-auth`, qui ne se charge pas hors de Next : aucune session n'est lue ici.
vi.mock("next-auth", () => ({
  default: () => ({ handlers: {}, auth: async () => null, signIn: vi.fn(), signOut: vi.fn() }),
}));
vi.mock("next-auth/providers/credentials", () => ({ default: () => ({}) }));
const envois: string[] = [];
vi.mock("@/server/queue/queues", () => ({
  emailsQueue: null,
  enqueueEmail: async (template: string) => {
    envois.push(template);
    return { enqueued: true };
  },
}));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async () => ({ allowed: true, remaining: 1, retryAfter: 0 }),
}));

describe.skipIf(!jetable)("effacement demandé : adresse et page publique sur Postgres réel", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let pii: typeof import("@/lib/pii-crypto");
  let hash: typeof import("@/lib/security/email-hash").hashEmailForLookup;
  const apporteurs: string[] = [];
  const membres: string[] = [];
  const adresses: string[] = [];
  const avant = {
    changement: process.env["APPORTEUR_CHANGEMENT_EMAIL_ENABLED"],
    auth: process.env["AUTH_SECRET"],
    pii: process.env["PII_ENCRYPTION_KEY"],
  };

  beforeAll(async () => {
    process.env["AUTH_SECRET"] ??= "secret-de-test-auth";
    process.env["PII_ENCRYPTION_KEY"] ??= "ab".repeat(32);
    process.env["APPORTEUR_CHANGEMENT_EMAIL_ENABLED"] = "true";
    ({ prisma } = await import("@/lib/prisma"));
    pii = await import("@/lib/pii-crypto");
    ({ hashEmailForLookup: hash } = await import("@/lib/security/email-hash"));
  });

  afterAll(async () => {
    const empreintes = adresses.map((a) => hash(a)!);
    await prisma.teamMember.deleteMany({ where: { id: { in: membres } } });
    // Une demande de changement est une preuve que la base refuse de supprimer : sa fiche reste avec elle.
    const preuves = await prisma.apporteurChangementEmail.findMany({
      where: { apporteurId: { in: apporteurs } },
      select: { apporteurId: true },
    });
    const gardes = new Set(preuves.map((l) => l.apporteurId));
    await prisma.apporteurReseau.deleteMany({
      where: { id: { in: apporteurs.filter((id) => !gardes.has(id)) } },
    });
    await prisma.emailOpposition.deleteMany({ where: { emailHash: { in: empreintes } } });
    for (const [cle, valeur] of [
      ["APPORTEUR_CHANGEMENT_EMAIL_ENABLED", avant.changement],
      ["AUTH_SECRET", avant.auth],
      ["PII_ENCRYPTION_KEY", avant.pii],
    ] as const) {
      if (valeur === undefined) delete process.env[cle];
      else process.env[cle] = valeur;
    }
    await prisma.$disconnect();
  });

  async function apporteur(): Promise<{ id: string; email: string }> {
    const email = `recette-${randomUUID()}@exemple.test`;
    adresses.push(email);
    const a = await prisma.apporteurReseau.create({
      data: {
        prenom: pii.encryptPii("Test")!,
        nom: pii.encryptPii("Recette")!,
        email: pii.encryptPii(email)!,
        emailHash: hash(email)!,
        statut: "signe",
      },
      select: { id: true },
    });
    apporteurs.push(a.id);
    return { id: a.id, email };
  }

  async function page(
    a: { id: string; email: string },
    etat: { status: string; provisoireEnLigneAt?: Date },
  ): Promise<string> {
    const m = await prisma.teamMember.create({
      data: {
        slug: `recette-${randomUUID()}`,
        category: "apporteur",
        firstName: "Test",
        jobTitle: "Apporteur",
        apporteurReseauId: a.id,
        contactEmailHash: hash(a.email)!,
        ...etat,
      },
      select: { id: true },
    });
    membres.push(m.id);
    return m.id;
  }

  const alerteDe = async (email: string) => {
    const { cibleIdAlerteDepuisEmpreinte, CODE_ALERTE_EFFACEMENT } =
      await import("@/server/rgpd/constantes");
    return prisma.alerteSysteme.findFirstOrThrow({
      where: {
        code: CODE_ALERTE_EFFACEMENT,
        cibleId: cibleIdAlerteDepuisEmpreinte(hash(email)!),
      },
    });
  };

  const ecarter = async (email: string) => {
    const { ecarterPourDemandeEffacement } =
      await import("@/server/rgpd/ecarter-au-lieu-d-effacer");
    return ecarterPourDemandeEffacement({ email, origine: "libre-service" });
  };

  it("S1 : adresse mise à l'écart, la demande de changement est refusée sans ligne ni message", async () => {
    const { demanderChangementEmail } =
      await import("@/features/apporteurs-reseau/changement-email");
    const demander = (id: string) =>
      demanderChangementEmail({
        apporteurId: id,
        nouvelleAdresse: `nouvelle-${randomUUID()}@exemple.test`,
        ip: null,
        userAgent: null,
        origine: "espace",
      });
    const temoin = await apporteur();
    expect(await demander(temoin.id)).toMatchObject({ ok: true });

    const ecartee = await apporteur();
    await ecarter(ecartee.email);
    envois.length = 0;
    expect(await demander(ecartee.id)).toMatchObject({ ok: false, code: "impossible" });
    expect(
      await prisma.apporteurChangementEmail.count({ where: { apporteurId: ecartee.id } }),
    ).toBe(0);
    expect(envois).toEqual([]);
  });

  it("S2 : la demande ne retire rien, l'alerte dit que la page est en ligne et où la retirer", async () => {
    const a = await apporteur();
    const membre = await page(a, { status: "publie" });
    const r = await ecarter(a.email);
    expect(r.pagePublique).toBe(true);
    expect((await prisma.teamMember.findUniqueOrThrow({ where: { id: membre } })).status).toBe(
      "publie",
    );
    const alerte = await alerteDe(a.email);
    expect(alerte.message).toContain("Page publique en ligne : la retirer");
    expect(alerte.metadata).toMatchObject({ pagePublique: { type: "TeamMember", id: membre } });
  });

  it("S2 : page provisoire, le lien mène à la fiche apporteur, qui porte le geste", async () => {
    const a = await apporteur();
    await page(a, { status: "brouillon", provisoireEnLigneAt: new Date() });
    await ecarter(a.email);
    expect((await alerteDe(a.email)).metadata).toMatchObject({
      pagePublique: { type: "ApporteurReseau", id: a.id },
    });
  });

  it("S2 : sans page en ligne, l'alerte n'en parle pas", async () => {
    const a = await apporteur();
    await page(a, { status: "retire" });
    const r = await ecarter(a.email);
    expect(r.pagePublique).toBeUndefined();
    expect((await alerteDe(a.email)).message).not.toContain("Page publique");
  });

  it("S2 : l'effacement fait à la main retire la page", async () => {
    const a = await apporteur();
    const membre = await page(a, { status: "publie" });
    const { effacerApporteurALaMain } =
      await import("@/features/apporteurs-reseau/effacement-manuel");
    expect(await effacerApporteurALaMain(a.email)).toMatchObject({
      apporteur: "efface",
      pagePublique: true,
    });
    const m = await prisma.teamMember.findUniqueOrThrow({ where: { id: membre } });
    expect(m.status).toBe("retire");
    expect(m.showOnMap).toBe(false);
  });
});
