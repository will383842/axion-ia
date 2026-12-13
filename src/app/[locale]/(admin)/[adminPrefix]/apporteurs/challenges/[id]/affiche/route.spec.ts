// @vitest-environment node

// L'affiche A4 de la console : 401 sans session, 404 hors console, 200 pour un brouillon (la
// console voit les brouillons, l'espace jamais), la dernière version enregistrée, aucun lien espace.
import { NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  session: null as unknown,
  horsConsole: false,
  actif: true,
  ligne: null as Record<string, unknown> | null,
}));

vi.mock("server-only", () => ({}));
vi.mock("@/auth", () => ({ auth: () => Promise.resolve(h.session) }));
vi.mock("@/server/auth/garde-route-console", () => ({
  refuserSiHorsConsole: async () =>
    h.horsConsole ? new NextResponse("introuvable", { status: 404 }) : null,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-console", () => ({
  challengesConsoleActifs: () => h.actif,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: { challengeApporteur: { findUnique: async () => h.ligne } },
}));

import { GET } from "./route";

const CH = "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
const appel = (id = CH) =>
  GET(new Request("https://axion-ia.com/x"), {
    params: Promise.resolve({ locale: "fr", adminPrefix: "gestion", id }),
  });

beforeEach(() => {
  h.session = { user: { id: "u1", role: "admin" } };
  h.horsConsole = false;
  h.actif = true;
  h.ligne = {
    id: CH,
    titre: "Challenge brouillon enregistré",
    debutLe: new Date("2026-12-01T00:00:00Z"),
    finLe: new Date("2026-12-31T00:00:00Z"),
    paiementJusquAu: new Date("2027-03-31T00:00:00Z"),
    produit: "journee-ia",
    critere: "journees",
    seuil: 10,
    primeHtCents: 200000,
    reglement: "Règlement.",
    affiche: null,
    reglementSha256: null,
    statut: "brouillon",
    publieAt: null,
    creeAt: new Date("2026-11-01T00:00:00Z"),
    majAt: new Date("2026-11-02T00:00:00Z"),
    archiveAt: null,
  };
});

describe("GET challenges/[id]/affiche (console)", () => {
  it("sans session : 401", async () => {
    h.session = null;
    expect((await appel()).status).toBe(401);
  });
  it("hors console : 404", async () => {
    h.horsConsole = true;
    expect((await appel()).status).toBe(404);
  });
  it("identifiant invalide ou challenge absent : 404", async () => {
    expect((await appel("pas-un-uuid")).status).toBe(404);
    h.ligne = null;
    expect((await appel()).status).toBe(404);
  });
  it("brouillon : 200, privé, non indexé, sans lien vers l'espace", async () => {
    const r = await appel();
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toContain("text/html");
    expect(r.headers.get("cache-control")).toBe("private, no-store");
    expect(r.headers.get("x-robots-tag")).toContain("noindex");
    const html = await r.text();
    expect(html).toContain("Challenge brouillon enregistré");
    expect(html).not.toMatch(/\/apporteur\/dossier|\/challenge\/reglement/);
  });
});
