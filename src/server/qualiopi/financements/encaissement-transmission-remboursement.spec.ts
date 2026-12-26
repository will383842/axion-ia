/**
 * Lot A8c — l'encaissement qui SOLDE une facture déclenche la préparation des
 * pièces de remboursement OPCO (le service décide ensuite si c'est le bon
 * circuit). Un encaissement partiel ne déclenche rien ; une panne de la
 * préparation ne fait jamais échouer l'encaissement.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

const m = vi.hoisted(() => ({
  encaisseAvant: 0,
  transmettre: vi.fn(),
  statut: "emise",
  avoirs: 0,
  /** Paiements relus dans la transaction ; `null` = un seul, de `encaisseAvant`. */
  paiements: null as null | { amountCents: number; paidAt: Date | null }[],
  ordre: [] as string[],
  update: vi.fn(async (_args: unknown) => ({})),
  emettre: vi.fn(async (..._args: unknown[]) => null),
}));

vi.mock("@/lib/prisma", () => {
  const tx = {
    $queryRaw: vi.fn(async (sql: TemplateStringsArray) => {
      m.ordre.push(sql.join("?"));
      return [];
    }),
    factureFormation: {
      findUniqueOrThrow: vi.fn(async () => {
        m.ordre.push("lecture");
        return {
          id: "f-210",
          statut: m.statut,
          montantTtcCents: 180000,
          montantHtCents: 150000,
          dossierFinancementId: null,
          avoirDeId: null,
        };
      }),
      findMany: vi.fn(async () =>
        m.avoirs ? [{ montantTtcCents: m.avoirs, montantHtCents: Math.round(m.avoirs / 1.2) }] : [],
      ),
      update: (args: unknown) => m.update(args),
    },
    payment: {
      create: vi.fn(async () => {
        m.ordre.push("create");
        return { id: "p-1" };
      }),
      findUnique: vi.fn(async () => null),
      findMany: vi.fn(
        async () =>
          m.paiements ?? [
            { amountCents: m.encaisseAvant, paidAt: new Date("2026-10-20T10:00:00Z") },
          ],
      ),
    },
  };
  return {
    prisma: { $transaction: vi.fn(async (fn: (t: typeof tx) => unknown) => fn(tx)) },
  };
});

// `_guards` (chargé par `site-settings`) tire next-auth, introuvable sous
// Vitest : simulé sans `importOriginal`, comme dans les suites voisines.
vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireAdminWrite: vi.fn(),
  requireHabilitation: vi.fn(),
  logQualiopiActivity: vi.fn(),
}));

vi.mock("@/server/partners-sync/producteurs/facturation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/partners-sync/producteurs/facturation")>()),
  emettreFaitPaiement: (...a: unknown[]) => m.emettre(...a),
}));

vi.mock("./transmission-remboursement-opco", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./transmission-remboursement-opco")>()),
  preparerTransmissionRemboursementOpco: (...a: unknown[]) => m.transmettre(...a),
}));

import { enregistrerPaiementFacture } from "./facture-libre";

const encaisser = (montantCents: number, paidAt = new Date("2026-10-20T10:00:00Z")) =>
  enregistrerPaiementFacture({
    factureId: "f-210",
    montantCents,
    paidAt,
    mode: "manual_wire",
    recordedByAdminId: "admin",
  });

beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(m, { statut: "emise", avoirs: 0, paiements: null, ordre: [] });
  m.transmettre.mockResolvedValue({ statut: "preparee", to: "compta@acme.test" });
});

