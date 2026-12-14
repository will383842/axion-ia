/**
 * @vitest-environment node
 */
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const m = vi.hoisted(() => ({ findFirst: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: { teamMember: { findFirst: m.findFirst }, siteSetting: { findMany: async () => [] } },
}));

const racine = mkdtempSync(join(tmpdir(), "equipe-og-route-"));
process.env["TEAM_PHOTO_PUBLIC_PATH"] = racine;
const J = "1a2b3c4d" + "e".repeat(24);

import { GET } from "./route";

const appel = (slug: string) => GET(new Request("http://x"), { params: Promise.resolve({ slug }) });

const ok = {
  slug: "camille-lyon",
  category: "apporteur",
  firstName: "Camille",
  organizationName: null,
  jobTitle: "Collaboratrice",
  headline: null,
  bioMd: "",
  skills: [],
  languages: [],
  categoryAnswers: { commun: { presenteeComme: "collaboratrice" } },
  questionnaireVersion: "v2",
  linkedinUrl: null,
  websiteUrl: null,
  citySlug: "lyon",
  afficherVille: true,
  departmentCode: "69",
  locationLabel: "Lyon",
  latitude: null,
  longitude: null,
  showOnMap: true,
  photoKind: "reelle",
  photoUrl256: `/api/equipe/photo/${J}/256`,
  photoUrl1024: `/api/equipe/photo/${J}/1024`,
  photoAlt: null,
  photoConsentAt: new Date(),
  linkedinConsentAt: null,
  publishedAt: new Date(),
  updatedAt: new Date(),
  apporteurReseauId: "app-1",
  photoValideeAt: new Date(),
};

beforeAll(async () => {
  const webp = await sharp({
    create: { width: 640, height: 800, channels: 3, background: { r: 136, g: 153, b: 119 } },
  })
    .webp()
    .toBuffer();
  writeFileSync(join(racine, `${J}-p640.webp`), webp);
});
beforeEach(() => {
  m.findFirst.mockReset();
  delete process.env["DATABASE_URL"];
});
afterAll(() => rmSync(racine, { recursive: true, force: true }));

describe("GET /api/og/equipe/[slug]", () => {
  it("fiche publiée : 200, image/png de 1200 × 630, cache court", async () => {
    m.findFirst.mockResolvedValue(ok);
    const r = await appel("camille-lyon");
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("image/png");
    expect(r.headers.get("cache-control")).toBe("public, max-age=300, s-maxage=300");
    const meta = await sharp(Buffer.from(await r.arrayBuffer())).metadata();
    expect(meta.format).toBe("png");
    expect(meta.width).toBe(1200);
    expect(meta.height).toBe(630);
  });

  it("accord neutre : « De l'équipe Axion-IA.com », jamais « réseau »", async () => {
    const source = (await import("node:fs")).readFileSync(
      join(process.cwd(), "src/app/api/og/equipe/[slug]/route.tsx"),
      "utf8",
    );
    expect(source).toContain("De l'équipe Axion-IA.com");
    expect(source).not.toContain("Du réseau");
    m.findFirst.mockResolvedValue({
      ...ok,
      categoryAnswers: { commun: { presenteeComme: "neutre" } },
    });
    const r = await appel("camille-lyon");
    expect(r.status).toBe(200);
  });

  it("logo rectangle dans le panneau (pas la variante à logo carré), aucun mot interdit", async () => {
    const source = (await import("node:fs")).readFileSync(
      join(process.cwd(), "src/app/api/og/equipe/[slug]/route.tsx"),
      "utf8",
    );
    expect(source).toContain("axion-ia-logo-vectoriel-blanc-fond-sombre.svg");
    expect(source).not.toContain("lireVariantePublique");
    expect(source).toMatch(/LARGEUR_LOGO = (2[4-9]\d|[3-9]\d\d)/);
    expect(source).not.toMatch(/réseau|apporteur|indépendant/i);
    m.findFirst.mockResolvedValue(ok);
    const r = await appel("camille-lyon");
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("image/png");
  });

  it("la base est relue à chaque appel (pas de force-static)", async () => {
    m.findFirst.mockResolvedValue(ok);
    await appel("camille-lyon");
    await appel("camille-lyon");
    expect(m.findFirst).toHaveBeenCalledTimes(2);
    const source = (await import("node:fs")).readFileSync(
      join(process.cwd(), "src/app/api/og/equipe/[slug]/route.tsx"),
      "utf8",
    );
    expect(source).not.toMatch(/dynamic\s*=\s*"force-static"/);
    expect(source).toMatch(/dynamic\s*=\s*"force-dynamic"/);
  });

  it("fiche retirée ou inconnue : 404 no-store", async () => {
    m.findFirst.mockResolvedValue(null);
    const r = await appel("camille-lyon");
    expect(r.status).toBe(404);
    expect(r.headers.get("cache-control")).toBe("no-store");
  });

  it("base du build (stub) : 404 sans appeler la base", async () => {
    process.env["DATABASE_URL"] = "postgresql://stub:stub@stub.invalid:5432/stub";
    const r = await appel("camille-lyon");
    expect(r.status).toBe(404);
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(m.findFirst).not.toHaveBeenCalled();
  });

  it("photo non validée : l'image reste servie, sans la photo", async () => {
    m.findFirst.mockResolvedValue({ ...ok, photoValideeAt: null });
    const r = await appel("camille-lyon");
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("image/png");
  });

  it("le slug de Williams n'est jamais servi par cette route", async () => {
    m.findFirst.mockResolvedValue({ ...ok, slug: "williams" });
    const r = await appel("williams");
    expect(r.status).toBe(404);
  });
});
