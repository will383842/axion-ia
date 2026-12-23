// @vitest-environment node

// La route de spécimens PDF de la refonte 2027 : admin seulement, liste blanche, jamais mise en cache.

import { beforeEach, describe, expect, it, vi } from "vitest";

const authMock = vi.fn();
vi.mock("@/auth", () => ({ auth: () => authMock() }));

import { GET } from "./route";

function appeler(piece: string) {
  return GET({ url: `https://axion-ia.com/api/admin/refonte-pdf/${piece}` } as never, {
    params: Promise.resolve({ piece }),
  });
}

function connecte(role: string | undefined) {
  authMock.mockResolvedValue({ user: { id: "u1", role } });
}

beforeEach(() => authMock.mockReset());

describe("spécimens PDF refonte 2027", () => {
  it("refuse un visiteur sans session, en 401 et sans redirection", async () => {
    authMock.mockResolvedValue(null);
    const res = await appeler("chassis");
    expect(res.status).toBe(401);
    expect(res.headers.get("location")).toBeNull();
    expect(res.headers.get("content-type")).not.toContain("pdf");
  });

  it("refuse tout rôle qui n'est pas admin, en 403", async () => {
    for (const role of ["reader", "editor", undefined, "candidat", "apporteur"]) {
      connecte(role);
      const res = await appeler("chassis");
      expect(res.status, `rôle ${String(role)}`).toBe(403);
      expect(res.headers.get("content-type")).not.toContain("pdf");
    }
  });

  it("répond 404 pour une pièce inconnue ou une tentative de chemin", async () => {
    connecte("admin");
    for (const piece of ["inconnue", "../etc/passwd", "CHASSIS", "constructor", "__proto__", ""]) {
      const res = await appeler(piece);
      expect(res.status, piece).toBe(404);
    }
  });

  it("sert le spécimen du châssis à un admin : PDF, jamais en cache, jamais indexé", async () => {
    for (const role of ["admin", "super_admin"]) {
      connecte(role);
      const res = await appeler("chassis");
      expect(res.status, role).toBe(200);
      expect(res.headers.get("content-type")).toBe("application/pdf");
      expect(res.headers.get("cache-control")).toBe("private, no-store");
      expect(res.headers.get("x-robots-tag")).toBe("noindex, nofollow");
      const octets = new Uint8Array(await res.arrayBuffer());
      expect(Buffer.from(octets.subarray(0, 4)).toString("latin1")).toBe("%PDF");
    }
  }, 30_000);

  it("le filigrane SPÉCIMEN est posé sur chaque page du PDF servi", async () => {
    connecte("admin");
    const res = await appeler("chassis");
    const { extractText, getDocumentProxy } = await import("unpdf");
    const doc = await getDocumentProxy(new Uint8Array(await res.arrayBuffer()));
    const { text } = await extractText(doc, { mergePages: false });
    expect(text.length).toBeGreaterThanOrEqual(2);
    for (const page of text) expect(page.replace(/\s+/g, "")).toContain("SPÉCIMEN");
  }, 30_000);
});
