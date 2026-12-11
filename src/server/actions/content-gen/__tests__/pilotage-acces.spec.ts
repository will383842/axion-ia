import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.fn();
const lire = vi.fn();
vi.mock("@/auth", () => ({ auth: () => auth() }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: vi.fn() }));
vi.mock("@/server/seo-pilotage/ecran/lecture", () => ({
  lireModelePilotage: (...a: unknown[]) => lire(...a),
}));

const lireProspect = vi.fn();
vi.mock("@/server/seo-pilotage/lecture-unique/requete-prospect", () => ({
  lireRequeteProspect: (...a: unknown[]) => lireProspect(...a),
}));

import { chargerPilotageSeo, chargerRequeteProspect } from "../pilotage";

describe("chargerPilotageSeo : accès", () => {
  beforeEach(() => {
    auth.mockReset();
    lire.mockReset().mockResolvedValue({ etat: "eteint" });
  });
  it("sans session : refus, aucune lecture", async () => {
    auth.mockResolvedValue(null);
    await expect(chargerPilotageSeo()).rejects.toThrow("unauthorized");
    expect(lire).not.toHaveBeenCalled();
  });
  it("rôle de simple consultation (reader) : refus, aucune lecture", async () => {
    auth.mockResolvedValue({ user: { id: "u", email: "a@b.c", role: "reader" } });
    await expect(chargerPilotageSeo()).rejects.toThrow("forbidden");
    expect(lire).not.toHaveBeenCalled();
  });
  it("rôle admin : lecture", async () => {
    auth.mockResolvedValue({ user: { id: "u", email: "a@b.c", role: "admin" } });
    await chargerPilotageSeo({ type: "ville" });
    expect(lire).toHaveBeenCalledOnce();
  });
});

describe("chargerRequeteProspect : données de personnes, administrateurs seulement", () => {
  beforeEach(() => {
    auth.mockReset();
    lireProspect.mockReset().mockResolvedValue({ estime: true });
  });
  it("éditeur : refus, aucune lecture", async () => {
    auth.mockResolvedValue({ user: { id: "u", email: "a@b.c", role: "editor" } });
    await expect(chargerRequeteProspect()).rejects.toThrow("forbidden");
    expect(lireProspect).not.toHaveBeenCalled();
  });
  it("admin : lecture", async () => {
    auth.mockResolvedValue({ user: { id: "u", email: "a@b.c", role: "admin" } });
    await chargerRequeteProspect();
    expect(lireProspect).toHaveBeenCalledOnce();
  });
});
