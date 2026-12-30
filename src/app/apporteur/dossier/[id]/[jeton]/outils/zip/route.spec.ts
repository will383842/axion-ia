// Recette finale S6 : « Tout télécharger » de « Mes outils » dessine toutes les images. Sa limite est à part :
// 5 archives par quart d'heure, comme le kit à imprimer.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  appels: [] as Array<{ cle: string; limit: number; windowSec: number }>,
  compte: new Map<string, number>(),
  rendus: 0,
}));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => "203.0.113.7" }));
vi.mock("@/lib/security/ip-hash", () => ({ hashIp: () => "empreinte" }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async (cle: string, o: { limit: number; windowSec: number }) => {
    h.appels.push({ cle, limit: o.limit, windowSec: o.windowSec });
    const n = (h.compte.get(cle) ?? 0) + 1;
    h.compte.set(cle, n);
    return { allowed: n <= o.limit };
  },
}));
vi.mock("../acces-outils", () => ({
  ENTETES_PRIVES: {},
  introuvable: () => new Response("x", { status: 404 }),
  refusOutils: async () => null,
}));
vi.mock("@/features/apporteurs-reseau/supports/outils-guide", () => ({
  bioGuide: () => "bio",
  publicationsGuide: () => [],
  titreLinkedinGuide: () => "titre",
}));
vi.mock("@/features/apporteurs-reseau/supports/reseaux/couleurs", () => ({
  lireCouleurs: () => "clair",
}));
vi.mock("@/features/apporteurs-reseau/supports/reseaux/outils-visuels", () => ({
  CLES_VISUELS_OUTILS: ["a"],
  rendreVisuelOutil: async () => {
    h.rendus += 1;
    return { nomFichier: "a.png", octets: new Uint8Array([1]) };
  },
}));

import { GET } from "./route";

const demander = () =>
  GET(new Request("https://exemple.test/zip"), {
    params: Promise.resolve({ id: "d", jeton: "j" }),
  });

beforeEach(() => {
  h.appels = [];
  h.compte.clear();
  h.rendus = 0;
});

describe("débit de l'archive des outils", () => {
  it("la sixième archive du quart d'heure est refusée, sans rien dessiner", async () => {
    for (let i = 0; i < 5; i += 1) expect((await demander()).status).toBe(200);
    expect((await demander()).status).toBe(429);
    expect(h.rendus).toBe(5);
    expect(h.appels[0]).toEqual({
      cle: "apporteur-dossier:outils-zip:empreinte",
      limit: 5,
      windowSec: 900,
    });
  });
});
