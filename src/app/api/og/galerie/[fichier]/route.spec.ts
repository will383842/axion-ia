// @vitest-environment node
import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";

const bd = vi.hoisted(() => ({ findFirst: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { imageAssetTranslation: { findFirst: bd.findFirst } } }));

import { versionCartePartage } from "@/lib/galerie/carte-partage";
import { TRADUCTION_SANS_RETIREES } from "@/lib/galerie/images-retirees";
import { imageVersionFor } from "@/server/image-bank/utils/paths";

import { GET } from "./route";

const LOGO = "axion-ia-logo-horizontal-fond-blanc";
const CARRE = "axion-ia-proposition-moins-taches-plus-valeur-carre";
const FONDATEUR = "axion-ia-williams-jullin-reunion-dirigeant";

function ligne(slug: string, image: Record<string, unknown> = {}) {
  return {
    slug,
    image: {
      id: "11111111-1111-4111-8111-111111111111",
      slug,
      filePath: `images/${slug}.webp`,
      fileHash: null,
      module: "propositions",
      licenseType: "cc-by-4.0",
      copyrightHolder: null,
      publishedAt: new Date("2026-01-02T10:00:00Z"),
      updatedAt: new Date("2026-01-03T10:00:00Z"),
      createdAt: new Date("2026-01-01T10:00:00Z"),
      ...image,
    },
  };
}

/** Requête brute, avec la fin d'adresse donnée. */
const demander = (fichier: string, fin = "") =>
  GET(new Request(`https://axion-ia.com/api/og/galerie/${fichier}${fin}`), {
    params: Promise.resolve({ fichier }),
  });

const V = `?v=${versionCartePartage(imageVersionFor(ligne(CARRE).image))}`;

/** Requête à l'adresse déclarée par la fiche. */
const appeler = (fichier: string) => demander(fichier, V);

async function xmpDe(r: Response): Promise<string> {
  const m = await sharp(Buffer.from(await r.arrayBuffer())).metadata();
  return m.xmp?.toString("utf8") ?? "";
}

beforeEach(() => bd.findFirst.mockReset().mockResolvedValue(null));

describe("GET /api/og/galerie/<slug>.jpg", () => {
  it("rend un JPEG 1200 × 630 du vrai fichier, crédité CC BY", async () => {
    bd.findFirst.mockResolvedValue(ligne(CARRE));
    const r = await appeler(`${CARRE}.jpg`);
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("image/jpeg");
    const octets = Buffer.from(await r.clone().arrayBuffer());
    expect(await sharp(octets).metadata()).toMatchObject({ width: 1200, height: 630 });
    const xmp = await xmpDe(r);
    expect(xmp).toContain("creativecommons.org/licenses/by/4.0");
    expect(xmp).toContain("<photoshop:Credit>Axion-IA.com</photoshop:Credit>");
    expect(xmp).not.toContain("<photoshop:Credit>Axion IA SAS");
  });

  it.each([
    ["logo", LOGO, { module: "logo" }],
    ["photo réservée", FONDATEUR, { licenseType: "all-rights-reserved" }],
    ["mise en situation du fondateur", FONDATEUR, {}],
  ])("%s : aucune mention CC BY dans le fichier", async (_, slug, image) => {
    bd.findFirst.mockResolvedValue(ligne(slug, image));
    const r = await appeler(`${slug}.jpg`);
    expect(r.status).toBe(200);
    expect(await xmpDe(r)).not.toMatch(/creativecommons|CC BY/i);
  });

  it("image faite par IA : crédit dans le fichier, ni licence ni ©", async () => {
    const ia = "axion-ia-home-bandeau-team";
    bd.findFirst.mockResolvedValue(ligne(ia));
    const xmp = await xmpDe(await appeler(`${ia}.jpg`));
    expect(xmp).toContain("<photoshop:Credit>Axion-IA.com</photoshop:Credit>");
    expect(xmp).not.toMatch(/creativecommons|CC BY|©|CopyrightOwner|UsageTerms/);
  });

  it("adresse déclarée par la page : cache d'un an", async () => {
    bd.findFirst.mockResolvedValue(ligne(CARRE));
    expect((await appeler(`${CARRE}.jpg`)).headers.get("cache-control")).toContain("immutable");
  });

  it.each(["", "?v=1-vieux", `${V}&x=1`, `?x=1&${V.slice(1)}`])(
    "adresse « %s » : renvoi vers l'adresse déclarée, sans fabriquer la carte",
    async (fin) => {
      bd.findFirst.mockResolvedValue(ligne(CARRE));
      const r = await demander(`${CARRE}.jpg`, fin);
      expect(r.status).toBe(302);
      expect(r.headers.get("location")).toBe(`/api/og/galerie/${CARRE}.jpg${V}`);
      expect(r.headers.get("cache-control")).toBe("no-store");
      expect(await r.text()).toBe("");
    },
  );

  it("nom invalide ou image inconnue : 404 jamais mise en cache", async () => {
    for (const nom of ["../secret.jpg", "..%2Fsecret.jpg", CARRE, `${CARRE}.png`, "inconnue.jpg"]) {
      const r = await appeler(nom);
      expect(r.status, nom).toBe(404);
      expect(r.headers.get("cache-control")).toBe("no-store");
    }
  });

  it("ne lit que les images en ligne : ni dépubliée en français, ni désactivée, ni supprimée, ni retirée", async () => {
    await appeler(`${CARRE}.jpg`);
    expect(bd.findFirst.mock.calls[0]?.[0].where).toMatchObject({
      slug: CARRE,
      languageCode: { in: ["fr"] },
      isPublished: true,
      image: { deletedAt: null, isActive: true },
      AND: [TRADUCTION_SANS_RETIREES],
    });
  });

  it.each([
    ["absent", "images/nexiste-pas.webp"],
    ["hors du dossier public", "../package.json"],
    ["illisible", "fonts/Manrope-Bold.ttf"],
  ])(
    "fichier %s : image de partage générale, jamais d'erreur ni de contenu du disque",
    async (_, filePath) => {
      const erreur = vi.spyOn(console, "error").mockImplementation(() => undefined);
      bd.findFirst.mockResolvedValue(ligne(CARRE, { filePath }));
      const r = await appeler(`${CARRE}.jpg`);
      expect(r.status).toBe(302);
      expect(r.headers.get("location")).toBe("/opengraph-image");
      expect(r.headers.get("cache-control")).toBe("no-store");
      erreur.mockRestore();
    },
  );
});
