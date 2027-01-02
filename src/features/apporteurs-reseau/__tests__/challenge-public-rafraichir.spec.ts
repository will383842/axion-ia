// Rafraîchissement des pages publiques : au changement de jour à Paris, trois essais au plus, inerte
// quand le réglage est éteint, et jamais d'erreur.
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const revalider = vi.hoisted(() => vi.fn<() => Promise<boolean>>());
vi.mock("@/lib/equipe/revalider-distant", () => ({ revaliderCheminsDepuisLeWorker: revalider }));

async function module() {
  vi.resetModules();
  return import("../challenge-public-rafraichir");
}
const a = (s: string) => new Date(s);

beforeEach(() => {
  vi.stubEnv("APPORTEUR_CHALLENGES_PAGE_PUBLIQUE_ENABLED", "true");
  revalider.mockReset().mockResolvedValue(true);
});
afterEach(() => vi.unstubAllEnvs());

describe("rafraîchissement de la page publique", () => {
  it("ne lit ni base ni apporteur (le passage quotidien a le droit de l'appeler)", () => {
    const src = readFileSync(`${__dirname}/../challenge-public-rafraichir.ts`, "utf8");
    expect(src).not.toMatch(/prisma|apporteurReseau|enqueueEmail/);
  });

  it("une fois par jour de Paris", async () => {
    const m = await module();
    await m.rafraichirAuChangementDeJour(a("2027-01-31T21:10:00Z"));
    await m.rafraichirAuChangementDeJour(a("2027-01-31T22:10:00Z"));
    expect(revalider).toHaveBeenCalledTimes(1);
    await m.rafraichirAuChangementDeJour(a("2027-01-31T23:10:00Z")); // 1er février à Paris
    expect(revalider).toHaveBeenCalledTimes(2);
    expect(revalider).toHaveBeenLastCalledWith([
      "/fr/apporteur-affaires",
      "/fr/devenir-commercial-ia",
      "/fr/devenir-commercial-ia/guide/primes-et-challenges-apporteur-d-affaires",
    ]);
  });

  it("échec : réessayé aux deux passages suivants, pas au-delà", async () => {
    revalider.mockResolvedValue(false);
    const m = await module();
    for (const h of ["23", "00", "01", "02"])
      await m.rafraichirAuChangementDeJour(a(`2027-0${h === "23" ? "1-31" : "2-01"}T${h}:10:00Z`));
    expect(revalider).toHaveBeenCalledTimes(3);
  });

  it("une exception ne remonte pas", async () => {
    revalider.mockRejectedValue(new Error("réseau"));
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const m = await module();
    await expect(m.rafraichirPagePubliqueChallenges()).resolves.toBe(false);
  });

  it("éteint : aucun appel", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PAGE_PUBLIQUE_ENABLED", "");
    const m = await module();
    await m.rafraichirPagePubliqueChallenges();
    await m.rafraichirAuChangementDeJour(a("2027-02-01T00:10:00Z"));
    expect(revalider).not.toHaveBeenCalled();
  });
});
