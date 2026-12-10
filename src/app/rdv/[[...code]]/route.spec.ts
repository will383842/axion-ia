import { afterEach, describe, expect, it, vi } from "vitest";

import { GET, HEAD } from "./route";

const appel = (...code: string[]) =>
  GET(new Request("https://axion-ia.com/rdv"), { params: Promise.resolve({ code }) });

afterEach(() => vi.unstubAllEnvs());

describe("/rdv/<code>", () => {
  it("éteint (absent ou autre que « true ») : 404, comportement d'avant", async () => {
    expect((await appel("k3m9p2qz")).status).toBe(404);
    vi.stubEnv("APPORTEURS_LIEN_RESERVATION_ENABLED", "TRUE");
    expect((await appel("k3m9p2qz")).status).toBe(404);
  });

  it("allumé : 302 vers /appel avec depuis=decl-<code>, no-store et noindex", async () => {
    vi.stubEnv("APPORTEURS_LIEN_RESERVATION_ENABLED", "true");
    const r = await appel("K3M9P2QZ");
    expect(r.status).toBe(302);
    expect(r.headers.get("location")).toMatch(/\/fr\/appel\?rdv=diagnostic&depuis=decl-k3m9p2qz$/);
    expect(r.headers.get("cache-control")).toContain("no-store");
    expect(r.headers.get("x-robots-tag")).toContain("noindex");
  });

  it("code inconnu : jamais d'erreur, calendrier sans emplacement ; HEAD identique", async () => {
    vi.stubEnv("APPORTEURS_LIEN_RESERVATION_ENABLED", "true");
    const r = await appel("zzz");
    expect(r.status).toBe(302);
    expect(r.headers.get("location")).toMatch(/\/fr\/appel\?rdv=diagnostic$/);
    expect(HEAD).toBe(GET);
  });
});
