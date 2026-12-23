import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { authMock, rechercheMock } = vi.hoisted(() => ({
  authMock: vi.fn(),
  rechercheMock: vi.fn(),
}));

vi.mock("@/auth", () => ({ auth: authMock }));
vi.mock("@/server/content-gen/provenance/recherche-par-version-guide", () => ({
  rechercherParVersionGuide: rechercheMock,
}));

import { GET } from "../route";

const appel = (q: string) =>
  GET(new NextRequest(`http://localhost/api/admin/content-gen/guide-version${q}`));

describe("GET /api/admin/content-gen/guide-version", () => {
  beforeEach(() => {
    authMock.mockReset().mockResolvedValue({ user: { role: "admin" } });
    rechercheMock.mockReset().mockResolvedValue({ lignes: [] });
  });

  it.each([null, { user: { role: "editor" } }, { user: {} }])(
    "401 sans rôle admin (%j)",
    async (session) => {
      authMock.mockResolvedValue(session);
      expect((await appel("?version=v2.0-0123abcd")).status).toBe(401);
      expect(rechercheMock).not.toHaveBeenCalled();
    },
  );

  it.each(["", "?version=v2.0", "?version=v2.0-XYZ", "?version=%27%20OR%201"])(
    "400 si la version est mal formée (%s)",
    async (q) => {
      expect((await appel(q)).status).toBe(400);
      expect(rechercheMock).not.toHaveBeenCalled();
    },
  );

  it("200 sans cache, paramètres transmis", async () => {
    authMock.mockResolvedValue({ user: { role: "super_admin" } });
    const res = await appel("?version=v2.0-0123abcd&page=2&limite=20&jours=30");
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(rechercheMock).toHaveBeenCalledWith({
      version: "v2.0-0123abcd",
      page: 2,
      limite: 20,
      jours: 30,
    });
  });

  it("borne la limite à 100 et ignore les valeurs illisibles", async () => {
    await appel("?version=v2.0-0123abcd&limite=5000&page=abc&jours=-3");
    expect(rechercheMock).toHaveBeenCalledWith({ version: "v2.0-0123abcd", limite: 100 });
  });
});
