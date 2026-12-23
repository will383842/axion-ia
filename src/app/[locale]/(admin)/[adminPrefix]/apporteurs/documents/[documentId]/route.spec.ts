// @vitest-environment node

/** « Voir / télécharger » un document annexe : garde de session et de rôle, 404, en-têtes de sécurité. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({
  session: null as unknown,
  versions: [] as { sha256: string; cleR2: string; retireeAt: Date | null }[],
  flux: new ReadableStream() as ReadableStream | null,
}));

vi.mock("@/auth", () => ({ auth: () => Promise.resolve(d.session) }));
vi.mock("@/server/auth/garde-route-console", () => ({ refuserSiHorsConsole: async () => null }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    documentAnnexeVersion: {
      findMany: async (arg: { where: { documentId: string } }) =>
        arg.where.documentId === "livret" ? d.versions : [],
    },
  },
}));
vi.mock("@/lib/r2-storage", () => ({
  isR2Configured: () => true,
  enteteObjetR2: async () => null,
  fluxTelechargementR2: async () => d.flux,
}));
vi.mock("@/features/apporteurs-reseau/signaler", () => ({ signalerErreurReseau: vi.fn() }));

import { GET } from "./route";

const SHA = "a".repeat(64);
const appeler = (documentId: string, version?: string) =>
  GET(new Request(`https://x.test/doc${version === undefined ? "" : `?version=${version}`}`), {
    params: Promise.resolve({ locale: "fr", adminPrefix: "gestion", documentId }),
  });

beforeEach(() => {
  d.session = { user: { id: "u1", role: "admin" } };
  d.versions = [{ sha256: SHA, cleR2: `documents-apporteurs/livret/${SHA}.pdf`, retireeAt: null }];
  d.flux = new ReadableStream();
});

describe("GET apporteurs/documents/[documentId]", () => {
  it("401 sans session", async () => {
    d.session = null;
    expect((await appeler("livret")).status).toBe(401);
  });

  it("403 pour le rôle editor", async () => {
    d.session = { user: { id: "u1", role: "editor" } };
    expect((await appeler("livret")).status).toBe(403);
  });

  it("404 pour un document inconnu", async () => {
    expect((await appeler("../contrat")).status).toBe(404);
  });

  it("404 pour une version mal formée", async () => {
    expect((await appeler("livret", "../../x")).status).toBe(404);
    expect((await appeler("livret", "ABC")).status).toBe(404);
  });

  it("404 pour la version d'un autre document", async () => {
    expect((await appeler("guide-demarrage", SHA)).status).toBe(404);
  });

  it("404 quand le fichier est introuvable sur le stockage", async () => {
    d.flux = null;
    expect((await appeler("livret")).status).toBe(404);
  });

  it("200 avec les en-têtes de sécurité", async () => {
    const r = await appeler("livret", SHA);
    expect(r.status).toBe(200);
    expect(r.headers.get("Content-Security-Policy")).toBe("sandbox");
    expect(r.headers.get("X-Robots-Tag")).toBe("noindex");
    expect(r.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(r.headers.get("Cache-Control")).toBe("private, no-store");
    expect(r.headers.get("Content-Type")).toBe("application/pdf");
  });

  it("les refus se lisent en français (AU14)", async () => {
    const texte = async (r: Promise<Response>) => (await r).text();
    expect(await texte(appeler("../contrat"))).toBe("Document introuvable.");
    d.flux = null;
    expect(await texte(appeler("livret"))).toBe("Fichier indisponible. Réessayez plus tard.");
    d.session = { user: { id: "u1", role: "editor" } };
    expect(await texte(appeler("livret"))).toBe("Accès refusé.");
    d.session = null;
    expect(await texte(appeler("livret"))).toBe("Non connecté.");
  });
});
