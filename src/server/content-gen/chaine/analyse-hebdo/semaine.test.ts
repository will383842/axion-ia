import { describe, expect, it } from "vitest";
import { cleSemaine, finSemaine, lundiDe } from "./semaine";

describe("semaine d'analyse (C15)", () => {
  it("le lundi de la semaine est stable, y compris depuis un dimanche", () => {
    expect(cleSemaine(lundiDe(new Date("2026-11-23T10:00:00Z")))).toBe("2026-11-23");
    expect(cleSemaine(lundiDe(new Date("2026-11-26T23:59:59Z")))).toBe("2026-11-23");
    expect(cleSemaine(lundiDe(new Date("2026-11-29T23:59:59Z")))).toBe("2026-11-23");
    expect(cleSemaine(lundiDe(new Date("2026-11-30T00:00:00Z")))).toBe("2026-11-30");
  });

  it("la fin de semaine est le lundi suivant (exclu)", () => {
    const lundi = lundiDe(new Date("2026-11-25T12:00:00Z"));
    expect(finSemaine(lundi).toISOString()).toBe("2026-11-30T00:00:00.000Z");
  });
});
