// L'aperçu en ligne d'une fiche jointe au questionnaire : 401 sans session, 403 sans rôle, 404 clé
// inconnue, 200 PDF en ligne et jamais mis en cache.
import { beforeEach, describe, expect, it, vi } from "vitest";

const authMock = vi.fn();
vi.mock("@/auth", () => ({ auth: () => authMock() }));
vi.mock("@/features/questionnaire-preaudit/fiches-jointes", () => ({
  clesValides: (b: readonly unknown[]) => b.filter((c) => c === "fiche-test"),
  rendreFicheClient: async () => Buffer.from("%PDF-1.4 test"),
}));

import { GET } from "./route";

const appeler = (cle: string) => GET({} as never, { params: Promise.resolve({ cle }) });

beforeEach(() => authMock.mockReset());

describe("GET /api/admin/questionnaire-fiches/[cle]", () => {
  it("401 sans session", async () => {
    authMock.mockResolvedValue(null);
    expect((await appeler("fiche-test")).status).toBe(401);
  });
  it("403 pour un rôle hors de la liste des échanges", async () => {
    authMock.mockResolvedValue({ user: { id: "u1", role: "inconnu" } });
    expect((await appeler("fiche-test")).status).toBe(403);
  });
  it("404 pour une clé hors catalogue", async () => {
    authMock.mockResolvedValue({ user: { id: "u1", role: "super_admin" } });
    expect((await appeler("../etc/passwd")).status).toBe(404);
  });
  it("200 : PDF en ligne, jamais en cache", async () => {
    authMock.mockResolvedValue({ user: { id: "u1", role: "super_admin" } });
    const r = await appeler("fiche-test");
    expect(r.status).toBe(200);
    expect(r.headers.get("Content-Type")).toBe("application/pdf");
    expect(r.headers.get("Content-Disposition")).toMatch(/^inline;/);
    expect(r.headers.get("Cache-Control")).toBe("private, no-store");
    expect(Buffer.from(await r.arrayBuffer()).toString()).toContain("%PDF");
  });
});
