import { describe, expect, it } from "vitest";
import { separerCible } from "../activity-log-writer";

describe("journal d'audit : identifiant de cible", () => {
  it("un uuid reste dans target_id", () => {
    const id = "123e4567-e89b-12d3-a456-426614174000";
    expect(separerCible(id, { a: 1 })).toEqual({ targetId: id, changes: { a: 1 } });
  });
  it("un cuid (colonne UUID) passe dans changes au lieu de faire échouer l'écriture", () => {
    const r = separerCible("clx1abc2d0000xyz123456789", { a: 1 });
    expect(r.targetId).toBeNull();
    expect(r.changes).toEqual({ a: 1, cibleId: "clx1abc2d0000xyz123456789" });
  });
  it("sans cible", () => {
    expect(separerCible(null, undefined)).toEqual({ targetId: null, changes: undefined });
  });
});
