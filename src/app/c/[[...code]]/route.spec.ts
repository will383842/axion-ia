import { beforeEach, describe, expect, it, vi } from "vitest";

const resoudre = vi.hoisted(() => vi.fn());
vi.mock("@/features/apporteurs-reseau/carte-resolution", () => ({ resoudreScanCarte: resoudre }));

import { GET, HEAD, dynamic, runtime } from "./route";

const ctx = (code?: string[]) => ({ params: Promise.resolve(code ? { code } : {}) });
const req = (m = "GET") => new Request("https://axion-ia.com/c/abcdefghjk", { method: m });

beforeEach(() => resoudre.mockReset());

describe("/c/[[...code]]", () => {
  it("302 (jamais 301, 308 ni 404) avec les en-têtes exacts", async () => {
    resoudre.mockResolvedValue("https://axion-ia.com/fr/equipe/x");
    const r = await GET(req(), ctx(["abcdefghjk"]));
    expect(r.status).toBe(302);
    expect(r.headers.get("location")).toBe("https://axion-ia.com/fr/equipe/x");
    expect(r.headers.get("cache-control")).toBe("private, no-store, max-age=0");
    expect(r.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(r.headers.get("referrer-policy")).toBe("no-referrer");
    expect(r.headers.get("x-content-type-options")).toBe("nosniff");
    expect(await r.text()).toBe("");
  });
  it("sans segment (/c) : la résolution reçoit une liste vide", async () => {
    resoudre.mockResolvedValue("https://axion-ia.com/fr");
    const r = await GET(req(), ctx(undefined));
    expect(r.status).toBe(302);
    expect(resoudre.mock.calls[0]?.[0]).toEqual([]);
  });
  it("HEAD = GET", () => {
    expect(HEAD).toBe(GET);
  });
  it("runtime nodejs, force-dynamic", () => {
    expect(runtime).toBe("nodejs");
    expect(dynamic).toBe("force-dynamic");
  });
});
