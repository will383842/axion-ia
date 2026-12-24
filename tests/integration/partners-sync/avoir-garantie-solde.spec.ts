/**
 * AU32 — remboursement de garantie et solde par avoir, contre un VRAI Postgres, par la vraie
 * action de décision.
 *
 *   (1) un avoir de remboursement ne solde jamais la facture, ni ensuite un avoir ordinaire ;
 *   (2) TTC non renseigné : le dû se lit HT + TVA ;
 *   (3) garantie à deux factures contre un avoir du Hub : aucun interblocage.
 *
 * Joué par Gate D (`ci.yml`). Sans `DATABASE_URL`, ce fichier ÉCHOUE — il ne se saute pas.
 */
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { PrismaClient, type Prisma } from "../../../prisma/generated/client";
import { enregistrerDecisionGarantieJourneeIaAction } from "../../../src/server/actions/qualiopi/garanties-journee-ia";
import {
  enregistrerPaiementFacture,
  genererAvoirFacture,
} from "../../../src/server/qualiopi/financements/facture-libre";

const h = vi.hoisted(() => ({ adminId: "" }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireAdminWrite: vi.fn(),
  requireHabilitation: vi.fn(async () => ({ userId: h.adminId, role: "super_admin" })),
  logQualiopiActivity: vi.fn(),
  donneesJournalQualiopi: vi.fn(
    async (i: { action: string; targetType: string; targetId: string }) => ({
      action: i.action,
      targetType: i.targetType,
      targetId: i.targetId,
    }),
  ),
}));
vi.mock("@/server/qualiopi/documents/organisme", () => ({
  getOrganismeIdentite: vi.fn(async () => ({})),
}));
vi.mock("@/server/qualiopi/documents/conformite", () => ({ assertOrganismeComplet: vi.fn() }));
vi.mock("@/server/qualiopi/documents/documents-service", () => ({
  generateDocument: vi.fn(async () => {
    throw new Error("pas de PDF dans ce test");
  }),
}));
vi.mock("@/server/qualiopi/financements/transmission-remboursement-opco", () => ({
  preparerTransmissionRemboursementOpco: vi.fn(),
}));

const URL_BASE = process.env.DATABASE_URL;
if (!URL_BASE || URL_BASE.includes("stub.invalid")) {
  throw new Error(
    "[avoir-garantie] DATABASE_URL absente ou stub : ce test exige un vrai Postgres migré (Gate D).",
  );
}
if (!["localhost", "127.0.0.1", "[::1]"].includes(new URL(URL_BASE).hostname)) {
  throw new Error("[avoir-garantie] base locale seulement : ce test écrit et efface ses données.");
}

const prisma = new PrismaClient();
const marque = `IT-AVG-${randomUUID().slice(0, 8)}`;
const jour = (j: string) => new Date(`2026-10-${j}T10:00:00Z`);
let clientId = "";
let rang = 0;

async function devis(): Promise<string> {
  const d = await prisma.devis.create({
    data: {
      numero: `${marque}-D${++rang}`,
      clientId,
      lignes: [],
      montantTotalHtCents: 1000,
      mentionTva: "TVA 20 %",
      dateValidite: jour("28"),
    },
  });
  return d.id;
}

async function facture(o: { ht: number; devisId?: string; sansTtc?: boolean }): Promise<string> {
  const tva = o.ht / 5;
  const f = await prisma.factureFormation.create({
    data: {
      numero: `${marque}-${++rang}`,
      activite: "audit",
      clientId,
      ...(o.devisId ? { devisId: o.devisId } : {}),
      destinataire: "entreprise",
      destinataireNom: "Société Factice",
      montantHtCents: o.ht,
      montantTvaCents: tva,
      montantTtcCents: o.sansTtc ? null : o.ht + tva,
      tvaExoneree: false,
      regimeTva: "assujetti",
      lignes: [
        { designation: "Prestation", quantite: 1, prixUnitaireHtCents: o.ht, tauxTvaPercent: 20 },
      ],
      statut: "emise",
      emiseAt: jour("01"),
    },
  });
  return f.id;
}

const encaisser = (factureId: string, montantCents: number) =>
  enregistrerPaiementFacture({
    factureId,
    montantCents,
    paidAt: jour("12"),
    mode: "manual_wire",
    recordedByAdminId: h.adminId,
  });

const avoirHub = (factureId: string, montantPartielHtCents: number) =>
  genererAvoirFacture({ factureId, montantPartielHtCents, motif: "essai" });

const lue = (id: string) => prisma.factureFormation.findUniqueOrThrow({ where: { id } });

/** Décide « Rembourser » par la vraie action ; rend l'adresse de redirection. */
async function rembourser(devisId: string, prixHtCents: number, euros: string): Promise<string> {
  const g = await prisma.garantieJourneeIa.create({
    data: {
      clientId,
      devisId,
      prixHtCents,
      seuilHtCents: 1_000_000,
      dateJournee: jour("01"),
      rapportRemisLe: jour("02"),
      demandeRecueLe: jour("05"),
    },
  });
  const f = new FormData();
  f.set("id", g.id);
  f.set("decision", "remboursement");
  f.set("decisionLe", "2026-10-13");
  f.set("montantRembourseEuros", euros);
  return enregistrerDecisionGarantieJourneeIaAction(f).then(
    () => "ok",
    (e: Error) => decodeURIComponent(e.message),
  );
}

