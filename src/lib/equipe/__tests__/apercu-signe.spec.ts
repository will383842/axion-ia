import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { creerJetonApercu, DUREE_JETON_APERCU_MS, jetonApercuValide } from "../apercu-signe";

beforeEach(() => vi.stubEnv("AUTH_SECRET", "k".repeat(40)));
afterEach(() => vi.unstubAllEnvs());

describe("jeton d'aperçu signé", () => {
  it("valide pour sa fiche, dans la fenêtre", () => {
    const t = creerJetonApercu("m1", 1_000_000)!;
    expect(jetonApercuValide("m1", t, 1_000_000 + DUREE_JETON_APERCU_MS - 2000)).toBe(true);
  });
  it("expiré", () => {
    const t = creerJetonApercu("m1", 1_000_000)!;
    expect(jetonApercuValide("m1", t, 1_000_000 + DUREE_JETON_APERCU_MS + 2000)).toBe(false);
  });
  it("d'une autre fiche, falsifié, absent, mal formé", () => {
    const t = creerJetonApercu("m1")!;
    expect(jetonApercuValide("m2", t)).toBe(false);
    const [e, h] = t.split(".") as [string, string];
    expect(jetonApercuValide("m1", `${Number(e) + 9999}.${h}`)).toBe(false);
    expect(jetonApercuValide("m1", `${e}.${"0".repeat(64)}`)).toBe(false);
    expect(jetonApercuValide("m1", undefined)).toBe(false);
    expect(jetonApercuValide("m1", "")).toBe(false);
    expect(jetonApercuValide("m1", "n'importe quoi")).toBe(false);
  });
  it("sans secret exploitable : ne signe pas, ne valide rien", () => {
    const t = creerJetonApercu("m1")!;
    vi.stubEnv("AUTH_SECRET", "court");
    expect(creerJetonApercu("m1")).toBeNull();
    expect(jetonApercuValide("m1", t)).toBe(false);
  });
});
