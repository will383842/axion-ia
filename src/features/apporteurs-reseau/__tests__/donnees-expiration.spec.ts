/** `etatLienDossier` / `lireDossierParLien` : l'expiration n'est regardée qu'après le jeton. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  fiche: vi.fn(),
  logs: vi.fn(),
  retrait: vi.fn(async () => null as Date | null),
}));
vi.mock("../retrait", () => ({
  retraitDe: (...a: unknown[]) => h.retrait(...(a as [])),
  argentEnJeu: async () => false,
}));
vi.mock("server-only", () => ({}));
vi.mock("react", async (orig) => ({
  ...(await orig<typeof import("react")>()),
  cache: <T>(f: T) => f,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: { findUnique: (...a: unknown[]) => h.fiche(...a) },
    emailLog: { findMany: (...a: unknown[]) => h.logs(...a) },
  },
}));

import { etatLienDossier, lireDossierParLien } from "../donnees";
import { jetonDossier } from "../jeton";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const JOUR = 86_400_000;
const fiche = (o: Record<string, unknown> = {}) => ({
  versionLien: 2,
  statut: "dossier_en_cours",
  signeParApporteurAt: null,
  submissionId: null,
  creeAt: new Date(Date.now() - 90 * JOUR),
  ...o,
});
const jeton = (v: number) => jetonDossier(ID, v)!;

beforeEach(() => {
  vi.clearAllMocks();
  process.env["AUTH_SECRET"] = "secret-de-test-de-plus-de-trente-deux-caracteres";
  delete process.env["DATABASE_URL"];
  h.logs.mockResolvedValue([]);
  h.retrait.mockResolvedValue(null);
});

describe("lien expiré", () => {
  beforeEach(() => h.fiche.mockResolvedValue(fiche()));

  it("jeton valide, plus de 30 jours : « expire » et aucun dossier lu", async () => {
    expect(await etatLienDossier(ID, jeton(2))).toEqual({ expire: true, versionLien: 2 });
    expect(await lireDossierParLien(ID, jeton(2))).toBeNull();
  });
  it("fiche RETIRÉE du réseau + expirée : « invalide » (404 neutre), jamais « expire »", async () => {
    h.retrait.mockResolvedValue(new Date());
    expect(await etatLienDossier(ID, jeton(2))).toBe("invalide");
  });
  it("jeton falsifié ou ancienne version : « invalide », jamais « expire »", async () => {
    expect(await etatLienDossier(ID, "x".repeat(43))).toBe("invalide");
    expect(await etatLienDossier(ID, jeton(1))).toBe("invalide");
    expect(await etatLienDossier(ID, "court")).toBe("invalide");
  });
  it("un envoi récent garde le lien ouvert", async () => {
    h.logs.mockResolvedValue([
      {
        status: "sent",
        sentAt: new Date(Date.now() - 2 * JOUR),
        createdAt: new Date(),
        jobId: null,
      },
    ]);
    expect(await etatLienDossier(ID, jeton(2))).toMatchObject({
      ok: true,
      statut: "dossier_en_cours",
    });
  });
});

describe("dossier non concerné", () => {
  it("signé depuis 90 jours : s'ouvre", async () => {
    h.fiche.mockResolvedValue(
      fiche({ statut: "signe", signeParApporteurAt: new Date(Date.now() - 90 * JOUR) }),
    );
    expect(await etatLienDossier(ID, jeton(2))).toMatchObject({ ok: true, statut: "signe" });
    expect(h.logs).not.toHaveBeenCalled();
  });
});
