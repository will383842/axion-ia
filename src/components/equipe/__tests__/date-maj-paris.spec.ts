import { describe, expect, it, vi } from "vitest";

vi.mock("@/i18n/navigation", () => ({ Link: () => null }));
import { dateLisible } from "../HeroCollaborateur";

describe("« Mis à jour le » : jour civil à Paris", () => {
  it("00:30 heure de Paris le 10 décembre (23:30 UTC le 9) s'affiche le 10", () => {
    expect(dateLisible("2026-12-09T23:30:00.000Z")).toBe("10 décembre 2026");
  });
  it("heure d'été : 00:30 à Paris le 10 juillet (22:30 UTC le 9)", () => {
    expect(dateLisible("2026-07-09T22:30:00.000Z")).toBe("10 juillet 2026");
  });
  it("une date seule reste celle de la donnée", () => {
    expect(dateLisible("2026-11-27")).toBe("27 novembre 2026");
  });
});
