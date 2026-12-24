import { beforeEach, describe, expect, it, vi } from "vitest";

const findUnique = vi.fn();
const upsert = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: {
    setting: { findUnique: (a: unknown) => findUnique(a), upsert: (a: unknown) => upsert(a) },
  },
}));
const rate = vi.fn();
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: (...a: unknown[]) => rate(...a) }));

import { POST } from "../route";

const SECRET = "secret-de-test-suffisamment-long";
const CORPS = {
  sha: "abc12345",
  shaPrecedent: null,
  gabarits: { accueil: { total: 1, non200: 0, noindex: 0 } },
  ecarts: [],
  favicon: { urls: ["/favicon.ico"], ecarts: [], changee: false },
};
const req = (body: unknown, secret: string | null = SECRET) =>
  new Request("https://axion-ia.com/api/internal/controle-mise-en-ligne", {
    method: "POST",
    headers: secret ? { "X-Revalidate-Secret": secret } : {},
    body: typeof body === "string" ? body : JSON.stringify(body),
  }) as never;
const ecrites = () => upsert.mock.calls[0]![0].create.value.entrees;

beforeEach(() => {
  vi.clearAllMocks();
  process.env.REVALIDATE_SECRET = SECRET;
  rate.mockResolvedValue({ allowed: true });
  findUnique.mockResolvedValue(null);
});

describe("POST /api/internal/controle-mise-en-ligne", () => {
  it("503 sans secret serveur, 401 sans le bon, 429, 400 : rien n'est écrit", async () => {
    expect((await POST(req(CORPS, null))).status).toBe(401);
    expect((await POST(req(CORPS, "faux"))).status).toBe(401);
    expect((await POST(req("{"))).status).toBe(400);
    expect((await POST(req({ sha: "x y" }))).status).toBe(400);
    rate.mockResolvedValueOnce({ allowed: false });
    expect((await POST(req(CORPS))).status).toBe(429);
    delete process.env.REVALIDATE_SECRET;
    expect((await POST(req(CORPS))).status).toBe(503);
    expect(upsert).not.toHaveBeenCalled();
  });

  it("ajoute en tête, remplace le même sha, garde 30 entrées", async () => {
    findUnique.mockResolvedValue({
      value: {
        entrees: [{ sha: "abc12345" }, ...Array.from({ length: 40 }, (_, i) => ({ sha: `s${i}` }))],
      },
    });
    expect((await POST(req(CORPS))).status).toBe(200);
    const e = ecrites();
    expect(e).toHaveLength(30);
    expect(e[0]).toMatchObject({ sha: "abc12345", gabarits: CORPS.gabarits });
    expect(typeof e[0].le).toBe("string");
    expect(e.filter((x: { sha: string }) => x.sha === "abc12345")).toHaveLength(1);
    expect(upsert.mock.calls[0]![0].where).toEqual({ key: "seo_controles_mise_en_ligne" });
  });

  it("une valeur en base illisible repart d'une liste vide ; base en panne : 503", async () => {
    findUnique.mockResolvedValueOnce({ value: "n'importe quoi" });
    await POST(req(CORPS));
    expect(ecrites()).toHaveLength(1);
    findUnique.mockRejectedValueOnce(new Error("base"));
    expect((await POST(req(CORPS))).status).toBe(503);
  });
});
