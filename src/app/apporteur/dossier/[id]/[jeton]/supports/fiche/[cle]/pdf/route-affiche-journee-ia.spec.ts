// L'affiche Journée IA est servie par la route des fiches, derrière SON interrupteur : éteint (défaut), 404 neutre,
// sans lire le dossier ; allumé, un PDF privé rempli au nom de l'apporteur.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  actif: false,
  lectures: 0,
  modeles: [] as unknown[],
}));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => "203.0.113.9" }));
vi.mock("@/lib/security/ip-hash", () => ({ hashIp: () => "hash" }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: vi.fn(async () => ({ allowed: true })) }));
vi.mock("server-only", () => ({}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: vi.fn(async () => {
    h.lectures += 1;
    return {
      id: "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b",
      prenom: "Lea",
      nom: "Marchand",
      email: "lea@exemple.test",
      telephone: "0612345678",
      restreint: false,
      statut: "signe",
    };
  }),
}));
vi.mock("@/features/apporteurs-reseau/supports/interrupteur", () => ({
  supportsFichesActifs: () => true,
}));
vi.mock("@/features/apporteurs-reseau/supports/affiche-journee-ia-donnees", async () => {
  const { modeleAffiche } =
    await import("@/features/apporteurs-reseau/supports/affiche-journee-ia");
  return {
    afficheJourneeIaActive: async () => h.actif,
    lireModeleAffiche: async (d: { prenom: string; nom: string; telephone: string | null }) => {
      const m = modeleAffiche({
        prenom: d.prenom,
        nom: d.nom,
        telephone: d.telephone,
        photo: null,
        urlQr: "https://axion-ia.com/appel",
        pageEnLigne: false,
        palette: "collaboratrice",
      });
      h.modeles.push(m);
      return m;
    },
  };
});

import { GET } from "./route";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const appel = (q = "") =>
  GET(new Request(`https://axion-ia.com/x?${q}`), {
    params: Promise.resolve({ id: ID, jeton: "jeton-valide", cle: "journee-ia" }),
  });

beforeEach(() => {
  h.actif = false;
  h.lectures = 0;
  h.modeles.length = 0;
});

describe("affiche Journée IA : route", () => {
  it("interrupteur éteint (défaut) : 404 neutre, sans toucher au dossier", async () => {
    const r = await appel();
    expect(r.status).toBe(404);
    expect(await r.text()).toBe("Page introuvable.");
    expect(r.headers.get("cache-control")).toBe("private, no-store");
    expect(h.lectures).toBe(0);
    expect((await appel("sortie=imprimeur")).status).toBe(404);
  });

  it("allumé : PDF privé, non indexé, nom de fichier neutre, rempli au nom de l'apporteur", async () => {
    h.actif = true;
    const r = await appel();
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("application/pdf");
    expect(r.headers.get("content-disposition")).toBe(
      'inline; filename="fiche-journee-ia-axion-ia-com-A4-bureau.pdf"',
    );
    expect(r.headers.get("content-disposition")).not.toMatch(/marchand|lea/i);
    expect(r.headers.get("x-robots-tag")).toContain("noindex");
    expect(
      Buffer.from(await r.arrayBuffer())
        .subarray(0, 5)
        .toString(),
    ).toBe("%PDF-");
    expect(h.modeles).toHaveLength(1);
  }, 60_000);

  it("?sortie=imprimeur : 216 × 303 mm", async () => {
    h.actif = true;
    const r = await appel("sortie=imprimeur&dl=1");
    expect(r.headers.get("content-disposition")).toMatch(/^attachment/);
    const m = /\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/.exec(
      Buffer.from(await r.arrayBuffer()).toString("latin1"),
    );
    expect(Number(m?.[1])).toBeCloseTo((216 * 72) / 25.4, 1);
  }, 60_000);
});
