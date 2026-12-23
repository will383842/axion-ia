import { describe, expect, it } from "vitest";
import { periodeVersBornes } from "../jobs-period";

describe("periodeVersBornes", () => {
  it("renvoie un objet vide sans période", () => {
    expect(periodeVersBornes(undefined, undefined)).toEqual({});
  });
  it("inclut toute la journée de fin (borne haute exclusive au lendemain)", () => {
    const r = periodeVersBornes("2026-12-01", "2026-12-15");
    expect(r.gte?.toISOString()).toBe("2026-11-30T23:00:00.000Z");
    expect(r.lt?.toISOString()).toBe("2026-12-15T23:00:00.000Z");
  });
  it("suit l'heure d'été et le jour de 23 h", () => {
    const r = periodeVersBornes("2026-03-29", "2026-03-29");
    expect(r.gte?.toISOString()).toBe("2026-03-28T23:00:00.000Z");
    expect(r.lt?.toISOString()).toBe("2026-03-29T22:00:00.000Z");
  });
  it("accepte une seule borne", () => {
    expect(periodeVersBornes("2026-12-01", undefined).lt).toBeUndefined();
    expect(periodeVersBornes(undefined, "2026-12-01").gte).toBeUndefined();
  });
  it("ignore les dates invalides ou impossibles", () => {
    expect(periodeVersBornes("n'importe quoi", "2026-02-31")).toEqual({});
  });
});