describe("encaissement → pièces de remboursement OPCO", () => {
  it("🔴 l'encaissement qui solde la facture prépare la transmission", async () => {
    m.encaisseAvant = 180000;
    const r = await encaisser(180000);
    expect(r.statut).toBe("payee");
    expect(m.transmettre).toHaveBeenCalledWith("f-210");
  });

  it("un encaissement partiel ne prépare rien", async () => {
    m.encaisseAvant = 50000;
    const r = await encaisser(50000);
    expect(r.statut).toBe("partiellement_payee");
    expect(m.transmettre).not.toHaveBeenCalled();
  });

  it("une panne de la préparation ne fait pas échouer l'encaissement", async () => {
    m.encaisseAvant = 180000;
    m.transmettre.mockRejectedValue(new Error("R2 indisponible"));
    const r = await encaisser(180000);
    expect(r.statut).toBe("payee");
  });
});

const jour = (j: string) => new Date(`2026-10-${j}T10:00:00Z`);
const paiement = (amountCents: number, j: string | null) => ({
  amountCents,
  paidAt: j === null ? null : jour(j),
});
const solde = (j: string) => ({
  where: { id: "f-210" },
  data: { statut: "payee", paidAt: jour(j) },
});

describe("date de solde de la facture", () => {
  it("🔴 verrou de la facture AVANT toute lecture et avant la création du paiement", async () => {
    await encaisser(1000);
    expect(m.ordre.slice(0, 3)).toEqual([
      'SELECT id FROM "factures_formation" WHERE id = ?::uuid FOR UPDATE',
      "lecture",
      "create",
    ]);
  });

  it("🔴 saisie en désordre : le dernier saisi, plus ancien, ne date pas le solde", async () => {
    m.paiements = [paiement(100000, "20"), paiement(80000, "05")];
    await encaisser(80000, jour("05"));
    expect(m.update).toHaveBeenCalledWith(solde("20"));
  });

  it("1 centime manquant : partiellement payée, sans date ; puis soldée à la bonne date", async () => {
    m.paiements = [paiement(179999, "20")];
    const r = await encaisser(179999);
    expect(r).toMatchObject({ statut: "partiellement_payee", resteACents: 1 });
    expect(m.update).toHaveBeenLastCalledWith({
      where: { id: "f-210" },
      data: { statut: "partiellement_payee" },
    });

    m.statut = "partiellement_payee";
    m.paiements = [paiement(179999, "20"), paiement(1, "22")];
    await encaisser(1, jour("22"));
    expect(m.update).toHaveBeenLastCalledWith(solde("22"));
  });

  it("🔴 dû réduit par un avoir, saisie en désordre : la date saisie n'antidate pas le solde", async () => {
    m.avoirs = -80000;
    m.paiements = [paiement(100000, "20"), paiement(1000, "05")];
    const r = await encaisser(1000, jour("05"));
    expect(r.statut).toBe("payee");
    expect(m.update).toHaveBeenCalledWith(solde("20"));
  });

  it("dû réduit par un avoir, saisie dans l'ordre : la date saisie, plus tardive, est gardée", async () => {
    m.avoirs = -80000;
    m.paiements = [paiement(100000, "05"), paiement(1000, "20")];
    await encaisser(1000, jour("20"));
    expect(m.update).toHaveBeenCalledWith(solde("20"));
  });

  it("repli : des paiements sans date → la plus tardive des dates connues", async () => {
    m.paiements = [paiement(100000, null), paiement(30000, "18"), paiement(50000, "09")];
    await encaisser(50000, jour("09"));
    expect(m.update).toHaveBeenCalledWith(solde("18"));
  });

  it.each([0, -80000])(
    "🔴 facture déjà payée (avoirs %i) : paiement créé et émis, facture NON mise à jour",
    async (avoirs) => {
      m.statut = "payee";
      m.avoirs = avoirs;
      m.paiements = [paiement(1000, "25")];
      const r = await encaisser(1000, jour("25"));
      expect(r).toEqual({ paymentId: "p-1", statut: "payee", resteACents: 0 });
      expect(m.ordre).toContain("create");
      expect(m.emettre).toHaveBeenCalledWith(expect.anything(), "p-1");
      expect(m.update).not.toHaveBeenCalled();
    },
  );
});
