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

vi.mock("@/lib/equipe/carte-source", () => ({
  lireCarteCollaborateurs: async () => ({ fiches: [] }),
}));

const racine = mkdtempSync(join(tmpdir(), "equipe-og-route-"));
process.env["TEAM_PHOTO_PUBLIC_PATH"] = racine;
const J = "1a2b3c4d" + "e".repeat(24);

import { GET } from "./route";
import { svgCarteOg } from "./carte-og";
import { miseEnPagePrenom } from "./mise-en-page";
import { readFileSync } from "node:fs";

const lireSource = (f: string) =>
  readFileSync(join(process.cwd(), "src/app/api/og/equipe/[slug]", f), "utf8");
const MOTS_INTERDITS =
  /réseau|apporteur|indépendant|commercial|freelance|salarié|employé|depuis \d{4}/i;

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

  it("logo rectangle couleur de 300 px au moins, jamais le carré ; aucun mot interdit", () => {
    const source = lireSource("route.tsx");
    expect(source).toContain("axion-ia-logo-vectoriel-couleur.svg");
    expect(source).not.toContain("lireVariantePublique");
    expect(source).not.toMatch(/icone-carre|logo-icon/);
    expect(source).toMatch(/LARGEUR_LOGO = (3\d\d|[4-9]\d\d)/);
    for (const f of ["route.tsx", "carte-og.ts", "mise-en-page.ts"]) {
      expect(lireSource(f).replace(/\/\/.*$/gm, "")).not.toMatch(MOTS_INTERDITS);
    }
  });

  it.each([
    ["court, ville courte, 4:5", "Li", "Lyon", "collaboratrice", 640, 800],
    ["prénom long", "Alexandrine", "Lyon", "collaborateur", 640, 800],
    [
      "prénom composé, ville longue, neutre",
      "Jean-Baptiste",
      "Saint-Germain-en-Laye",
      "neutre",
      640,
      800,
    ],
    ["photo carrée", "Gaëlle", "Nantes", "collaboratrice", 640, 640],
    ["sans ville : département seul", "Camille", null, "collaboratrice", 640, 800],
  ])("cas limite (%s) : 200, PNG 1200 × 630", async (_n, prenom, ville, accord, w, h) => {
    const webp = await sharp({
      create: { width: w, height: h, channels: 3, background: { r: 120, g: 90, b: 70 } },
    })
      .webp()
      .toBuffer();
    writeFileSync(join(racine, `${J}-p640.webp`), webp);
    m.findFirst.mockResolvedValue({
      ...ok,
      firstName: prenom,
      locationLabel: ville,
      afficherVille: ville !== null,
      categoryAnswers: { commun: { presenteeComme: accord } },
    });
    const r = await appel("camille-lyon");
    expect(r.status).toBe(200);
    const meta = await sharp(Buffer.from(await r.arrayBuffer())).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual(["png", 1200, 630]);
  });

  it("prénom : au moins 64 px, coupé au tiret s'il est très long", () => {
    expect(miseEnPagePrenom("Li").corps).toBe(150);
    expect(miseEnPagePrenom("Gaëlle").corps).toBeGreaterThanOrEqual(130);
    const long = miseEnPagePrenom("Jean-Baptiste");
    expect(long.lignes).toEqual(["Jean-", "Baptiste"]);
    expect(long.corps).toBeGreaterThanOrEqual(64);
    expect(miseEnPagePrenom("Anne-Charlotte-Marie").corps).toBeGreaterThanOrEqual(64);
    expect(miseEnPagePrenom("Maximiliennedelaville").corps).toBeGreaterThanOrEqual(64);
  });

  it("carte : le point de la personne est distinct, jamais de texte ni de visage", () => {
    const svg = svgCarteOg({ points: [{ x: 100, y: 100 }], sien: { x: 300, y: 300 }, total: 6 });
    expect(svg).toContain('cx="300"');
    expect(svg).toContain('cx="100"');
    expect(svg).not.toMatch(/<text|<image/);
    expect(svgCarteOg({ points: [], sien: null, total: 0 })).toContain("<path");
  });

  it("aucun nombre sous 5 collaborateurs (aucun chiffre inventé)", () => {
    const source = lireSource("route.tsx");
    expect(source).toContain("SEUIL_NOMBRE_AFFICHE");
    expect(lireSource("carte-og.ts")).toMatch(/SEUIL_NOMBRE_AFFICHE = 5/);
    expect(source).toContain("Une équipe partout en France");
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
