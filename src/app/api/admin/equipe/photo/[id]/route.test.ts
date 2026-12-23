/**
 * @vitest-environment node
 */
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ findUnique: vi.fn(), auth: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/auth", () => ({ auth: m.auth }));
vi.mock("@/lib/prisma", () => ({ prisma: { teamMember: { findUnique: m.findUnique } } }));

const racine = mkdtempSync(join(tmpdir(), "equipe-apercu-"));
process.env["TEAM_PHOTO_PUBLIC_PATH"] = racine;
const J = "b".repeat(32);
writeFileSync(join(racine, `${J}-256.webp`), "webp-256");

import { GET } from "./route";

const ID = "11111111-1111-4111-8111-111111111111";
const appel = (id: string) => GET(new Request("http://x"), { params: Promise.resolve({ id }) });
// Une fiche NON publiée : c'est tout l'objet de cette route.
const fiche = { photoKind: "reelle", photoUrl256: `/api/equipe/photo/${J}/256` };

beforeEach(() => {
  m.findUnique.mockReset();
  m.auth.mockReset();
  m.auth.mockResolvedValue({ user: { id: "admin-1", role: "admin" } });
  m.findUnique.mockResolvedValue(fiche);
});
afterAll(() => rmSync(racine, { recursive: true, force: true }));

describe("GET /api/admin/equipe/photo/[id]", () => {
  it("sert la variante 256 à un administrateur, sans cache", async () => {
    const r = await appel(ID);
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("image/webp");
    expect(r.headers.get("cache-control")).toBe("no-store");
  });

  it.each([
    ["sans session", null],
    ["éditeur", { user: { id: "u", role: "editor" } }],
    ["secrétaire", { user: { id: "u", role: "secretaire" } }],
    ["lecture seule", { user: { id: "u", role: "reader" } }],
  ])("403 sans rôle administrateur (%s), sans lire la base", async (_n, session) => {
    m.auth.mockResolvedValue(session);
    const r = await appel(ID);
    expect(r.status).toBe(403);
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(m.findUnique).not.toHaveBeenCalled();
  });

  it("404 : identifiant invalide, fiche inconnue, avatar, fichier absent", async () => {
    expect((await appel("../../etc/passwd")).status).toBe(404);
    m.findUnique.mockResolvedValue(null);
    expect((await appel(ID)).status).toBe(404);
    m.findUnique.mockResolvedValue({ photoKind: "avatar", photoUrl256: null });
    expect((await appel(ID)).status).toBe(404);
    m.findUnique.mockResolvedValue({
      photoKind: "reelle",
      photoUrl256: `/api/equipe/photo/${"c".repeat(32)}/256`,
    });
    expect((await appel(ID)).status).toBe(404);
  });
});
