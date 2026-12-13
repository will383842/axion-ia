/**
 * @vitest-environment node
 */
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const m = vi.hoisted(() => ({ findFirst: vi.fn(), findMany: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: { teamMember: { findFirst: m.findFirst }, siteSetting: { findMany: m.findMany } },
}));

const racine = mkdtempSync(join(tmpdir(), "equipe-photo-logo-"));
process.env["TEAM_PHOTO_PUBLIC_PATH"] = racine;
const J = "1a2b3c4d" + "e".repeat(24);
writeFileSync(join(racine, `${J}-p1024.webp`), "sans-logo");
writeFileSync(join(racine, `${J}-p1024-l.webp`), "avec-logo");
writeFileSync(join(racine, `${J}-p640.webp`), "sans-logo-640"); // pas de variante -l

import { GET } from "../route";
import { viderCacheInterrupteursEquipe } from "@/server/equipe/interrupteurs";

const NOM = "camille-lyon-collaboratrice-axion-ia-1a2b3c4d";
const appel = (largeur: number) =>
  GET(new Request("http://x"), {
    params: Promise.resolve({ fichier: `${NOM}-${largeur}.webp` }),
  });
const ok = {
  slug: "camille-lyon",
  status: "publie",
  category: "apporteur",
  photoKind: "reelle",
  photoConsentAt: new Date(),
  erasureRequestedAt: null,
  photoUrl256: `/api/equipe/photo/${J}/256`,
  photoUrl1024: `/api/equipe/photo/${J}/1024`,
  apporteurReseauId: "app-1",
  photoValideeAt: new Date(),
  categoryAnswers: { commun: { presenteeComme: "collaboratrice" } },
};
const reglage = (valeur: unknown) =>
  m.findMany.mockResolvedValue(
    valeur === undefined
      ? []
      : [{ key: "equipe.logo_photo", value: valeur, updatedAt: null, updatedByAdminId: null }],
  );
const texte = async (r: Response) => Buffer.from(await r.arrayBuffer()).toString();

beforeEach(() => {
  m.findFirst.mockReset().mockResolvedValue(ok);
  m.findMany.mockReset();
  viderCacheInterrupteursEquipe();
  delete process.env["DATABASE_URL"];
});
afterAll(() => rmSync(racine, { recursive: true, force: true }));

describe("logo sur la photo publiée (equipe.logo_photo)", () => {
  it("interrupteur éteint : octets de la variante sans logo", async () => {
    reglage({ actif: false, depuis: null });
    expect(await texte(await appel(1024))).toBe("sans-logo");
  });

  it("clé absente : sans logo", async () => {
    reglage(undefined);
    expect(await texte(await appel(1024))).toBe("sans-logo");
  });

  it("interrupteur allumé : octets de la variante avec logo", async () => {
    reglage({ actif: true, depuis: "2026-12-07T10:00:00.000Z" });
    const r = await appel(1024);
    expect(r.status).toBe(200);
    expect(await texte(r)).toBe("avec-logo");
  });

  it("base des réglages en panne : sans logo, photo servie", async () => {
    m.findMany.mockRejectedValue(new Error("P1001"));
    const r = await appel(1024);
    expect(r.status).toBe(200);
    expect(await texte(r)).toBe("sans-logo");
  });

  it("allumé mais variante avec logo absente du disque : sans logo, jamais 404", async () => {
    reglage({ actif: true, depuis: "2026-12-07T10:00:00.000Z" });
    const r = await appel(640);
    expect(r.status).toBe(200);
    expect(await texte(r)).toBe("sans-logo-640");
  });

  it("base stub (build) : sans logo, aucune lecture de réglage", async () => {
    process.env["DATABASE_URL"] = "postgresql://stub:stub@stub.invalid:5432/stub";
    expect((await appel(1024)).status).toBe(404);
    expect(m.findMany).not.toHaveBeenCalled();
  });
});
