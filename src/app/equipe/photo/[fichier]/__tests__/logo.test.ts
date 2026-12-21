/**
 * @vitest-environment node
 */
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const m = vi.hoisted(() => ({ findFirst: vi.fn(), findMany: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: { teamMember: { findFirst: m.findFirst }, siteSetting: { findMany: m.findMany } },
}));

const racine = mkdtempSync(join(tmpdir(), "equipe-photo-logo-"));
process.env["TEAM_PHOTO_PUBLIC_PATH"] = racine;
const J = "1a2b3c4d" + "e".repeat(24);
const photo = (l: number, h: number) =>
  sharp({ create: { width: l, height: h, channels: 3, background: { r: 0x3a, g: 0x6f, b: 0x8f } } })
    .webp({ lossless: true })
    .toBuffer();
let sansLogo1024: Buffer;
let sansLogo640: Buffer;
const AVEC_LOGO_DEPOSE = Buffer.from("avec-logo-depose-au-depot");

beforeAll(async () => {
  sansLogo1024 = await photo(1024, 1280);
  sansLogo640 = await photo(640, 800);
  writeFileSync(join(racine, `${J}-p1024.webp`), sansLogo1024);
  writeFileSync(join(racine, `${J}-p1024-l2.webp`), AVEC_LOGO_DEPOSE);
  writeFileSync(join(racine, `${J}-p1024-l.webp`), "ancien-logo-rond-jamais-servi");
  writeFileSync(join(racine, `${J}-p640.webp`), sansLogo640); // pas de variante -l2
});

import { GET } from "../route";
import { viderCacheInterrupteursEquipe } from "@/server/equipe/interrupteurs";

const NOM = "camille-lyon-collaboratrice-axion-ia-1a2b3c4d";
/** Éteint : adresse d'avant ; allumé : adresse `-l2`. */
const appel = (largeur: number, l2 = true) =>
  GET(new Request("http://x"), {
    params: Promise.resolve({ fichier: `${NOM}${l2 ? "-l2" : ""}-${largeur}.webp` }),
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

beforeEach(() => {
  m.findFirst.mockReset().mockResolvedValue(ok);
  m.findMany.mockReset();
  viderCacheInterrupteursEquipe();
  delete process.env["DATABASE_URL"];
});
afterAll(() => rmSync(racine, { recursive: true, force: true }));

const octets = async (r: Response) => Buffer.from(await r.arrayBuffer());

/** Part de colonnes de la bande basse de droite qui ne sont plus de la couleur de la photo. */
async function largeurLogoRelative(buf: Buffer): Promise<number> {
  const { data, info } = await sharp(buf).raw().toBuffer({ resolveWithObject: true });
  const bas = Math.round(info.height * 0.9);
  let colonnes = 0;
  for (let x = Math.round(info.width * 0.4); x < info.width; x++) {
    const i = (bas * info.width + x) * info.channels;
    if (Math.abs((data[i] ?? 0) - 0x3a) > 12) colonnes++;
  }
  return colonnes / info.width;
}

describe("logo incrusté dans le fichier image servi (equipe.logo_photo)", () => {
  it("interrupteur éteint : octets de la variante sans logo", async () => {
    reglage({ actif: false, depuis: null });
    expect(await octets(await appel(1024, false))).toEqual(sansLogo1024);
  });

  it("clé absente : sans logo", async () => {
    reglage(undefined);
    expect(await octets(await appel(1024, false))).toEqual(sansLogo1024);
  });

  it("allumé : octets de la variante `-l2` (jamais l'ancienne `-l` au logo rond)", async () => {
    reglage({ actif: true, depuis: "2026-12-07T10:00:00.000Z" });
    const r = await appel(1024);
    expect(r.status).toBe(200);
    expect(await octets(r)).toEqual(AVEC_LOGO_DEPOSE);
  });

  it("ETag : change avec l'interrupteur et porte la version du logo", async () => {
    reglage({ actif: false, depuis: null });
    const eteint = (await appel(1024, false)).headers.get("etag");
    viderCacheInterrupteursEquipe();
    reglage({ actif: true, depuis: "2026-12-07T10:00:00.000Z" });
    const allume = (await appel(1024)).headers.get("etag");
    expect(eteint).toBe('"1a2b3c4d-1024-webp-n"');
    expect(allume).toBe('"1a2b3c4d-1024-webp-l2"');
  });

  it("allumé, variante `-l2` absente : composée à la volée, logo en bas à droite, écrite sur disque", async () => {
    reglage({ actif: true, depuis: "2026-12-07T10:00:00.000Z" });
    const r = await appel(640);
    expect(r.status).toBe(200);
    const servi = await octets(r);
    expect(servi.equals(sansLogo640)).toBe(false);
    expect(await largeurLogoRelative(servi)).toBeGreaterThanOrEqual(0.25);
    const surDisque = join(racine, `${J}-p640-l2.webp`);
    expect(existsSync(surDisque)).toBe(true);
    expect(readdirSync(racine).filter((n) => n.endsWith(".tmp"))).toEqual([]);
    // Deuxième demande : relue sur disque, mêmes octets, sans recomposer.
    expect((await octets(await appel(640))).equals(servi)).toBe(true);
  });

  it("base des réglages en panne : sans logo, photo servie", async () => {
    m.findMany.mockRejectedValue(new Error("P1001"));
    const r = await appel(1024, false);
    expect(r.status).toBe(200);
    expect(await octets(r)).toEqual(sansLogo1024);
  });

  it("base stub (build) : 404, aucune lecture de réglage", async () => {
    process.env["DATABASE_URL"] = "postgresql://stub:stub@stub.invalid:5432/stub";
    expect((await appel(1024)).status).toBe(404);
    expect(m.findMany).not.toHaveBeenCalled();
  });
});
