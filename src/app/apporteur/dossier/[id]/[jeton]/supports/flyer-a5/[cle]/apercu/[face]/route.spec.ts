// @vitest-environment node
// L'aperçu d'un flyer à remplir : les mêmes gardes que le PDF, liste blanche de clés et de faces.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const etat = vi.hoisted(() => ({
  dossier: {} as Record<string, unknown> | null,
  lus: 0,
  cles: [] as string[],
  objets: new Map<string, Buffer>(),
  debit: true,
  panne: false,
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => "203.0.113.1" }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async () => ({ allowed: etat.debit }),
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: async (_id: string, jeton: string) => {
    etat.lus++;
    return jeton === "jeton" ? etat.dossier : null;
  },
}));
vi.mock("@/lib/r2-storage", () => ({
  isR2Configured: () => true,
  getObjectBufferR2: async (cle: string) => {
    etat.cles.push(cle);
    if (etat.panne) throw new Error("panne");
    return etat.objets.get(cle) ?? null;
  },
}));

import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";

import { GET } from "./route";

const WEBP = Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(4), Buffer.from("WEBPVP8 ")]);

const appel = (o: { id?: string; jeton?: string; cle?: string; face?: string } = {}) =>
  GET(new Request("https://exemple.test/x"), {
    params: Promise.resolve({
      id: o.id ?? ID,
      jeton: o.jeton ?? "jeton",
      cle: o.cle ?? "tresorerie",
      face: o.face ?? "recto",
    }),
  });

beforeEach(() => {
  for (const v of ["APPORTEUR_FLYERS_A5_ENABLED", "APPORTEUR_ESPACE_V10_ENABLED"])
    vi.stubEnv(v, "true");
  vi.stubEnv("APPORTEUR_SUPPORTS_FICHES_ENABLED", "true");
  etat.dossier = { id: ID, statut: "signe", restreint: false, telephone: "" };
  etat.lus = 0;
  etat.cles = [];
  etat.debit = true;
  etat.panne = false;
  etat.objets = new Map([["documents-apporteurs/tresorerie-recto.webp", WEBP]]);
});
afterEach(() => vi.unstubAllEnvs());

describe("aperçu d'un flyer à remplir", () => {
  it("sert l'image, cache privé court, jamais indexée, sans téléphone aussi", async () => {
    const r = await appel();
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("image/webp");
    expect(r.headers.get("cache-control")).toBe("private, max-age=300");
    expect(r.headers.get("x-robots-tag")).toContain("noindex");
    expect(Buffer.from(await r.arrayBuffer())).toEqual(WEBP);
    expect(etat.cles).toEqual(["documents-apporteurs/tresorerie-recto.webp"]);
  });

  it.each([
    { cle: "inconnu" },
    { cle: "global" },
    { cle: "../tresorerie" },
    { face: "fond" },
    { face: "../fond" },
  ])("%o : 404 sans base ni stockage", async (o) => {
    expect((await appel(o)).status).toBe(404);
    expect(etat.lus).toBe(0);
    expect(etat.cles).toEqual([]);
  });

  it.each([
    "APPORTEUR_FLYERS_A5_ENABLED",
    "APPORTEUR_SUPPORTS_FICHES_ENABLED",
    "APPORTEUR_ESPACE_V10_ENABLED",
  ])("%s éteint : 404", async (v) => {
    vi.stubEnv(v, "");
    expect((await appel()).status).toBe(404);
    expect(etat.cles).toEqual([]);
  });

  it("jeton faux, dossier non signé, restreint, exemple : 404 sans stockage", async () => {
    expect((await appel({ jeton: "faux" })).status).toBe(404);
    expect((await appel({ id: ID_DOSSIER_EXEMPLE })).status).toBe(404);
    etat.dossier = { ...etat.dossier, restreint: true };
    expect((await appel()).status).toBe(404);
    etat.dossier = { ...etat.dossier, restreint: false, statut: "en_cours" };
    expect((await appel()).status).toBe(404);
    expect(etat.cles).toEqual([]);
  });

  it("image absente, qui n'est pas une image, ou stockage en panne : 404, sans erreur 500", async () => {
    expect((await appel({ face: "verso" })).status).toBe(404);
    etat.objets.set("documents-apporteurs/tresorerie-recto.webp", Buffer.from("%PDF-1.7"));
    expect((await appel()).status).toBe(404);
    etat.panne = true;
    expect((await appel()).status).toBe(404);
  });

  it("trop de demandes : 429", async () => {
    etat.debit = false;
    expect((await appel()).status).toBe(429);
  });
});
