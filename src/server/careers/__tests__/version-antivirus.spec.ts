import { describe, expect, it } from "vitest";
import { lireVersionClamd, signaturesTropVieilles } from "../clamav";

describe("version de l'antivirus", () => {
  it("lit la date des signatures", () => {
    const v = lireVersionClamd("ClamAV 1.4.1/27501/Tue Dec 29 09:00:00 2026\0");
    expect(v?.signaturesLe?.toISOString()).toBe("2026-12-29T09:00:00.000Z");
  });
  it("sans base datée : âge inconnu, jamais « à jour »", () => {
    expect(lireVersionClamd("ClamAV 1.5.5")?.signaturesLe).toBeNull();
    expect(lireVersionClamd("")).toBeNull();
    expect(lireVersionClamd("???")).toBeNull();
  });
  it("au-delà de 48 h", () => {
    const le = new Date("2026-12-28T00:00:00Z");
    expect(signaturesTropVieilles(le, new Date("2026-12-29T23:00:00Z"))).toBe(false);
    expect(signaturesTropVieilles(le, new Date("2026-12-30T01:00:00Z"))).toBe(true);
  });
});
