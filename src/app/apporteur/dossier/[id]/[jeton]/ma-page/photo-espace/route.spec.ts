/**
 * @vitest-environment node
 *
 * Aperçu de la photo d'espace : lien (id + jeton) contrôlé avant toute lecture, pièce du dossier du lien seulement,
 * `private, no-store`, 404 neutre.
 */
import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ dossier: vi.fn(), photo: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({ lireDossierParLien: m.dossier }));
vi.mock("@/features/apporteurs-reseau/page-equipe-photo-espace", () => ({
  lirePhotoEspace: m.photo,
}));

import { GET } from "./route";

const appeler = (id = "d1", jeton = "j") =>
  GET(new Request("http://x"), { params: Promise.resolve({ id, jeton }) });

beforeEach(async () => {
  vi.resetAllMocks();
  m.dossier.mockResolvedValue({ id: "d1", statut: "signe", restreint: false });
  const octets = await sharp({
    create: { width: 600, height: 600, channels: 3, background: { r: 136, g: 136, b: 136 } },
  })
    .jpeg()
    .toBuffer();
  m.photo.mockResolvedValue({ id: "p1", typeMime: "image/jpeg", octets });
});

describe("aperçu de la photo d'espace", () => {
  it("jeton faux : 404, aucune lecture de pièce", async () => {
    m.dossier.mockResolvedValue(null);
    const r = await appeler();
    expect(r.status).toBe(404);
    expect(r.headers.get("Cache-Control")).toBe("private, no-store");
    expect(m.photo).not.toHaveBeenCalled();
  });
  it("dossier restreint ou non signé : 404", async () => {
    m.dossier.mockResolvedValue({ id: "d1", statut: "signe", restreint: true });
    expect((await appeler()).status).toBe(404);
    expect(m.photo).not.toHaveBeenCalled();
  });
  it("lit la pièce du dossier DU LIEN, jamais un autre", async () => {
    await appeler("d1");
    expect(m.photo).toHaveBeenCalledWith("d1");
  });
  it("sert un WebP privé, sans cache", async () => {
    const r = await appeler();
    expect(r.status).toBe(200);
    expect(r.headers.get("Content-Type")).toBe("image/webp");
    expect(r.headers.get("Cache-Control")).toBe("private, no-store");
  });
  it("pas de photo ou fichier illisible : 404 no-store", async () => {
    m.photo.mockResolvedValue(null);
    expect((await appeler()).status).toBe(404);
    m.photo.mockResolvedValue({
      id: "p",
      typeMime: "image/jpeg",
      octets: Buffer.from("pas une image"),
    });
    const r = await appeler();
    expect(r.status).toBe(404);
    expect(r.headers.get("Cache-Control")).toBe("private, no-store");
  });
});
