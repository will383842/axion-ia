/**
 * @vitest-environment node
 *
 * D3 — cache long UNIQUEMENT sur une adresse versionnée.
 *
 * Trois comportements sont verrouillés :
 *  1. URL avec empreinte `?v=…` → `public, max-age=31536000, immutable` ;
 *  2. URL nue (anciens liens) → `public, max-age=3600`, jamais `immutable` ;
 *  3. l'empreinte dérive du contenu : deux contenus → deux adresses.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ racine: "" }));

vi.mock("@/server/image-bank/utils/paths", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/image-bank/utils/paths")>();
  return { ...actual, getStorageBasePath: () => h.racine };
});

import {
  IMAGE_CACHE_COURT,
  IMAGE_CACHE_IMMUTABLE,
  versionedImageUrl,
} from "@/server/image-bank/utils/paths";
import { GET } from "./route";

const ID = "3f1c2b4a-5d6e-4f70-8a9b-0c1d2e3f4a5b";
const FICHIER = "image-lg.webp";
const SITE = "https://axion-ia.com";

const racine = mkdtempSync(join(tmpdir(), "image-bank-serve-"));
h.racine = racine;
mkdirSync(join(racine, ID), { recursive: true });
writeFileSync(join(racine, ID, FICHIER), Buffer.from("contenu-image"));

afterAll(() => rmSync(racine, { recursive: true, force: true }));

function appel(query = ""): Promise<Response> {
  return GET(new Request(`${SITE}/image-bank/${ID}/${FICHIER}${query}`), {
    params: Promise.resolve({ id: ID, file: FICHIER }),
  });
}

describe("servir /image-bank/[id]/[file]", () => {
  it("URL avec empreinte → cache d'un an, immutable", async () => {
    const r = await appel("?v=abc123def456");
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("image/webp");
    expect(r.headers.get("cache-control")).toBe(IMAGE_CACHE_IMMUTABLE);
    expect(IMAGE_CACHE_IMMUTABLE).toMatch(/max-age=31536000/);
    expect(IMAGE_CACHE_IMMUTABLE).toMatch(/immutable/);
  });

  it("URL sans empreinte → cache court, jamais immutable", async () => {
    const r = await appel();
    expect(r.status).toBe(200);
    expect(r.headers.get("cache-control")).toBe(IMAGE_CACHE_COURT);
    expect(IMAGE_CACHE_COURT).toMatch(/max-age=3600/);
    expect(IMAGE_CACHE_COURT).not.toMatch(/immutable/);
  });

  it("l'URL change quand le contenu change (hash puis date de modification)", () => {
    const chemin = "/image-bank/u/image-lg.webp";
    const contenuA = { fileHash: "a".repeat(64), updatedAt: new Date("2026-01-01") };
    const contenuB = { fileHash: "b".repeat(64), updatedAt: new Date("2026-01-01") };
    const urlA = versionedImageUrl(SITE, chemin, contenuA);

    // Même contenu → même adresse ; contenu différent → adresse différente.
    expect(versionedImageUrl(SITE, chemin, contenuA)).toBe(urlA);
    expect(urlA).toBe(`${SITE}${chemin}?v=${"a".repeat(12)}`);
    expect(versionedImageUrl(SITE, chemin, contenuB)).not.toBe(urlA);

    // Images seedées sans fileHash : la date de modification porte l'empreinte.
    const seedJour1 = { updatedAt: new Date("2026-01-01") };
    const seedJour2 = { updatedAt: new Date("2026-01-02") };
    expect(versionedImageUrl(SITE, "images/x.webp", seedJour1)).not.toBe(
      versionedImageUrl(SITE, "images/x.webp", seedJour2),
    );
  });
});

describe("dossier technique de l'import", () => {
  it("🔴 /image-bank/.import-tmp/<fichier> répond 404, jamais le contenu", async () => {
    // Le dossier vit sous la racine servie : seul un identifiant uuid est servable.
    mkdirSync(join(racine, ".import-tmp"), { recursive: true });
    writeFileSync(join(racine, ".import-tmp", "image-lg.webp"), Buffer.from("brouillon"));
    const r = await GET(new Request(`${SITE}/image-bank/.import-tmp/image-lg.webp`), {
      params: Promise.resolve({ id: ".import-tmp", file: "image-lg.webp" }),
    });
    expect(r.status).toBe(404);
    const r2 = await GET(new Request(`${SITE}/image-bank/${ID}/..%2F.import-tmp%2Fx.webp`), {
      params: Promise.resolve({ id: ID, file: "../.import-tmp/image-lg.webp" }),
    });
    expect(r2.status).toBe(404);
  });
});
