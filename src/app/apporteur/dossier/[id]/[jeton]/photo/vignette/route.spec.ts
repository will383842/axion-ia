/** @vitest-environment node */
// DS-18 : la vignette de l'espace. Lien contrôlé avant toute lecture ; jamais la photo d'un autre dossier.
import { beforeEach, describe, expect, it, vi } from "vitest";

const ID_A = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const m = vi.hoisted(() => ({
  dossier: vi.fn(),
  fiche: vi.fn(),
  lire: vi.fn(),
  v10: vi.fn(() => true),
}));
vi.mock("server-only", () => ({}));
vi.mock("node:fs/promises", () => ({ readFile: m.lire }));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({ lireDossierParLien: m.dossier }));
vi.mock("@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10", () => ({
  espaceV10Pour: m.v10,
}));
vi.mock("@/features/apporteurs-reseau/signature-regles", () => ({
  etatDeLaPage: (statut: string) => (statut === "non_signe" ? "a_signer" : "signe"),
}));
vi.mock("@/lib/prisma", () => ({ prisma: { teamMember: { findUnique: m.fiche } } }));
vi.mock("@/server/equipe/photo-collaborateur", () => ({ racinePublique: () => "/pub" }));

import { GET } from "./route";

const JETON = "a".repeat(32);
const appel = (id: string, jeton: string) =>
  GET(new Request("http://x"), { params: Promise.resolve({ id, jeton }) });

beforeEach(() => {
  vi.clearAllMocks();
  m.v10.mockReturnValue(true);
  m.dossier.mockImplementation(async (id: string, j: string) =>
    id === ID_A && j === "ok" ? { id: ID_A, statut: "x" } : null,
  );
  m.fiche.mockResolvedValue({
    photoUrl256: `/api/equipe/photo/${JETON}/256`,
    photoKind: "reelle",
    photoEtat: "validee",
    photoEffaceeAt: null,
    erasureRequestedAt: null,
  });
  m.lire.mockResolvedValue(Buffer.from("webp"));
});

describe("vignette de l'espace", () => {
  it("lien faux : 404 neutre, aucune lecture de fiche ni de fichier", async () => {
    const r = await appel(ID_A, "mauvais");
    expect(r.status).toBe(404);
    expect(m.fiche).not.toHaveBeenCalled();
    expect(m.lire).not.toHaveBeenCalled();
  });
  it("sert la photo du dossier, sans cache partagé", async () => {
    const r = await appel(ID_A, "ok");
    expect(r.status).toBe(200);
    expect(r.headers.get("Cache-Control")).toBe("private, no-store");
    expect(m.fiche.mock.calls[0]![0].where).toEqual({ apporteurReseauId: ID_A });
  });
  it("photo retirée, effacée ou en cours d'effacement : 204 sans contenu", async () => {
    m.fiche.mockResolvedValueOnce({
      photoUrl256: null,
      photoEffaceeAt: null,
      erasureRequestedAt: null,
    });
    expect((await appel(ID_A, "ok")).status).toBe(204);
    m.fiche.mockResolvedValueOnce({
      photoUrl256: `/api/equipe/photo/${JETON}/256`,
      photoEffaceeAt: new Date(),
      erasureRequestedAt: null,
    });
    expect((await appel(ID_A, "ok")).status).toBe(204);
  });
  it("photo masquée par la console (photoEtat « aucune », adresse gardée) : 204 sans contenu, aucun fichier lu", async () => {
    m.fiche.mockResolvedValueOnce({
      photoUrl256: `/api/equipe/photo/${JETON}/256`,
      photoKind: "avatar",
      photoEtat: "aucune",
      photoEffaceeAt: null,
      erasureRequestedAt: null,
    });
    expect((await appel(ID_A, "ok")).status).toBe(204);
    expect(m.lire).not.toHaveBeenCalled();
  });
  it("dossier restreint : 404, aucune lecture de fiche ni de fichier", async () => {
    m.dossier.mockResolvedValueOnce({ id: ID_A, statut: "x", restreint: true });
    const r = await appel(ID_A, "ok");
    expect(r.status).toBe(404);
    expect(m.fiche).not.toHaveBeenCalled();
    expect(m.lire).not.toHaveBeenCalled();
  });
  it("dossier non signé : 404, aucune lecture de fiche ni de fichier", async () => {
    m.dossier.mockResolvedValueOnce({ id: ID_A, statut: "non_signe" });
    const r = await appel(ID_A, "ok");
    expect(r.status).toBe(404);
    expect(m.fiche).not.toHaveBeenCalled();
    expect(m.lire).not.toHaveBeenCalled();
  });
  it("id d'un autre dossier avec le jeton de A : 404, aucune lecture de fiche", async () => {
    const r = await appel("6f1c2a3b-4d5e-4f60-8a7b-ffffffffffff", "ok");
    expect(r.status).toBe(404);
    expect(m.fiche).not.toHaveBeenCalled();
  });
  it("V10 éteint : 404", async () => {
    m.v10.mockReturnValue(false);
    expect((await appel(ID_A, "ok")).status).toBe(404);
  });
});
