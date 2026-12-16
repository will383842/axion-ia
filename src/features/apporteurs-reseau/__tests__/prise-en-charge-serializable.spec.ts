// Course « Bien reçu » / prise en charge : le verrou advisory sérialise les écrivains, mais
// l'instantané Serializable est pris avant l'attente du verrou. Il faut donc Serializable des DEUX
// côtés, et un P2034 rejoué de façon bornée.
import { describe, expect, it, vi } from "vitest";

import { prendreEnCharge } from "../prise-en-charge-societe";
import {
  avecRelanceSerialisation,
  ConflitSerialisationError,
  ESSAIS_SERIALISATION,
} from "../serialisation";
import { creerFauxPrisesEnCharge, D } from "./prise-en-charge-faux";

const MAINT = D("2026-11-20T10:00:00Z");
const p2034 = () => Object.assign(new Error("serial"), { code: "P2034" });

describe("prendreEnCharge : Serializable", () => {
  it("demande isolationLevel Serializable", async () => {
    const { db: faux } = creerFauxPrisesEnCharge();
    const db = faux as unknown as { $transaction: (...a: unknown[]) => unknown };
    const spy = vi.fn(db.$transaction);
    db.$transaction = spy;
    await prendreEnCharge("123456782", null, "ADMIN", null, MAINT, db as never);
    expect(spy.mock.calls[0]![1]).toEqual({ isolationLevel: "Serializable" });
  });

  it("rejoue un P2034 puis réussit", async () => {
    const { db: faux, etat } = creerFauxPrisesEnCharge();
    const db = faux as unknown as { $transaction: (...a: unknown[]) => unknown };
    const reel = db.$transaction;
    let n = 0;
    db.$transaction = async (...a: unknown[]) => {
      if (++n === 1) throw p2034();
      return reel(...a);
    };
    const r = await prendreEnCharge("123456782", null, "ADMIN", null, MAINT, db as never);
    expect(r.ok).toBe(true);
    expect(n).toBe(2);
    expect(etat.prises).toHaveLength(1);
  });
});

describe("avecRelanceSerialisation", () => {
  it("au-delà de la borne : erreur propre, sans boucler", async () => {
    const f = vi.fn(async () => {
      throw p2034();
    });
    await expect(avecRelanceSerialisation(f)).rejects.toBeInstanceOf(ConflitSerialisationError);
    expect(f).toHaveBeenCalledTimes(ESSAIS_SERIALISATION);
  });

  it("une autre erreur remonte sans relance", async () => {
    const f = vi.fn(async () => {
      throw new Error("autre");
    });
    await expect(avecRelanceSerialisation(f)).rejects.toThrow("autre");
    expect(f).toHaveBeenCalledTimes(1);
  });
});
