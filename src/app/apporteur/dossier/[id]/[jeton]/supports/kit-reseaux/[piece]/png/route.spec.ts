// Les images du kit réseaux ne sont servies QU'À un apporteur signé, par son lien personnel, interrupteur
// allumé, pièce dans la liste blanche ; jamais indexées, jamais en cache partagé ; tout autre cas : 404 neutre.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  dossier: null as Record<string, unknown> | null,
  actif: true,
  permis: true,
  contexte: {
    pageEnLigne: true,
    palette: null as string | null,
    accordPage: "n" as "f" | "m" | "n",
  },
  appels: [] as unknown[][],
}));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => "203.0.113.9" }));
vi.mock("@/lib/security/ip-hash", () => ({ hashIp: () => "hash" }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: vi.fn(async () => ({ allowed: h.permis })) }));
vi.mock("server-only", () => ({}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: vi.fn(async () => h.dossier),
}));
vi.mock("@/features/apporteurs-reseau/supports/interrupteur-kit-reseaux", () => ({
  kitReseauxActif: () => h.actif,
}));
vi.mock("@/features/apporteurs-reseau/carte-visite-donnees", () => ({
  lireContexteCarte: vi.fn(async () => h.contexte),
}));
vi.mock("@/features/apporteurs-reseau/supports/kit-reseaux-visuels", () => ({
  rendreKitPng: vi.fn(async (...a: unknown[]) => {
    h.appels.push(a);
    return Buffer.from([0x89, 0x50, 0x4e, 0x47]);
  }),
}));

import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";

import { GET } from "./route";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const appel = (piece = "photo-profil", q = "", id = ID) =>
  GET(new Request(`https://axion-ia.com/x?${q}`), {
    params: Promise.resolve({ id, jeton: "jeton-valide", piece }),
  });

beforeEach(() => {
  h.actif = true;
  h.permis = true;
  h.appels.length = 0;
  h.contexte = { pageEnLigne: true, palette: null, accordPage: "n" };
  h.dossier = { id: ID, prenom: "Lea", nom: "Marchand", restreint: false, statut: "signe" };
});

describe("les images du kit réseaux", () => {
  it.each(["banniere-bureau", "banniere-mobile", "photo-profil"])(
    "apporteur signé, pièce %s : PNG privé, non indexé, nom neutre",
    async (piece) => {
      const r = await appel(piece);
      expect(r.status).toBe(200);
      expect(r.headers.get("Content-Type")).toBe("image/png");
      expect(r.headers.get("Cache-Control")).toBe("private, no-store");
      expect(r.headers.get("X-Robots-Tag")).toContain("noindex");
      expect(r.headers.get("Content-Disposition")).toBe(`inline; filename="axion-ia-${piece}.png"`);
      expect(r.headers.get("Content-Disposition")).not.toMatch(/Lea|Marchand/);
    },
  );

  it("?dl=1 : enregistrement", async () => {
    const r = await appel("photo-profil", "dl=1");
    expect(r.headers.get("Content-Disposition")).toMatch(/^attachment;/);
  });

  it("la palette est celle de la page en ligne ; neutre si la page est hors ligne", async () => {
    h.contexte = { pageEnLigne: true, palette: "collaboratrice", accordPage: "f" };
    await appel();
    h.contexte = { pageEnLigne: false, palette: "collaboratrice", accordPage: "f" };
    await appel();
    expect(h.appels[0]?.[2]).toBe("collaboratrice");
    expect(h.appels[1]?.[2]).toBe("neutre");
  });

  it("accord : celui de la fiche, sinon le choix de l'adresse (défaut m)", async () => {
    await appel("photo-profil", "accord=f");
    await appel();
    h.contexte = { pageEnLigne: true, palette: null, accordPage: "m" };
    await appel("photo-profil", "accord=f");
    expect(h.appels.map((a) => a[3])).toEqual(["f", "m", "m"]);
  });

  it.each([
    ["interrupteur éteint", () => void (h.actif = false)],
    ["dossier introuvable", () => void (h.dossier = null)],
    ["dossier non signé", () => void (h.dossier = { ...h.dossier, statut: "invite" })],
    ["mode restreint", () => void (h.dossier = { ...h.dossier, restreint: true })],
  ])("%s : 404 neutre", async (_n, regler) => {
    regler();
    const r = await appel();
    expect(r.status).toBe(404);
    expect(await r.text()).toBe("Page introuvable.");
    expect(h.appels).toHaveLength(0);
  });

  it("pièce inconnue ou lien d'exemple : 404", async () => {
    expect((await appel("../secret")).status).toBe(404);
    expect((await appel("photo-profil", "", ID_DOSSIER_EXEMPLE)).status).toBe(404);
  });

  it("débit dépassé : 429", async () => {
    h.permis = false;
    expect((await appel()).status).toBe(429);
  });
});
