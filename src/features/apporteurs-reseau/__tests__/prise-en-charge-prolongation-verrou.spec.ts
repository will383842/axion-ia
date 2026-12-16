// Prolongation de la protection Société : la lecture de l'occupation et l'écriture se font sous le
// verrou advisory du SIREN, en Serializable, avec rejeu d'un conflit — jamais de double occupation.
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("../occupation", () => ({
  perimetreOccupe: vi.fn(async () => false),
  perimetreOccupeParPresentation: vi.fn(async () => false),
}));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));

import { perimetreOccupeParPresentation } from "../occupation";
import { passerPrisesEnCharge } from "../prise-en-charge-societe";
import { estConflitSerialisation } from "../serialisation";
import { creerFauxPrisesEnCharge, D, prise } from "./prise-en-charge-faux";

const bilan = () => ({ erreurs: 0 }) as { erreurs: number } & Record<string, number>;
const MAINT = D("2026-12-31T10:00:00Z");
const faits = async () => ({
  devisEnCours: true,
  dernierEchangeAt: null,
  financementEnCours: false,
});
const aTerme = (id: string, siren = "123456782") =>
  prise({ id, siren, protegeeJusquAt: D("2026-12-30T22:59:59.999Z"), prolongeeAt: null });
const p2034 = () => Object.assign(new Error("serial"), { code: "P2034" });

describe("prolongation sous verrou", () => {
  it("lit l'occupation dans une transaction Serializable, après le verrou du SIREN", async () => {
    const { etat, db } = creerFauxPrisesEnCharge({ prises: [aTerme("a")] });
    const spy = vi.fn((db as never as { $transaction: (...a: unknown[]) => unknown }).$transaction);
    (db as never as { $transaction: unknown }).$transaction = spy;
    vi.mocked(perimetreOccupeParPresentation).mockClear();
    await passerPrisesEnCharge(MAINT, bilan(), db, faits);
    expect(spy.mock.calls[0]![1]).toEqual({ isolationLevel: "Serializable" });
    expect(etat.ordre[0]).toBe("transaction");
    expect(etat.ordre[1]).toContain("verrou:");
    expect(etat.ordre[1]).toContain("apporteurs-siren:");
    // La lecture d'occupation reçoit le client de la transaction (même base ici), jamais hors verrou.
    expect(perimetreOccupeParPresentation).toHaveBeenCalledTimes(1);
  });

  it("une présentation insérée avant la lecture sous verrou : pas de prolongation", async () => {
    const { etat, db } = creerFauxPrisesEnCharge({ prises: [aTerme("a")] });
    vi.mocked(perimetreOccupeParPresentation).mockResolvedValueOnce(true);
    const b = bilan();
    await passerPrisesEnCharge(MAINT, b, db, faits);
    expect(b.prisesEnChargeProlongees ?? 0).toBe(0);
    expect(etat.prises[0]!.prolongeeAt).toBeNull();
    expect(etat.prises[0]!.termineeAt).toEqual(MAINT);
  });

  it("un conflit P2034 est rejoué : la ligne est prolongée", async () => {
    const { etat, db } = creerFauxPrisesEnCharge({ prises: [aTerme("a")] });
    const d = db as never as { $transaction: (...a: unknown[]) => unknown };
    const reel = d.$transaction;
    let n = 0;
    d.$transaction = async (...a: unknown[]) => {
      if (++n === 1) throw p2034();
      return reel(...a);
    };
    const b = bilan();
    await passerPrisesEnCharge(MAINT, b, db, faits);
    expect(n).toBe(2);
    expect(b.prisesEnChargeProlongees).toBe(1);
    expect(etat.prises[0]!.prolongeeAt).toEqual(MAINT);
  });

  it("une ligne en échec ne bloque pas les autres", async () => {
    const { etat, db } = creerFauxPrisesEnCharge({
      prises: [aTerme("a", "111111118"), aTerme("b", "123456782")],
    });
    const d = db as never as { $transaction: (...a: unknown[]) => unknown };
    const reel = d.$transaction;
    let n = 0;
    d.$transaction = async (...a: unknown[]) => {
      if (++n === 1) throw new Error("panne");
      return reel(...a);
    };
    const b = bilan();
    await passerPrisesEnCharge(MAINT, b, db, faits);
    expect(b.erreurs).toBe(1);
    expect(b.prisesEnChargeProlongees).toBe(1);
    expect(etat.prises[1]!.prolongeeAt).toEqual(MAINT);
  });
});

describe("estConflitSerialisation", () => {
  it("reconnaît P2034 et P2010 portant le code Postgres 40001", () => {
    expect(estConflitSerialisation(p2034())).toBe(true);
    expect(estConflitSerialisation({ code: "P2010", meta: { code: "40001" } })).toBe(true);
    expect(estConflitSerialisation({ code: "P2010", meta: { code: "23505" } })).toBe(false);
    expect(estConflitSerialisation(new Error("x"))).toBe(false);
    expect(estConflitSerialisation(null)).toBe(false);
  });
});
