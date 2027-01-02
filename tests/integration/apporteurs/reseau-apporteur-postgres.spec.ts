/**
 * Réseau apporteurs vers le CRM (V2-24) : les filtres et l'ÉCRITURE CONDITIONNELLE de
 * l'acquittement joués contre un vrai Postgres. Le réseau (`fetch`) est une doublure.
 *
 *   DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/reseau-apporteur-postgres.spec.ts
 *
 * Sème ses propres lignes et les supprime. Sans `DATABASE_URL` jetable, il est sauté.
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

describe.skipIf(!jetable)("réseau apporteurs : écriture conditionnelle sur Postgres réel", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let balayer: typeof import("@/server/crm-sync/reseau-apporteur").balayerReseauApporteurs;
  const id = randomUUID();
  const sansCle = randomUUID();
  const chiffreFactice = `enc:v2:${"0".repeat(24)}:00:${"0".repeat(32)}`;
  const ancienne = `ancienne-${id}`.slice(0, 64);
  const T0 = new Date("2026-12-23T12:00:00.000Z");

  beforeAll(async () => {
    vi.stubEnv("CRM_SYNC_ENABLED", "true");
    vi.stubEnv("CRM_SYNC_RESEAU_ENABLED", "true");
    vi.stubEnv(
      "CRM_RESEAU_URL",
      "https://crm.exemple.invalid/api/internal/partners/v1/reseau-apporteur-synchro",
    );
    vi.stubEnv("CRM_RESEAU_KID", "kid-1");
    vi.stubEnv("CRM_RESEAU_SECRET", "x".repeat(40));
    ({ prisma } = await import("@/lib/prisma"));
    ({ balayerReseauApporteurs: balayer } = await import("@/server/crm-sync/reseau-apporteur"));
    for (const [ligne, contratSigneCle] of [
      [id, "essai/contrat.pdf"],
      [sansCle, null],
    ] as const) {
      await prisma.apporteurReseau.create({
        data: {
          id: ligne,
          prenom: "Alex",
          nom: "Essai",
          email: `${ligne}@exemple.invalid`,
          emailHash: ligne,
          statut: "signe",
          statutJuridique: "sas",
          signeParSocieteAt: new Date("2026-03-02T10:00:00Z"),
          contratSigneCle,
        },
      });
    }
    // Fiche accusée : seule elle part encore par la photo sans empreinte (§ m).
    const le = new Date("2026-12-01T00:00:00.000Z");
    await prisma.crmReseauSynchro.create({
      data: { apporteurId: id, dernierEssaiLe: le, acquitteLe: le },
    });
  });

  afterAll(async () => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    if (!prisma) return;
    await prisma.crmReseauSynchro.deleteMany({ where: { apporteurId: { in: [id, sansCle] } } });
    await prisma.emailOpposition.deleteMany({ where: { emailHash: ancienne } });
    // La ligne de changement d'adresse reste : la base interdit sa suppression.
    await prisma.apporteurReseau.deleteMany({ where: { id: { in: [id, sansCle] } } });
    await prisma.$disconnect();
  });

  const lire = () => prisma.crmReseauSynchro.findUnique({ where: { apporteurId: id } });
  const reponse = () =>
    new Response(JSON.stringify({ ok: true, resultat: "cree" }), { status: 200 });

  it("acquitte une ligne neuve, puis n'écrase pas un acquittement plus récent", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => reponse()),
    );
    await balayer(T0);
    expect(await lire()).toMatchObject({ version: 1, emisLe: T0, dernierCode: "200_cree" });
    expect(
      await prisma.crmReseauSynchro.findUnique({ where: { apporteurId: sansCle } }),
    ).toBeNull();

    const plusTard = new Date(T0.getTime() + 3_600_000);
    await prisma.apporteurReseau.update({
      where: { id },
      data: { statutJuridique: "micro_entrepreneur" },
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        await prisma.crmReseauSynchro.update({
          where: { apporteurId: id },
          data: { emisLe: plusTard, empreinte: "a".repeat(64), version: 5 },
        });
        return reponse();
      }),
    );
    await balayer(new Date(T0.getTime() + 60_000));
    expect(await lire()).toMatchObject({
      version: 5,
      emisLe: plusTard,
      empreinte: "a".repeat(64),
    });
  });

  it("marque sur l'ancienne adresse puis retirée : « suspendu » puis « actif »", async () => {
    const statuts: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init: RequestInit) => {
        statuts.push((JSON.parse(init.body as string) as { statut: string }).statut);
        return reponse();
      }),
    );
    const plus = (heures: number) => new Date(T0.getTime() + heures * 3_600_000);
    await prisma.apporteurChangementEmail.create({
      data: {
        apporteurId: id,
        statut: "confirmee",
        origine: "console",
        // Format exigé par la contrainte CHECK ; valeurs factices, jamais déchiffrées ici.
        ancienEmail: chiffreFactice,
        nouvelEmail: chiffreFactice,
        ancienEmailHash: ancienne,
        nouvelEmailHash: id,
        ancienMasque: "a***@exemple.invalid",
        nouveauMasque: "b***@exemple.invalid",
        confirmeeAt: T0,
      },
    });
    await prisma.emailOpposition.create({
      data: { emailHash: ancienne, effacementDemandeLe: T0 },
    });
    await balayer(plus(2));
    expect(statuts).toEqual(["suspendu"]);

    await prisma.emailOpposition.updateMany({
      where: { emailHash: ancienne },
      data: { effacementDemandeLe: null },
    });
    await balayer(plus(3));
    expect(statuts).toEqual(["suspendu", "actif"]);
  });

  it("dossier marqué essai après l'acquittement : retrait, puis plus rien", async () => {
    const statuts: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init: RequestInit) => {
        const corps = JSON.parse(init.body as string) as Record<string, string>;
        if (corps["reference_externe"] === `site:apporteur:${id}`) statuts.push(corps["statut"]!);
        return reponse();
      }),
    );
    const plus = (heures: number) => new Date(T0.getTime() + heures * 3_600_000);
    await prisma.apporteurReseau.update({
      where: { id },
      data: { noteInterne: "ESSAI recette 28/12 : dossier d'essai" },
    });
    await balayer(plus(10));
    await balayer(plus(24 * 9));
    expect(statuts).toEqual(["termine"]);
    await prisma.apporteurReseau.update({ where: { id }, data: { noteInterne: null } });
  });
});