async function enAttenteDeVerrou(combien: number): Promise<void> {
  await vi.waitFor(
    async () => {
      const [r] = await prisma.$queryRaw<{ n: number }[]>`
        SELECT count(*)::int AS n FROM pg_stat_activity
        WHERE datname = current_database() AND wait_event_type = 'Lock'`;
      expect(r!.n).toBeGreaterThanOrEqual(combien);
    },
    { timeout: 4000, interval: 25 },
  );
}

beforeAll(async () => {
  const admin = await prisma.adminUser.create({
    data: {
      email: `${marque.toLowerCase()}@exemple.test`,
      name: "Compte factice",
      passwordHash: "x",
    },
  });
  h.adminId = admin.id;
  const client = await prisma.client.create({
    data: { numero: marque, raisonSociale: "Société Factice", siren: "123456782" },
  });
  clientId = client.id;
});

afterAll(async () => {
  const siennes = { clientId };
  await prisma.garantieJourneeIa.deleteMany({ where: siennes });
  await prisma.payment.deleteMany({ where: { factureFormation: siennes } });
  await prisma.factureFormation.deleteMany({ where: { ...siennes, avoirDeId: { not: null } } });
  await prisma.factureFormation.deleteMany({ where: siennes });
  await prisma.devis.deleteMany({ where: siennes });
  await prisma.activityLog.deleteMany({ where: { adminUserId: h.adminId } });
  await prisma.client.deleteMany({ where: { id: clientId } });
  await prisma.adminUser.deleteMany({ where: { id: h.adminId } });
  await prisma.$disconnect();
});

describe("remboursement de garantie et solde par avoir", () => {
  it.each([
    ["1 188,00 € rendus", "1188"],
    ["600,00 € rendus", "600"],
  ])(
    "1 788,00 € TTC, 1 188,00 € payés, %s : reste ouverte, même après un avoir ordinaire",
    async (_cas, euros) => {
      const devisId = await devis();
      const id = await facture({ ht: 149_000, devisId });
      await encaisser(id, 118_800);
      expect(await rembourser(devisId, 149_000, euros)).toMatch(/ok=decision/);
      expect((await lue(id)).statut).toBe("partiellement_payee");
      await avoirHub(id, 1000);
      expect((await lue(id)).statut).toBe("partiellement_payee");
    },
  );

  it("témoin sans garantie : l'avoir qui éteint le reste dû solde la facture", async () => {
    const id = await facture({ ht: 149_000, devisId: await devis() });
    await encaisser(id, 118_800);
    await avoirHub(id, 50_000);
    expect((await lue(id)).statut).toBe("payee");
  });

  it("TTC non renseigné : le montant HT seul ne solde pas, HT + TVA oui", async () => {
    const id = await facture({ ht: 1000, sansTtc: true });
    await encaisser(id, 1000);
    expect((await lue(id)).statut).toBe("partiellement_payee");
    await encaisser(id, 200);
    expect((await lue(id)).statut).toBe("payee");
  });

  it("garantie à deux factures et avoir du Hub en même temps : aucun interblocage", async () => {
    const devisId = await devis();
    const acompte = await facture({ ht: 1000, devisId });
    const solde = await facture({ ht: 1000, devisId });
    await encaisser(acompte, 1200);
    await encaisser(solde, 1200);

    // Un témoin retient l'acompte ; le Hub se met en file le premier, la garantie ensuite.
    let prisEnMain!: () => void;
    let relacher!: () => void;
    const pris = new Promise<void>((r) => (prisEnMain = r));
    const fin = new Promise<void>((r) => (relacher = r));
    const temoin = prisma.$transaction(
      async (tx: Prisma.TransactionClient) => {
        await tx.$queryRaw`SELECT id FROM "factures_formation" WHERE id = ${acompte}::uuid FOR UPDATE`;
        prisEnMain();
        await fin;
      },
      { timeout: 30_000 },
    );
    await pris;
    let hub!: Promise<string>;
    let garantie!: Promise<string>;
    try {
      hub = avoirHub(acompte, 200).then(
        () => "ok",
        (e: Error) => e.message,
      );
      await enAttenteDeVerrou(1);
      garantie = rembourser(devisId, 2000, "18");
      await enAttenteDeVerrou(2);
    } finally {
      relacher();
      await temoin;
    }

    expect(await hub).toBe("ok");
    expect(await garantie).toMatch(/ok=decision/);
    expect(await prisma.factureFormation.count({ where: { avoirDeId: solde } })).toBe(1);
    expect(await prisma.factureFormation.count({ where: { avoirDeId: acompte } })).toBe(2);
  });
});
