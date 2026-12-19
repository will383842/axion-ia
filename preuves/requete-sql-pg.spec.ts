// @vitest-environment node
/**
 * Relecture PR #4092 — essais sur un VRAI Postgres jetable (vrai client Prisma).
 * Données fictives uniquement. Lancer :
 *   DATABASE_URL=postgresql://postgres@127.0.0.1:5433/axion_test SKIP_ENV_VALIDATION=true \
 *   pnpm exec vitest run --config vitest.integration.config.ts tests/integration/verdict-4092
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const journal = vi.hoisted(() => ({
  alertes: [] as Array<{ code: string; jobId: string; message: string }>,
  erreurs: [] as string[],
}));

vi.mock("@/server/queue/queues", async () => {
  const { prisma } = await import("@/lib/prisma");
  return {
    enqueueEmail: vi.fn(
      async (
        template: string,
        to: string,
        _l: string,
        payload: { code?: string; message?: string },
        opts: { jobId: string },
      ) => {
        journal.alertes.push({
          code: String(payload.code ?? template),
          jobId: opts.jobId,
          message: String(payload.message ?? ""),
        });
        await prisma.emailLog.create({
          data: { template, recipient: to, jobId: opts.jobId, status: "sent" },
        });
        return { enqueued: true };
      },
    ),
  };
});
vi.mock("@sentry/nextjs", () => ({
  captureException: vi.fn((e: unknown) => journal.erreurs.push(String(e))),
  captureMessage: vi.fn(),
  withScope: vi.fn((f: (s: unknown) => void) =>
    f({ setTag() {}, setExtra() {}, setContext() {}, setLevel() {} }),
  ),
}));
vi.mock("@/server/queue/lib/sentry-worker", async (orig) => ({
  ...(await orig<object>()),
  captureWorkerError: vi.fn((_a: unknown, _b: unknown, _c: unknown, e: unknown) =>
    journal.erreurs.push(String((e as Error)?.message ?? e)),
  ),
}));
vi.mock("@/features/apporteurs-reseau/facturation", async (orig) => ({
  ...(await orig<object>()),
  facturerCommissionsDues: vi.fn(async () => ({
    autofactures: 0,
    commissions: 0,
    ecartees: 0,
    erreurs: 0,
  })),
}));
vi.mock("@/features/apporteurs-reseau/avoir-client", () => ({
  reprendreApresAvoirsClients: vi.fn(async () => ({})),
}));
vi.mock("@/features/apporteurs-reseau/manquement", async (orig) => ({
  ...(await orig<object>()),
  regenererAvoirsSansPiece: vi.fn(async () => 0),
}));

import { prisma } from "@/lib/prisma";
import { passerFacturationApporteurs } from "@/features/apporteurs-reseau/passage-quotidien";

const MAINTENANT = new Date("2026-07-09T08:00:00Z");
const J = (s: string) => new Date(`${s}T00:00:00Z`);

function sirenValide(): string {
  for (;;) {
    const b = String(100_000_000 + Math.floor(Math.random() * 800_000_000)).slice(0, 8);
    for (let k = 0; k < 10; k++) {
      const s = b + k;
      let somme = 0;
      for (let i = 0; i < 9; i++) {
        let c = Number(s[8 - i]);
        if (i % 2 === 1) {
          c *= 2;
          if (c > 9) c -= 9;
        }
        somme += c;
      }
      if (somme % 10 === 0) return s;
    }
  }
}
function siretDe(siren: string): string {
  for (let n = 0; n < 100000; n++) {
    const s = `${siren}${String(n).padStart(5, "0")}`;
    let somme = 0;
    for (let i = 0; i < 14; i++) {
      let c = Number(s[13 - i]);
      if (i % 2 === 1) {
        c *= 2;
        if (c > 9) c -= 9;
      }
      somme += c;
    }
    if (somme % 10 === 0) return s;
  }
  throw new Error("siret");
}
const u = () => randomUUID().slice(0, 8);

async function apporteur(o: Record<string, unknown> = {}) {
  return prisma.apporteurReseau.create({
    data: {
      prenom: "Test",
      nom: "Fictif",
      email: `t-${u()}@exemple.invalid`,
      emailHash: randomUUID().replace(/-/g, "") + u(),
      statut: "signe",
      signeParApporteurAt: J("2026-01-01"),
      signeParSocieteAt: J("2026-01-02"),
      signatureApporteur: { version: "2.8" },
      ...o,
    } as never,
  });
}

async function presentation(
  apporteurId: string,
  siren: string,
  o: { recueAt?: Date; confirmeeAt?: Date | null; reserveeJusquAt?: Date; email?: string } = {},
) {
  const confirmee = !!o.confirmeeAt;
  const p = await prisma.presentationEntreprise.create({
    data: {
      apporteurId,
      siren,
      denomination: "Entreprise fictive",
      personneNom: "Contact fictif",
      personneEmail: o.email ?? "contact@exemple.invalid",
      recueAt: o.recueAt ?? J("2026-03-10"),
      statut: confirmee ? "confirmee" : "reservee",
      confirmeeAt: o.confirmeeAt ?? null,
      protegeeJusquAt: confirmee ? J("2026-09-12") : null,
    },
  });
  if (!confirmee)
    await prisma.presentationReservation.create({
      data: {
        presentationId: p.id,
        regle: "rendez_vous",
        reserveeJusquAt: o.reserveeJusquAt ?? J("2026-05-09"),
      },
    });
  return p;
}

async function commande(
  siren: string | null,
  o: {
    sentAt?: Date;
    acceptedAt?: Date;
    devisSiret?: string | null;
    clientSiret?: string | null;
    factures?: Array<{ ht: number; statut?: string }>;
    totalHt?: number;
    contactEmail?: string;
  } = {},
) {
  const client = await prisma.client.create({
    data: {
      numero: `CLI-${u()}`,
      raisonSociale: "Client fictif",
      siren,
      siret: o.clientSiret ?? null,
      contactEmail: o.contactEmail ?? null,
    } as never,
  });
  const factures = o.factures ?? [{ ht: 400_000 }];
  const total = o.totalHt ?? factures.reduce((s, f) => s + f.ht, 0);
  const devis = await prisma.devis.create({
    data: {
      numero: `DEV-${u()}`,
      clientId: client.id,
      lignes: [],
      montantTotalHtCents: total,
      mentionTva: "TVA 20 %",
      dateValidite: J("2026-12-31"),
      statut: "accepte",
      sentAt: o.sentAt ?? J("2026-03-15"),
      createdAt: J("2026-03-14"),
      acceptedAt: o.acceptedAt ?? J("2026-03-20"),
    } as never,
  });
  if (o.devisSiret)
    await prisma.devisEtablissement.create({
      data: { devisId: devis.id, siret: o.devisSiret } as never,
    });
  const fs = [];
  for (const f of factures)
    fs.push(
      await prisma.factureFormation.create({
        data: {
          numero: `FAC-${u()}`,
          destinataire: "entreprise",
          destinataireNom: "Client fictif",
          montantHtCents: f.ht,
          statut: f.statut ?? "payee",
          clientId: client.id,
          devisId: devis.id,
          activite: "implementation",
          emiseAt: J("2026-06-01"),
          lignes: [],
        } as never,
      }),
    );
  return { client, devis, factures: fs };
}

const commissionsDe = (factureIds: string[]) =>
  prisma.commissionApporteur.findMany({ where: { factureId: { in: factureIds } } });
const aAttribuer = (factureIds: string[]) =>
  prisma.commandeAAttribuer.findMany({ where: { factureId: { in: factureIds } } });

beforeEach(() => {
  journal.alertes = [];
  journal.erreurs = [];
});
afterAll(async () => prisma.$disconnect());



import { readFileSync } from "node:fs";
describe("requête SQL du premier passage", () => {
  it("compte avant passage = lignes à attribuer créées par le passage", async () => {
    const sql = readFileSync("preuves/requete-premier-passage.sql", "utf8")
      .split("\n").filter((l) => !/^(BEGIN|ROLLBACK)/.test(l) && !/^--/.test(l)).join("\n").replace(/;\s*$/, "");
    const avant = await prisma.commandeAAttribuer.count();
    const nCommissions = await prisma.commissionApporteur.count();
    const a = await apporteur();
    const s1 = sirenValide(), s2 = sirenValide(), s3 = sirenValide(), s4 = sirenValide();
    for (const s of [s1, s2, s3, s4]) await presentation(a.id, s);
    await prisma.priseEnChargeSociete.create({
      data: { siren: s2, enregistreeAt: J("2026-03-01"), reserveeJusquAt: J("2026-06-01"), parId: "test" } as never,
    });
    await commande(s1, { sentAt: J("2026-03-01") }); // devis antérieur
    await commande(s2); // société première
    await commande(null, { devisSiret: siretDe(s3) }); // rattrapage SIREN du devis
    await commande(s4); // ordinaire
    const r = (await prisma.$queryRawUnsafe(sql)) as Array<Record<string, bigint>>;
    console.log("SQL", JSON.stringify(r, (_k, v) => (typeof v === "bigint" ? Number(v) : v)));
    await passerFacturationApporteurs(MAINTENANT);
    const crees = (await prisma.commandeAAttribuer.count()) - avant;
    const nouvelles = (await prisma.commissionApporteur.count()) - nCommissions;
    console.log("PASSAGE à attribuer créées", crees, "commissions créées", nouvelles);
    expect(Number(r[0]!.passeraient_a_attribuer)).toBe(crees);
    expect(Number(r[0]!.commission_naitrait_sans_alerte)).toBe(nouvelles);
  });
});
