/**
 * @vitest-environment node
 *
 * Photo de l'aperçu : lien contrôlé avant toute lecture ; fiche d'un autre dossier ou fichier absent : 404 ; no-store.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ dossier: vi.fn(), membre: vi.fn(), lire: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({ lireDossierParLien: m.dossier }));
vi.mock("@/lib/prisma", () => ({ prisma: { teamMember: { findUnique: m.membre } } }));
vi.mock("@/server/equipe/photo-collaborateur", () => ({ racinePublique: () => "/racine" }));
vi.mock("node:fs/promises", () => ({ readFile: m.lire }));

import { GET } from "./[taille]/route";

const JETON = "a".repeat(32);
const appeler = (taille: string, id = "d1", jeton = "j") =>
  GET(new Request("http://x"), { params: Promise.resolve({ id, jeton, taille }) });

beforeEach(() => {
  vi.resetAllMocks();
  m.dossier.mockResolvedValue({ id: "d1", statut: "signe" });
  m.membre.mockResolvedValue({
    photoKind: "reelle",
    photoUrl256: `/api/equipe/photo/${JETON}/256`,
    photoUrl1024: `/api/equipe/photo/${JETON}/1024`,
    erasureRequestedAt: null,
  });
  m.lire.mockResolvedValue(Buffer.from("img"));
});

describe("photo de l'aperçu", () => {
  it("jeton faux : 404, aucune lecture de fiche", async () => {
    m.dossier.mockResolvedValue(null);
    const r = await appeler("1024");
    expect(r.status).toBe(404);
    expect(m.membre).not.toHaveBeenCalled();
  });

  it("fiche d'un autre dossier : la recherche porte sur le dossier du lien, 404 si aucune fiche", async () => {
    m.membre.mockResolvedValue(null);
    expect((await appeler("1024")).status).toBe(404);
    expect(m.membre.mock.calls[0]![0].where).toEqual({ apporteurReseauId: "d1" });
  });

  it("taille inconnue : 404", async () => {
    expect((await appeler("512")).status).toBe(404);
  });

  it("variante servie avec no-store", async () => {
    const r = await appeler("1024");
    expect(r.status).toBe(200);
    expect(r.headers.get("Cache-Control")).toBe("no-store");
    expect(r.headers.get("Content-Type")).toBe("image/webp");
    expect(m.lire).toHaveBeenCalledWith(`/racine/${JETON}-1024.webp`);
  });

  it("le 404 est aussi no-store", async () => {
    m.lire.mockRejectedValue(new Error("absent"));
    const r = await appeler("256");
    expect(r.status).toBe(404);
    expect(r.headers.get("Cache-Control")).toBe("no-store");
  });
});
