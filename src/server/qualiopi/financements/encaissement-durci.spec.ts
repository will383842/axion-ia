/**
 * Encaissement durci : un même envoi ne double pas l'argent, une facture payée ne se ré-encaisse pas,
 * un montant au-delà du reste dû est refusé, l'acompte porte le type `deposit`.
 * Faux client Prisma À ÉTAT : il tient une table de paiements et un verrou de facture.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const e = vi.hoisted(() => ({
  statut: "emise" as string,
  lignes: [{ designation: "Formation IA" }] as unknown,
  ttc: 100_000,
  paiements: [] as { id: string; providerEventId: string; amountCents: number; type: string }[],
  verrous: 0,
}));

vi.mock("@/lib/prisma", () => {
  const somme = () => e.paiements.reduce((a, p) => a + p.amountCents, 0);
  const tx = {
    $queryRaw: vi.fn(async () => {
      e.verrous += 1;
      return [];
    }),
    factureFormation: {
      findUniqueOrThrow: vi.fn(async () => ({
        id: "f-1",
        statut: e.statut,
        lignes: e.lignes,
        montantTtcCents: e.ttc,
        montantHtCents: e.ttc,
        dossierFinancementId: null,
        avoirDeId: null,
      })),
      aggregate: vi.fn(async () => ({ _sum: { montantTtcCents: 0 } })),
      update: vi.fn(async (a: { data: { statut: string } }) => {
        e.statut = a.data.statut;
        return {};
      }),
    },
    payment: {
      findUnique: vi.fn(
        async (a: { where: { providerEventId: string } }) =>
          e.paiements.find((p) => p.providerEventId === a.where.providerEventId) ?? null,
      ),
      aggregate: vi.fn(async () => ({ _sum: { amountCents: somme() } })),
      create: vi.fn(
        async (a: { data: { providerEventId: string; amountCents: number; type: string } }) => {
          const p = {
            id: `p-${e.paiements.length + 1}`,
            providerEventId: a.data.providerEventId,
            amountCents: a.data.amountCents,
            type: a.data.type,
          };
          e.paiements.push(p);
          return { id: p.id };
        },
      ),
    },
  };
  return { prisma: { $transaction: vi.fn(async (fn: (t: typeof tx) => unknown) => fn(tx)) } };
});
vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireAdminWrite: vi.fn(),
  requireHabilitation: vi.fn(),
  logQualiopiActivity: vi.fn(),
}));
vi.mock("./transmission-remboursement-opco", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./transmission-remboursement-opco")>()),
  preparerTransmissionRemboursementOpco: vi.fn(async () => ({ statut: "preparee" })),
}));

import { enregistrerPaiementFacture, garderUnSeulAcompte } from "./facture-libre";

const UUID_A = "6f1c2d3e-0000-4000-8000-00000000000a";
const UUID_B = "6f1c2d3e-0000-4000-8000-00000000000b";
const saisie = (montantCents: number, clientRequestId = UUID_A, tropPercu?: boolean) =>
  enregistrerPaiementFacture({
    factureId: "f-1",
    montantCents,
    paidAt: new Date("2026-12-01T10:00:00Z"),
    mode: "manual_wire",
    recordedByAdminId: "admin",
    clientRequestId,
    ...(tropPercu ? { tropPercu } : {}),
  });

beforeEach(() => {
  e.statut = "emise";
  e.lignes = [{ designation: "Formation IA" }];
  e.ttc = 100_000;
  e.paiements = [];
  e.verrous = 0;
});

describe("enregistrerPaiementFacture — durci", () => {
  it("🔴 le même identifiant envoyé deux fois ne crée qu'UN paiement et renvoie le premier résultat", async () => {
    const r1 = await saisie(40_000);
    const r2 = await saisie(40_000);
    expect(e.paiements).toHaveLength(1);
    expect(e.paiements[0]?.providerEventId).toBe(`manuel:f-1:${UUID_A}`);
    expect(r2).toEqual(r1);
  });

  it("🔴 le rejeu d'un encaissement qui a SOLDÉ la facture rend le résultat, sans erreur « déjà payée »", async () => {
    const r1 = await saisie(100_000);
    expect(r1.statut).toBe("payee");
    const r2 = await saisie(100_000);
    expect(r2).toEqual(r1);
    expect(e.paiements).toHaveLength(1);
  });

  it("🔴 un autre identifiant sur une facture payée est refusé", async () => {
    await saisie(100_000);
    await expect(saisie(1_000, UUID_B)).rejects.toThrow(/déjà payée/);
    expect(e.paiements).toHaveLength(1);
  });

  it("🔴 un montant supérieur au reste dû est refusé, message en euros", async () => {
    await saisie(70_000);
    await expect(saisie(40_000, UUID_B)).rejects.toThrow(/400,00 €.*300,00 €/);
    expect(e.paiements).toHaveLength(1);
  });

  it("tropPercu=true accepte explicitement le dépassement", async () => {
    const r = await saisie(120_000, UUID_A, true);
    expect(r.statut).toBe("payee");
    expect(r.resteACents).toBe(0);
  });

  it("verrouille la facture avant de lire (FOR UPDATE)", async () => {
    await saisie(10_000);
    expect(e.verrous).toBe(1);
  });

  it("🔴 facture d'acompte → paiement de type `deposit` ; autre facture → `balance`", async () => {
    e.lignes = [{ designation: "Acompte de 30 % — devis AXI-DEV-1" }];
    await saisie(30_000);
    expect(e.paiements[0]?.type).toBe("deposit");
    e.paiements = [];
    e.lignes = [
      { designation: "Formation" },
      { designation: "Acompte déjà facturé — facture AXI-FACT-1" },
    ];
    await saisie(30_000);
    expect(e.paiements[0]?.type).toBe("balance");
  });
});

describe("garderUnSeulAcompte — verrou du devis puis relecture", () => {
  const fauxTx = (factures: { numero: string; lignes: unknown }[]) => {
    const ordre: string[] = [];
    const tx = {
      $queryRaw: vi.fn(async (...a: unknown[]) => {
        ordre.push(`verrou:${(a[0] as string[]).join("")}`);
        return [];
      }),
      factureFormation: {
        findMany: vi.fn(async () => {
          ordre.push("relecture");
          return factures;
        }),
      },
    };
    return { tx: tx as never, ordre };
  };

  it("🔴 verrouille le devis (FOR UPDATE) AVANT de relire, puis refuse s'il y a déjà un acompte", async () => {
    const { tx, ordre } = fauxTx([
      { numero: "AXI-FACT-9", lignes: [{ designation: "Acompte de 30 % — devis X" }] },
    ]);
    await expect(garderUnSeulAcompte(tx, "d-1")).rejects.toThrow(/AXI-FACT-9/);
    expect(ordre[0]).toMatch(/^verrou:.*FOR UPDATE/);
    expect(ordre[1]).toBe("relecture");
  });

  it("laisse passer quand le devis n'a aucun acompte actif", async () => {
    const { tx } = fauxTx([{ numero: "F", lignes: [{ designation: "Formation" }] }]);
    await expect(garderUnSeulAcompte(tx, "d-1")).resolves.toBeUndefined();
  });
});
