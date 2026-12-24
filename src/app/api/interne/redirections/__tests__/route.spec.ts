// K10 : liste publique lue par le proxy. Éteint ou build : vide, sans accès à la base.
import { afterEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ lister: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/server/seo-redirections/liste", () => ({ listerRedirectionsServies: m.lister }));

import { GET } from "../route";

afterEach(() => {
  vi.unstubAllEnvs();
  m.lister.mockReset();
});

describe("GET /api/interne/redirections", () => {
  it("éteint : 200 vide, base jamais lue", async () => {
    vi.stubEnv("SEO_REDIRECTIONS_ENABLED", "false");
    const r = await GET();
    expect([r.status, await r.text()]).toEqual([200, ""]);
    expect(m.lister).not.toHaveBeenCalled();
  });
  it("au build (base factice) : vide, base jamais lue", async () => {
    vi.stubEnv("SEO_REDIRECTIONS_ENABLED", "true");
    vi.stubEnv("DATABASE_URL", "postgresql://stub:stub@stub.invalid:5432/stub");
    expect(await (await GET()).text()).toBe("");
    expect(m.lister).not.toHaveBeenCalled();
  });
  it("allumé : une ligne par redirection, jamais indexée", async () => {
    vi.stubEnv("SEO_REDIRECTIONS_ENABLED", "true");
    vi.stubEnv("DATABASE_URL", "postgresql://x");
    m.lister.mockResolvedValue([{ source: "/fr/blog/a", cible: "/fr/blog/b" }]);
    const r = await GET();
    expect(await r.text()).toBe("/fr/blog/a\t/fr/blog/b\n");
    expect(r.headers.get("x-robots-tag")).toContain("noindex");
  });
  it("base en panne ou table absente : 503 sans détail, jamais mis en cache", async () => {
    vi.stubEnv("SEO_REDIRECTIONS_ENABLED", "true");
    vi.stubEnv("DATABASE_URL", "postgresql://x");
    m.lister.mockRejectedValue(new Error("secret interne"));
    const r = await GET();
    expect([r.status, await r.text()]).toEqual([503, ""]);
    expect(r.headers.get("cache-control")).toBe("no-store");
  });
});
