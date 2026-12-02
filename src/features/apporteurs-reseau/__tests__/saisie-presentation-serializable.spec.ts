// La saisie d'une présentation par un apporteur ouvre une transaction Serializable (verrou SIREN
// + instantané), rejoue un P2034 et rend un message propre au-delà de la borne.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

describe("saisie d'une présentation : Serializable", () => {
  const src = readFileSync(join(__dirname, "..", "presentations.ts"), "utf8");
  it("la transaction de saisie passe par la relance bornée et Serializable", () => {
    const i = src.indexOf("const cree = await avecRelanceSerialisation");
    expect(i).toBeGreaterThan(0);
    const fin = src.indexOf("OPTIONS_SERIALIZABLE", i);
    expect(fin).toBeGreaterThan(i);
    expect(src.slice(i, fin)).toContain("pg_advisory_xact_lock");
    expect(src).toContain("ConflitSerialisationError");
  });
});
