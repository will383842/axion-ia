import { describe, it, expect, vi, beforeEach } from "vitest";

const revaliderMock = vi.fn();
vi.mock("@/lib/equipe/revalider", () => ({
  revaliderPagesEquipeApresMiseEnLigne: (...a: unknown[]) => revaliderMock(...a),
}));

import { POST } from "../route";

const SECRET = "secret-de-test-suffisamment-long";

function req(secret?: string): Request {
  const headers: Record<string, string> = {};
  if (secret !== undefined) headers["X-Revalidate-Secret"] = secret;
  return new Request("https://axion-ia.com/api/internal/revalider-equipe", {
    method: "POST",
    headers,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  process.env.REVALIDATE_SECRET = SECRET;
  revaliderMock.mockResolvedValue({
    cheminsRevalides: ["/fr/equipe", "/fr/implantations/pays-de-la-loire/departement/44"],
    urlsPurgees: [],
    edgeConfigure: false,
    urlsEcartees: 0,
  });
});

describe("POST /api/internal/revalider-equipe", () => {
  it("refuse sans en-tête secret", async () => {
    const res = await POST(req() as never);
    expect(res.status).toBe(401);
    expect(revaliderMock).not.toHaveBeenCalled();
  });

  it("refuse avec un mauvais secret", async () => {
    const res = await POST(req("mauvais") as never);
    expect(res.status).toBe(401);
    expect(revaliderMock).not.toHaveBeenCalled();
  });

  it("refuse toujours si la variable d'environnement est absente", async () => {
    delete process.env.REVALIDATE_SECRET;
    expect((await POST(req(SECRET) as never)).status).toBe(401);
    expect((await POST(req("") as never)).status).toBe(401);
    expect(revaliderMock).not.toHaveBeenCalled();
  });

  it("avec le bon secret, revalide et rend la liste des chemins", async () => {
    const res = await POST(req(SECRET) as never);
    expect(res.status).toBe(200);
    expect(revaliderMock).toHaveBeenCalledTimes(1);
    const json = await res.json();
    expect(json.revalidated.paths).toContain("/fr/equipe");
  });
});
