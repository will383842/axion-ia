// Le dossier média : apporteur signé, par SON lien, réglage allumé et accord coché ; sinon 404 neutre.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  dossier: null as Record<string, unknown> | null,
  actif: true,
  permis: true,
  modeles: [] as { id: string }[],
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => "203.0.113.9" }));
vi.mock("@/lib/security/ip-hash", () => ({ hashIp: () => "hash" }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ allowed: h.permis }) }));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: async (id: string, jeton: string) =>
    jeton === "jeton-valide" && id === h.dossier?.["id"] ? h.dossier : null,
}));
vi.mock("@/features/apporteurs-reseau/supports/interrupteur-guides", () => ({
  guidesActifs: () => h.actif,
}));
vi.mock("@/features/apporteurs-reseau/carte-visite-donnees", () => ({
  lireContexteCarte: async () => ({ pageEnLigne: false, palette: null, accordPage: "n" }),
}));
vi.mock("@/features/apporteurs-reseau/supports/guides/dossier-media", () => ({
  lireModeleDossierMedia: async (d: { id: string }) => {
    h.modeles.push(d);
    return d;
  },
}));
vi.mock("@/features/apporteurs-reseau/supports/guides/rendu/dossier-media", () => ({
  rendreDossierMediaPdf: async () => Buffer.from("%PDF-1.3"),
}));

import { GET } from "./route";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const AUTRE = "7f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const appeler = (q = "accord=1", id = ID, jeton = "jeton-valide") =>
  GET(new Request(`https://axion-ia.com/x?${q}`), { params: Promise.resolve({ id, jeton }) });

beforeEach(() => {
  h.dossier = {
    id: ID,
    prenom: "Lea",
    nom: "Marchand",
    telephone: null,
    email: "l@exemple.test",
    statut: "signe",
    restreint: false,
  };
  h.actif = true;
  h.permis = true;
  h.modeles = [];
});

describe("dossier média", () => {
  it("accord coché : un PDF privé, non indexé", async () => {
    const r = await appeler();
    expect(r.status).toBe(200);
    expect(r.headers.get("Content-Type")).toBe("application/pdf");
    expect(r.headers.get("Cache-Control")).toContain("no-store");
    expect(r.headers.get("X-Robots-Tag")).toContain("noindex");
    expect(h.modeles).toHaveLength(1);
  });

  it.each([
    ["sans accord", () => appeler("")],
    ["jeton faux", () => appeler("accord=1", ID, "autre")],
    ["dossier d'un autre", () => appeler("accord=1", AUTRE)],
  ])("404 : %s", async (_n, appel) => {
    expect((await appel()).status).toBe(404);
    expect(h.modeles).toHaveLength(0);
  });

  it("404 : réglage éteint, non signé, restreint", async () => {
    h.actif = false;
    expect((await appeler()).status).toBe(404);
    h.actif = true;
    h.dossier = { ...h.dossier!, statut: "a_verifier" };
    expect((await appeler()).status).toBe(404);
    h.dossier = { ...h.dossier!, statut: "signe", restreint: true };
    expect((await appeler()).status).toBe(404);
  });

  it("trop de demandes : 429", async () => {
    h.permis = false;
    expect((await appeler()).status).toBe(429);
  });
});
