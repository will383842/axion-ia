/**
 * Encaissement et acompte sous CONCURRENCE, Postgres réel (verrous `SELECT … FOR UPDATE`).
 *  - deux encaissements simultanés du même envoi (même `clientRequestId`) : UN seul paiement ;
 *  - deux encaissements simultanés d'identifiants différents qui dépassent ensemble le reste dû :
 *    un seul passe ;
 *  - deux créations d'acompte simultanées sur le même devis : une seule facture d'acompte.
 * Le test écrit ses propres lignes et les supprime ensuite. Sans `DATABASE_URL`, il ÉCHOUE.
 */
import { afterAll, describe, expect, it, vi } from "vitest";

import { PrismaClient } from "../../../prisma/generated/client";

vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireAdminWrite: vi.fn(),
  requireHabilitation: vi.fn(),
  logQualiopiActivity: vi.fn(async () => undefined),
}));
vi.mock("@/server/qualiopi/financements/transmission-remboursement-opco", () => ({
  preparerTransmissionRemboursementOpco: vi.fn(async () => ({ statut: "preparee" })),
}));

import {
  enregistrerPaiementFacture,
  garderUnSeulAcompte,
} from "../../../src/server/qualiopi/financements/facture-libre";

const db = new PrismaClient();
const dansUnAn = new Date(Date.now() + 365 * 86_400_000);
const creees = { clients: [] as string[], devis: [] as string[], factures: [] as string[] };

afterAll(async () => {
  try {
    await db.payment.deleteMany({ where: { factureFormationId: { in: creees.factures } } });
    await db.factureFormation.deleteMany({ where: { id: { in: creees.factures } } });
    await db.devis.deleteMany({ where: { id: { in: creees.devis } } });
    await db.client.deleteMany({ where: { id: { in: creees.clients } } });
  } catch (e) {
    console.warn("[encaissement-concurrent] nettoyage incomplet", e);
  } finally {
    await db.$disconnect();
  }
});

async function nouveauClient(suffixe: string) {
  const client = await db.client.create({
    data: {
      numero: `TEST-CLI-${suffixe}`,
      raisonSociale: `Client test ${suffixe}`,
      contactEmail: `client-${suffixe.toLowerCase()}@example.test`,
    },
  });
  creees.clients.push(client.id);
  return client;
}

async function nouvelleFacture(
  clientId: string,
  numero: string,
  lignes: unknown,
  devisId?: string,
) {
  const f = await db.factureFormation.create({
    data: {
      numero,
      clientId,
      ...(devisId !== undefined ? { devisId } : {}),
      destinataire: "entreprise",
      destinataireNom: "Client test",
      montantHtCents: 100_000,
      montantTvaCents: 20_000,
      montantTtcCents: 120_000,
      lignes: lignes as never,
      statut: "emise",
      emiseAt: new Date(),
    },
  });
  creees.factures.push(f.id);
  return f;
}

const saisie = (factureId: string, montantCents: number, clientRequestId: string) =>
  enregistrerPaiementFacture({
    factureId,
    montantCents,
    paidAt: new Date(),
    mode: "manual_wire",
    recordedByAdminId: "00000000-0000-4000-8000-0000000000aa",
    clientRequestId,
  });

describe("encaissement simultané, Postgres réel", () => {
  it("🔴 Promise.all du MÊME envoi : un seul paiement, deux réponses identiques", async () => {
    const client = await nouveauClient("ENC1");
    const f = await nouvelleFacture(client.id, "TEST-FACT-ENC1", [{ designation: "Formation" }]);
    const id = "6f1c2d3e-0000-4000-8000-0000000000c1";
    const [a, b] = await Promise.all([saisie(f.id, 120_000, id), saisie(f.id, 120_000, id)]);
    expect(a).toEqual(b);
    const n = await db.payment.count({ where: { factureFormationId: f.id } });
    expect(n).toBe(1);
  });

  it("🔴 Promise.all de deux envois DIFFÉRENTS qui dépassent ensemble le reste dû : un seul passe", async () => {
    const client = await nouveauClient("ENC2");
    const f = await nouvelleFacture(client.id, "TEST-FACT-ENC2", [{ designation: "Formation" }]);
    const res = await Promise.allSettled([
      saisie(f.id, 100_000, "6f1c2d3e-0000-4000-8000-0000000000d1"),
      saisie(f.id, 100_000, "6f1c2d3e-0000-4000-8000-0000000000d2"),
    ]);
    expect(res.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(res.filter((r) => r.status === "rejected")).toHaveLength(1);
    const total = await db.payment.aggregate({
      where: { factureFormationId: f.id, status: "succeeded" },
      _sum: { amountCents: true },
    });
    expect(total._sum.amountCents).toBe(100_000);
  });
});

describe("acompte simultané sur un même devis, Postgres réel", () => {
  it("🔴 Promise.all de deux créations d'acompte : une seule facture d'acompte", async () => {
    const client = await nouveauClient("ACO1");
    const devis = await db.devis.create({
      data: {
        numero: "TEST-DEV-ACO1",
        clientId: client.id,
        lignes: [],
        montantTotalHtCents: 100_000,
        mentionTva: "TVA 20 %",
        statut: "accepte",
        dateValidite: dansUnAn,
      },
    });
    creees.devis.push(devis.id);

    // Même schéma que l'action : transaction englobante (verrou du devis + garde), la facture est
    // créée et validée sur une AUTRE connexion avant que le verrou ne soit relâché.
    const creerAcompte = (numero: string) =>
      db.$transaction(
        async (tx) => {
          await garderUnSeulAcompte(tx, devis.id);
          // Laisse l'autre transaction arriver sur le verrou.
          await new Promise((r) => setTimeout(r, 300));
          const f = await db.factureFormation.create({
            data: {
              numero,
              clientId: client.id,
              devisId: devis.id,
              destinataire: "entreprise",
              destinataireNom: "Client test",
              montantHtCents: 30_000,
              montantTvaCents: 6_000,
              montantTtcCents: 36_000,
              lignes: [{ designation: "Acompte de 30 % — devis TEST" }] as never,
              statut: "emise",
              emiseAt: new Date(),
            },
            select: { id: true },
          });
          creees.factures.push(f.id);
          return f.id;
        },
        { maxWait: 15_000, timeout: 60_000 },
      );

    const res = await Promise.allSettled([
      creerAcompte("TEST-FACT-ACO1"),
      creerAcompte("TEST-FACT-ACO2"),
    ]);
    expect(res.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const refus = res.find((r) => r.status === "rejected") as PromiseRejectedResult | undefined;
    expect(String(refus?.reason)).toMatch(/déjà une facture d'acompte/);
    const n = await db.factureFormation.count({ where: { devisId: devis.id } });
    expect(n).toBe(1);
  });
});
