import { describe, expect, it } from "vitest";
import { depuisSaisieParis, versSaisieParis } from "../date-paris";

describe("date-paris", () => {
  it("été : 14:30 à Paris = 12:30 UTC", () => {
    expect(depuisSaisieParis("2026-07-15T14:30")?.toISOString()).toBe("2026-07-15T12:30:00.000Z");
    expect(versSaisieParis(new Date("2026-07-15T12:30:00.000Z"))).toBe("2026-07-15T14:30");
  });
  it("hiver : 14:30 à Paris = 13:30 UTC", () => {
    expect(depuisSaisieParis("2026-12-18T14:30")?.toISOString()).toBe("2026-12-18T13:30:00.000Z");
    expect(versSaisieParis(new Date("2026-12-18T13:30:00.000Z"))).toBe("2026-12-18T14:30");
  });
  it("aller-retour sans décalage, toute l'année", () => {
    for (const s of [
      "2026-01-01T00:00",
      "2026-03-29T03:30",
      "2026-06-30T23:59",
      "2026-10-25T12:00",
      "2026-12-31T23:45",
    ]) {
      const d = depuisSaisieParis(s);
      expect(d).not.toBeNull();
      expect(versSaisieParis(d as Date)).toBe(s);
    }
  });
  it("une date invalide est refusée", () => {
    expect(depuisSaisieParis("")).toBeNull();
    expect(depuisSaisieParis("n'importe quoi")).toBeNull();
    expect(depuisSaisieParis("2026-02-31T10:00")).toBeNull();
    expect(depuisSaisieParis("2026-13-01T10:00")).toBeNull();
    expect(depuisSaisieParis("2026-01-01T25:00")).toBeNull();
    expect(versSaisieParis(new Date("pas une date"))).toBe("");
  });
});
