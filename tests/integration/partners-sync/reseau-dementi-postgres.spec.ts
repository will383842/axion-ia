/**
 * Démentis vers le CRM : les filtres (dont la relation apporteur), le gel de `emis_le` et la
 * réservation joués contre un vrai Postgres. Le réseau (`fetch`) est une doublure.
 *
 *   DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/partners-sync/reseau-dementi-postgres.spec.ts
 *
 * Sème ses propres lignes et les laisse en base jetable. Sans `DATABASE_URL` jetable, il est sauté.
 */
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

vi.mock("@/server/crm-sync/alerts", () => ({ alertCrmSync: vi.fn(async () => undefined) }));

describe.skipIf(!jetable)("démentis vers le CRM sur Postgres réel", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let balayer: typeof import("@/server/crm-sync/reseau-dementi").balayerDementisReseau;
  const apporteurId = randomUUID();
  const attendue = randomUUID();
  const nonConfirmee = randomUUID();
  const sansDeclaration = randomUUID();
  const T0 = new Date("2027-01-05T12:00:00.000Z");
  const envoyes: { corps: string; cle: string }[] = [];
  let repondre = () => new Response("", { status: 503 });

  beforeAll(async () => {
    vi.stubEnv("CRM_SYNC_ENABLED", "true");
    vi.stubEnv("CRM_SYNC_RESEAU_ENABLED", "true");
    vi.stubEnv("CRM_SYNC_RESEAU_DECLARATIONS_ENABLED", "true");
    vi.stubEnv("CRM_SYNC_RESEAU_DEMENTIS_ENABLED", "true");
    vi.stubEnv(
      "CRM_RESEAU_URL",
      "https://crm.exemple.invalid/api/internal/partners/v1/reseau-apporteur-synchro",
    );
    vi.stubEnv("CRM_RESEAU_KID", "kid-1");
    vi.stubEnv("CRM_RESEAU_SECRET", "x".repeat(40));
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init: RequestInit) => {
        const corps = init.body as string;
        // La base peut porter d'autres démentis : seuls les nôtres sont comptés.
        if (!corps.includes(apporteurId)) {
          return new Response(JSON.stringify({ ok: true, resultat: "deja_dementie" }));
        }
        envoyes.push({ corps, cle: new Headers(init.headers).get("Idempotency-Key")! });
        return repondre();
      }),
    );
    ({ prisma } = await import("@/lib/prisma"));
    ({ balayerDementisReseau: balayer } = await import("@/server/crm-sync/reseau-dementi"));
    await prisma.apporteurReseau.create({
      data: {
        id: apporteurId,
        prenom: "Alex",
        nom: "Essai",
        email: `${apporteurId}@exemple.invalid`,
        emailHash: apporteurId,
        statut: "signe",
        statutJuridique: "sas",
        signeParApporteurAt: new Date("2026-03-01T10:00:00Z"),
        signeParSocieteAt: new Date("2026-03-02T10:00:00Z"),
        contratSigneCle: "essai/contrat.pdf",
      },
    });
    await prisma.crmReseauSynchro.create({ data: { apporteurId, emisLe: T0, acquitteLe: T0 } });
    for (const [id, confirmeLe, declaree] of [
      [attendue, T0, true],
      [nonConfirmee, null, true],
      [sansDeclaration, T0, false],
    ] as const) {
      await prisma.presentationEntreprise.create({
        data: {
          id,
          apporteurId,
          siren: "111111111",
          denomination: "Essai",
          personneNom: "essai",
          personneEmail: "essai",
          recueAt: T0,
          statut: "dementie",
        },
      });
      await prisma.crmReseauDementi.create({
        data: { presentationId: id, dementiPar: "personne", saisiLe: T0, confirmeLe },
      });
      if (declaree) {
        await prisma.crmReseauDeclarationSynchro.create({
          data: { presentationId: id, emisLe: T0 },
        });
      }
    }
  });

  afterAll(async () => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    await prisma?.$disconnect();
  });

  const lire = (presentationId: string) =>
    prisma.crmReseauDementi.findUniqueOrThrow({ where: { presentationId } });

  it("503 puis reprise identique, un seul envoi à deux, puis plus rien", async () => {
    for (let tour = 0; tour < 50 && envoyes.length === 0; tour += 1) await balayer(T0);
    expect(envoyes).toHaveLength(1);
    expect(await lire(attendue)).toMatchObject({ emisLe: T0, essais: 1, dernierCode: "503" });

    repondre = () =>
      new Response(JSON.stringify({ ok: true, resultat: "presentation_dementie" }), {
        status: 200,
      });
    const plusTard = new Date(T0.getTime() + 15 * 60_000);
    await Promise.all([balayer(plusTard), balayer(plusTard)]);
    for (let tour = 0; tour < 50 && envoyes.length < 2; tour += 1) await balayer(plusTard);
    expect(envoyes).toHaveLength(2);
    expect(envoyes[1]).toEqual(envoyes[0]);
    const acquittee = await lire(attendue);
    expect(acquittee).toMatchObject({ essais: 2, resultat: "acquitte", emisLe: T0 });
    expect(acquittee.acquitteLe).not.toBeNull();

    await balayer(plusTard);
    expect(envoyes).toHaveLength(2);
    for (const id of [nonConfirmee, sansDeclaration]) {
      expect(await lire(id)).toMatchObject({ emisLe: null, essais: 0 });
    }
  });

  it("photo « ignorée » par le CRM : le démenti part ; refusée (422) : il ne part pas", async () => {
    const cas = [
      { apporteur: randomUUID(), presentation: randomUUID(), code: "200_ignore" },
      { apporteur: randomUUID(), presentation: randomUUID(), code: "422" },
    ];
    for (const c of cas) {
      await prisma.apporteurReseau.create({
        data: {
          id: c.apporteur,
          prenom: "Alex",
          nom: "Essai",
          email: `${c.apporteur}@exemple.invalid`,
          emailHash: c.apporteur,
          statut: "signe",
          statutJuridique: "sas",
          signeParApporteurAt: new Date("2026-03-01T10:00:00Z"),
          signeParSocieteAt: new Date("2026-03-02T10:00:00Z"),
          contratSigneCle: "essai/contrat.pdf",
        },
      });
      await prisma.crmReseauSynchro.create({
        data: {
          apporteurId: c.apporteur,
          emisLe: T0,
          acquitteLe: T0,
          refuseLe: T0,
          dernierCode: c.code,
        },
      });
      await prisma.presentationEntreprise.create({
        data: {
          id: c.presentation,
          apporteurId: c.apporteur,
          siren: "111111111",
          denomination: "Essai",
          personneNom: "essai",
          personneEmail: "essai",
          recueAt: T0,
          statut: "dementie",
        },
      });
      await prisma.crmReseauDementi.create({
        data: {
          presentationId: c.presentation,
          dementiPar: "personne",
          saisiLe: T0,
          confirmeLe: T0,
        },
      });
      await prisma.crmReseauDeclarationSynchro.create({
        data: { presentationId: c.presentation, emisLe: T0 },
      });
    }
    const [ignoree, refusee] = [cas[0]!.presentation, cas[1]!.presentation];

    for (let tour = 0; tour < 50 && !(await lire(ignoree)).acquitteLe; tour += 1) {
      await balayer(T0);
    }
    expect((await lire(ignoree)).acquitteLe).not.toBeNull();
    expect(await lire(refusee)).toMatchObject({ emisLe: null, essais: 0 });
  });
});
